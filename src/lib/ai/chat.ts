import type { Stop, TripBundle } from "@/lib/domain/types";
import { CATEGORIES } from "@/lib/domain/types";
import type { TripAnalysis } from "@/lib/engine/analysis";
import { explainBalance } from "@/lib/engine/balances";
import { formatMoney } from "@/lib/engine/money";
import { formatDuration, legsOf, orderStops } from "@/lib/engine/route";
import { CATEGORY_LABEL, MODE_LABEL, plural } from "@/lib/labels";
import { mentions } from "@/lib/ai/localParse";
import { toPlainText } from "@/lib/ai/plainText";
import type { Suggestions } from "@/lib/ai/schemas";
import { formatWhen } from "@/lib/datetime";

export type ChatReply = {
  text: string;
  source: "trip" | "ai" | "curated" | "assistant";
  link?: "balances" | "expenses" | "route" | "settle";
};

type Topic = "food" | "sights" | "timing" | "plan";
/** `ask`: an open question (weather, packing, "is it open today"…) for the live AI assistant. */
export type ChatPlan = { reply: ChatReply } | { stop: Stop; topic: Topic } | { ask: true };

const SPENDING = /\b(spend(?:ing)?|spent|costs?|paid|pays?|total|budget)\b/i;
const BALANCE = /\b(owe[sd]?|split|shares?|balances?|settle\w*)\b/i;
const TRAVEL: [Topic, RegExp][] = [
  ["food", /\b(food|eat|eating|restaurant|breakfast|lunch|dinner|snacks?)\b/i],
  ["timing", /\b(best time|when to|opening|open now|crowds?|hours?)\b/i],
  ["sights", /\b(see|sights?|visit|places?|attractions?|things to do)\b/i],
  ["plan", /\b(plan|ideas?|suggest\w*|activities|itinerary|what (?:can|should) we do)\b/i],
];

/** Shown when the live assistant is unavailable; shared by the server route and the browser. */
export const CHAT_FALLBACK =
  "I can’t reach live travel info right now. I can still answer spending, balances, the route and ideas for a stop: try “Who pays whom?”.";

const trip = (text: string, link: ChatReply["link"]): ChatPlan => ({ reply: { source: "trip", text, link } });
const help = (text: string): ChatPlan => ({ reply: { text, source: "assistant" } });

function personReply(bundle: TripBundle, analysis: TripAnalysis, uid: string, why: boolean): ChatPlan {
  const person = analysis.people.find((p) => p.uid === uid);
  if (!person) return help("I couldn’t find that person’s balance in this trip.");
  const money = (amount: number) => formatMoney(amount, bundle.trip.currency);
  const name = bundle.members.find((m) => m.uid === uid)?.name ?? "This traveler";
  let balance = `${name} is all square.`;
  if (person.net < 0) balance = `${name} owes the group ${money(-person.net)}.`;
  if (person.net > 0) balance = `The group owes ${name} ${money(person.net)}.`;
  const summary = `${balance} Paid for expenses: ${money(person.paid)}. Share of expenses: ${money(person.consumed)}.`;
  if (!why) return trip(summary, "balances");
  const rows = explainBalance(uid, bundle.expenses, bundle.payments).slice(-4);
  const detail = rows.map(
    (r) => `${r.title} · ${formatMoney(r.delta, bundle.trip.currency, { sign: true })}`,
  );
  return trip([summary, ...detail].join("\n"), "balances");
}

function moneyReply(
  question: string,
  bundle: TripBundle,
  analysis: TripAnalysis,
  meUid: string,
  stop?: Stop,
): ChatPlan {
  const name = (uid: string) => bundle.members.find((m) => m.uid === uid)?.name ?? "Traveler";
  const money = (amount: number) => formatMoney(amount, bundle.trip.currency);
  const mentioned = bundle.members.filter((m) => mentions(question, m.name));
  if (mentioned[0] && mentioned.length === 1)
    return personReply(bundle, analysis, mentioned[0].uid, /\bwhy\b/i.test(question));
  if (/\b(i|me|my)\b/i.test(question) && /\b(owe|paid|share|balance|spend)\b/i.test(question))
    return personReply(bundle, analysis, meUid, /\bwhy\b/i.test(question));
  if (/\b(owe[sd]?|settle\w*|pays?)\b/i.test(question) && !/\bwho paid\b/i.test(question)) {
    const rows = analysis.settlement.map((t) => `${name(t.from)} pays ${name(t.to)} ${money(t.amount)}`);
    return trip(rows.length ? rows.join("\n") : "Everyone is settled up for this trip.", "settle");
  }
  return spendReply(question, analysis, money, name, stop);
}

function spendReply(
  question: string,
  analysis: TripAnalysis,
  money: (amount: number) => string,
  name: (uid: string) => string,
  stop?: Stop,
): ChatPlan {
  if (/\bper person\b|\bwho paid\b|\b(share|balance)s?\b/i.test(question)) {
    const rows = analysis.people.map(
      (p) => `${name(p.uid)} paid ${money(p.paid)} · share ${money(p.consumed)}`,
    );
    return trip(rows.join("\n"), "balances");
  }
  const day = /\bday\s+(\d{1,3})\b/i.exec(question)?.[1];
  if (day) {
    const entry = analysis.byDay.find((x) => x.day === Number(day));
    if (entry)
      return trip(`Day ${day}: ${money(entry.total)} across ${plural(entry.count, "expense")}.`, "expenses");
  }
  const category = CATEGORIES.find((c) => mentions(question, c));
  if (category) {
    const entry = analysis.byCategory.find((x) => x.category === category);
    if (entry) {
      const budget = entry.budget === null ? "" : ` out of ${money(entry.budget)} budgeted`;
      return trip(`${CATEGORY_LABEL[category]}: ${money(entry.total)} spent${budget}.`, "expenses");
    }
  }
  if (stop) {
    const entry = analysis.byStop.find((x) => x.stopId === stop.id);
    if (entry)
      return trip(
        `${stop.name}: ${money(entry.total)} across ${plural(entry.count, "expense")}.`,
        "expenses",
      );
  }
  return trip(
    `Your group has recorded ${money(analysis.total)} across ${plural(analysis.expenseCount, "expense")}.`,
    "expenses",
  );
}

function routeReply(stops: Stop[]): ChatPlan {
  const lines = legsOf(stops).map((leg) => {
    const duration = leg.minutes === null ? "" : ` · about ${formatDuration(leg.minutes)}`;
    return `${leg.from.name} → ${leg.to.name} by ${MODE_LABEL[leg.mode].toLowerCase()}${duration}`;
  });
  return trip(lines.length ? lines.join("\n") : "Add another stop to see the legs of your route.", "route");
}

/** Trip details stay in the browser. A travel request only needs the matched stop and topic. */
export function planChat(
  question: string,
  bundle: TripBundle,
  analysis: TripAnalysis,
  meUid: string,
  previousStopId?: string,
  now = Date.now(),
): ChatPlan {
  const stops = orderStops(bundle.stops);
  const mentioned = stops.find(
    (s) => mentions(question, s.name) || mentions(question, s.name.split(",")[0] ?? ""),
  );
  if (SPENDING.test(question) || BALANCE.test(question))
    return moneyReply(question, bundle, analysis, meUid, mentioned);
  const topic = TRAVEL.find(([, pattern]) => pattern.test(question))?.[0];
  if (/\bnext stop\b/i.test(question)) return nextStopReply(stops, bundle.trip.timeZone, now);
  if (/\b(route|travel mode|how (?:are we |do we )?get there)\b/i.test(question)) return routeReply(stops);
  if (!topic) return { ask: true };
  const stop =
    mentioned ?? stops.find((s) => s.id === previousStopId) ?? (stops.length === 1 ? stops[0] : undefined);
  if (stop) return { stop, topic: topic ?? "plan" };
  return help(
    stops.length
      ? `Which stop are you planning for? Try ${stops
          .slice(0, 5)
          .map((s) => s.name)
          .join(", ")}.`
      : "Add a stop to your route to get ideas for it.",
  );
}

function nextStopReply(stops: Stop[], timeZone: string, now: number): ChatPlan {
  const next = stops.find((s) => s.arriveAt !== null && s.arriveAt > now);
  if (next && next.arriveAt !== null) {
    return trip(`Next stop: ${next.name}. Planned arrival: ${formatWhen(next.arriveAt, timeZone)}.`, "route");
  }
  return trip("There are no upcoming arrival times on this trip.", "route");
}

export function travelReply(
  stop: Stop,
  topic: Topic,
  suggestions: Suggestions,
  source: "ai" | "curated",
): ChatReply {
  const list = (items: Suggestions["see"]) => items.map((item) => `${item.name} · ${item.why}`).join("\n");
  const answers: Record<Topic, string> = {
    food: list(suggestions.eat),
    sights: list(suggestions.see),
    timing: [suggestions.bestTime, suggestions.tip].filter(Boolean).join("\n"),
    plan: [
      list(suggestions.see.slice(0, 2)),
      list(suggestions.eat.slice(0, 1)),
      suggestions.bestTime,
      suggestions.tip,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
  return {
    source,
    link: "route",
    text: `${stop.name}\n\n${toPlainText(answers[topic]) || "Check locally for places and opening times."}`,
  };
}
