import type { Stop, TravelMode, TripBundle } from "@/lib/domain/types";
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
import { compareModes, travellersOn } from "@/lib/engine/transport";
import {
  commandReply,
  fareReply,
  fairnessReply,
  isFairnessQuestion,
  type ActionReply,
  type ChatAction,
} from "@/lib/ai/chatActions";

/** One travel option in a comparison answer, already formatted for display. */
export interface CompareRow {
  mode: TravelMode;
  label: string;
  time: string;
  cost: string | null;
  co2: string;
  tags: Array<"Planned" | "Cheapest" | "Fastest" | "Greenest">;
}

export type ChatReply = {
  /** The whole answer as plain text: what Copy puts on the clipboard and what screen readers hear. */
  text: string;
  source: "trip" | "ai" | "model" | "curated" | "assistant";
  link?: "balances" | "expenses" | "route" | "settle";
  /** A transport comparison, shown as option cards under a one-line verdict. */
  compare?: { verdict: string; title: string; rows: CompareRow[]; note: string };
  /** Trip changes the chat proposes; nothing is saved until the person taps one (ADR-0019). */
  actions?: ChatAction[];
};

type Topic = "food" | "sights" | "timing" | "plan";
/** `ask`: an open question (weather, packing, "is it open today"…) for the live AI assistant. */
export type ChatPlan = { reply: ChatReply } | { stop: Stop; topic: Topic } | { ask: true };

/** "Live prices…" gets our estimate per leg and where to book: live fare search is off (ADR-0022). */
const LIVE_PRICES = /\blive (?:prices?|fares?)\b/i;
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
const acting = (r: ActionReply): ChatPlan => ({
  reply: { source: "trip", text: r.text, link: r.link, actions: r.actions.length ? r.actions : undefined },
});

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

/** Words that make "from A to B" a question about how to travel. */
const TRANSPORT_WORDS = new Set(
  "train trains bus buses car cars cab cabs taxi flight flights fly bike scooter metro ferry walk walking option options cheap cheaper cheapest quick quickly fast faster fastest travel travelling".split(
    " ",
  ),
);
const aboutTransport = (q: string) =>
  q
    .toLowerCase()
    .split(/[^a-z]+/)
    .some((w) => TRANSPORT_WORDS.has(w));

/** The mode a question names ("Is the train…"), if any. */
function namedMode(question: string): TravelMode | null {
  const words = new Set(question.toLowerCase().split(/[^a-z]+/));
  const names: Array<[TravelMode, string[]]> = [
    ["train", ["train", "trains"]],
    ["bus", ["bus", "buses"]],
    ["flight", ["flight", "flights", "fly"]],
    ["car", ["car", "cars", "cab", "cabs", "taxi"]],
    ["bike", ["bike", "scooter"]],
    ["metro", ["metro"]],
    ["ferry", ["ferry"]],
    ["walk", ["walk", "walking"]],
  ];
  return names.find(([, list]) => list.some((w) => words.has(w)))?.[0] ?? null;
}

type Option = ReturnType<typeof compareModes>[number];
const modeName = (m: TravelMode) => MODE_LABEL[m].toLowerCase();
const groupOf = (people: number) => (people === 1 ? "1 person" : String(people) + " people");

/** Option cards, cheapest first, with Planned / Cheapest / Fastest / Greenest badges. */
function compareRows(options: Option[], planned: Option, money: (m: number) => string): CompareRow[] {
  const byCost = [...options].sort((a, b) => (a.cost ?? a.minutes) - (b.cost ?? b.minutes));
  const fastest = [...options].sort((a, b) => a.minutes - b.minutes)[0];
  const greenest = [...options].sort((a, b) => a.co2Kg - b.co2Kg)[0];
  return byCost.map((o, i) => {
    const tags: CompareRow["tags"] = [];
    if (o.mode === planned.mode) tags.push("Planned");
    if (i === 0 && o.cost !== null) tags.push("Cheapest");
    if (o === fastest) tags.push("Fastest");
    if (o === greenest && o.co2Kg < planned.co2Kg) tags.push("Greenest");
    return {
      mode: o.mode,
      label: MODE_LABEL[o.mode],
      time: formatDuration(o.minutes),
      cost: o.cost === null ? null : money(o.cost),
      co2: String(o.co2Kg) + " kg CO₂ each",
      tags,
    };
  });
}

/** "but takes 3 h longer" / "and is 2 h faster" / "and takes about the same time". */
function timeGap(asked: Option, planned: Option): string {
  const dt = asked.minutes - planned.minutes;
  if (dt >= 15) return "but takes " + formatDuration(dt) + " longer";
  if (dt <= -15) return "and is " + formatDuration(-dt) + " faster";
  return "and takes about the same time";
}

/** A one-line answer first, the way a person would say it: the asked-about mode against the planned one. */
function verdictFor(
  asked: Option,
  planned: Option,
  cheapest: Option,
  people: number,
  money: (m: number) => string,
): string {
  if (asked.mode === planned.mode) {
    const better = cheapest.mode !== planned.mode && cheapest.cost !== null && planned.cost !== null;
    const tail = better
      ? `The ${modeName(cheapest.mode)} would save about ${money((planned.cost ?? 0) - (cheapest.cost ?? 0))}.`
      : "It's already the best value here.";
    return `You've planned the ${modeName(planned.mode)}. ${tail}`;
  }
  const time = timeGap(asked, planned);
  const saves = asked.cost !== null && planned.cost !== null ? planned.cost - asked.cost : null;
  const who = people === 1 ? "you" : groupOf(people);
  if (saves !== null && saves > 0)
    return `Yes. The ${modeName(asked.mode)} costs about ${money(saves)} less than the ${modeName(planned.mode)} for ${who}, ${time}.`;
  const plainTime = time.replace(/^(?:but|and) /, "");
  if (saves !== null && saves < 0)
    return `The ${modeName(asked.mode)} costs about ${money(-saves)} more than the ${modeName(planned.mode)} and ${plainTime}.`;
  return `The ${modeName(asked.mode)} ${plainTime} compared with the ${modeName(planned.mode)}.`;
}

const rowLine = (r: CompareRow) => {
  const tags = r.tags.length ? " (" + r.tags.join(", ").toLowerCase() + ")" : "";
  const cost = r.cost ? ", " + r.cost : "";
  return `- ${r.label}${tags}: ${r.time}${cost}, ${r.co2}`;
};

/** "Is the train a good option from Jaipur to Ajmer?": every sensible mode for that leg, with typical estimates. */
function legReply(question: string, bundle: TripBundle, stops: Stop[]): ChatPlan | null {
  if (!aboutTransport(question) || !/\bfrom\b/i.test(question)) return null;
  const leg = legsOf(stops).find((l) => mentions(question, l.from.name) && mentions(question, l.to.name));
  if (!leg) return null;
  const people = travellersOn(leg, bundle.members);
  const options = compareModes(leg, people, bundle.trip.currency);
  const planned = options.find((o) => o.mode === leg.mode);
  if (!planned) return null;
  const money = (m: number) => formatMoney(m, bundle.trip.currency);
  const rows = compareRows(options, planned, money);
  const cheapest = options.find((o) => o.mode === rows[0]?.mode) ?? planned;
  const asked = options.find((o) => o.mode === namedMode(question)) ?? cheapest;
  const verdict = verdictFor(asked, planned, cheapest, people, money);
  const title = `${leg.from.name} → ${leg.to.name} · ${groupOf(people)}`;
  const note = "Typical door-to-door estimates. Check fares and timings before you book.";
  return {
    reply: {
      source: "trip",
      link: "route",
      text: [verdict, "", title, ...rows.map(rowLine), "", note].join("\n"),
      compare: { verdict, title, rows, note },
    },
  };
}

function routeReply(stops: Stop[]): ChatPlan {
  const lines = legsOf(stops).map((leg) => {
    const duration = leg.minutes === null ? "" : ` · about ${formatDuration(leg.minutes)}`;
    return `- ${leg.from.name} → ${leg.to.name} by ${MODE_LABEL[leg.mode].toLowerCase()}${duration}`;
  });
  return trip(
    lines.length
      ? ["Your route, leg by leg:", ...lines].join("\n")
      : "Add another stop to see the legs of your route.",
    "route",
  );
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
  const ctx = { b: bundle, analysis, meUid, now };
  const command = commandReply(question, ctx);
  if (command) return acting(command);
  if (isFairnessQuestion(question)) return acting(fairnessReply(question, ctx));
  if (LIVE_PRICES.test(question)) return acting(fareReply(question, bundle, now));
  if (SPENDING.test(question) || BALANCE.test(question))
    return moneyReply(question, bundle, analysis, meUid, mentioned);
  const legAnswer = legReply(question, bundle, stops);
  if (legAnswer) return legAnswer;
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
  source: "ai" | "model" | "curated",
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
