import type { Category, TripBundle } from "@/lib/domain/types";
import type { TripAnalysis } from "@/lib/engine/analysis";
import { formatMoney } from "@/lib/engine/money";
import { formatDuration, legsOf, orderStops } from "@/lib/engine/route";
import { isCurrent } from "@/lib/engine/eligibility";
import { dayKey, daysBetween } from "@/lib/engine/time";
import { bestSwaps, travellersOn, type Swap } from "@/lib/engine/transport";
import { CATEGORY_LABEL, MODE_LABEL } from "@/lib/labels";
import { budgetUse, lastDayVsAverage } from "@/lib/dashboard";

export type RecAction = { kind: "link"; href: string } | { kind: "ask"; prompt: string };
export interface Recommendation {
  id: string;
  text: string;
  tone: "good" | "bad" | "info";
  action: RecAction;
}

const dayFmt = (ms: number, timeZone: string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone }).format(ms);

type Ctx = {
  b: TripBundle;
  a: TripAnalysis;
  me: string;
  now: number;
  base: string;
  money: (m: number) => string;
};
type RuleFn = (c: Ctx) => Recommendation[];
/** Pages that show tips. The overview shows the most important of everything. */
export type TipPage = "overview" | "route" | "expenses" | "insights";
const nameIn = (b: TripBundle, uid: string) => b.members.find((m) => m.uid === uid)?.name ?? "someone";

const debts: RuleFn = ({ b, a, me, base, money }) => {
  const out: Recommendation[] = [];
  const iOwe = a.settlement.filter((t) => t.from === me).sort((x, y) => y.amount - x.amount)[0];
  if (iOwe)
    out.push({
      id: "pay",
      text: `You owe ${nameIn(b, iOwe.to)} ${money(iOwe.amount)}. Settle with UPI.`,
      tone: "bad",
      action: { kind: "link", href: `${base}/settle` },
    });
  const owedMe = a.settlement.filter((t) => t.to === me);
  if (owedMe.length) {
    const sum = owedMe.reduce((s, t) => s + t.amount, 0);
    const one = owedMe.length === 1;
    const who = one ? nameIn(b, owedMe[0]?.from ?? "") : String(owedMe.length) + " people";
    out.push({
      id: "collect",
      text: `${who} ${one ? "owes" : "owe"} you ${money(sum)}. Send a reminder.`,
      tone: "good",
      action: { kind: "link", href: `${base}/settle` },
    });
  }
  return out;
};

const nextStop: RuleFn = ({ b, now, base }) => {
  const next = orderStops(b.stops).find((s) => s.arriveAt !== null && s.arriveAt > now);
  if (!next?.arriveAt) return [];
  return [
    {
      id: "next-stop",
      text: `Next stop ${next.name} on ${dayFmt(next.arriveAt, b.trip.timeZone)}. See places to visit.`,
      tone: "info",
      action: { kind: "link", href: `${base}/route?ideas=${encodeURIComponent(next.id)}` },
    },
  ];
};

const overBudget: RuleFn = ({ a, money }) => {
  const ratio = (c: { total: number; budget: number | null }) => c.total / (c.budget ?? 1);
  const over = a.byCategory
    .filter((c) => c.budget && c.total > c.budget)
    .sort((x, y) => ratio(y) - ratio(x))[0];
  if (!over?.budget) return [];
  const label = CATEGORY_LABEL[over.category];
  const pct = Math.round(((over.total - over.budget) / over.budget) * 100);
  return [
    {
      id: "over-budget",
      text: `${label} is ${pct}% over its budget of ${money(over.budget)}.`,
      tone: "bad",
      action: { kind: "ask", prompt: `How much have we spent on ${label.toLowerCase()}, and who paid?` },
    },
  ];
};

const nextPayer: RuleFn = ({ b, a }) => {
  const m = b.members.find((x) => {
    const p = a.people.find((y) => y.uid === x.uid);
    return isCurrent(x) && p !== undefined && p.paid === 0 && p.consumed > 0;
  });
  if (!m) return [];
  return [
    {
      id: `next-payer-${m.uid}`,
      text: `${m.name} hasn't paid for anything yet. They could cover the next bill.`,
      tone: "info",
      action: { kind: "ask", prompt: `What is ${m.name}'s share so far?` },
    },
  ];
};

const spending: RuleFn = ({ a, money }) => {
  const out: Recommendation[] = [];
  const top = [...a.byCategory].sort((x, y) => y.total - x.total)[0];
  const pct = top && a.total ? Math.round((top.total / a.total) * 100) : 0;
  if (top && pct >= 35) {
    const label = CATEGORY_LABEL[top.category];
    out.push({
      id: "top-category",
      text: `${label} is ${pct}% of all spending, the biggest share.`,
      tone: "info",
      action: { kind: "ask", prompt: `What did we spend on ${label.toLowerCase()}?` },
    });
  }
  const trend = lastDayVsAverage(a);
  if (trend && trend.percent >= 25)
    out.push({
      id: "spike",
      text: `${trend.name} cost ${money(trend.total)}, ${trend.percent}% above the daily average.`,
      tone: "bad",
      action: { kind: "ask", prompt: `What did we spend on ${trend.name}?` },
    });
  return out;
};

const housekeeping: RuleFn = ({ b, base }) => {
  if (!b.expenses.length)
    return [
      {
        id: "first",
        text: "Add the first expense: who paid, how much, and for whom.",
        tone: "info",
        action: { kind: "ask", prompt: "" },
      },
    ];
  const ids = new Set(b.stops.map((s) => s.id));
  const loose = b.stops.length > 1 ? b.expenses.filter((e) => !e.stopId || !ids.has(e.stopId)).length : 0;
  if (!loose) return [];
  return [
    {
      id: "untagged",
      text: `${loose} ${loose === 1 ? "expense has" : "expenses have"} no stop. Tag them to see spend by place.`,
      tone: "info",
      action: { kind: "link", href: `${base}/expenses` },
    },
  ];
};

/** "the train", "a car": how a travel mode reads inside a sentence. */
const MODE_NOUN: Record<Swap["option"]["mode"], string> = {
  car: "a car",
  bus: "the bus",
  train: "the train",
  flight: "a flight",
  bike: "a bike",
  walk: "walking",
  ferry: "the ferry",
  metro: "the metro",
};
const mode = (m: Swap["option"]["mode"]) => MODE_NOUN[m];
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Round an estimate down to whole hundreds (₹), so tips never look more exact than they are. */
const hundreds = (minor: number) => Math.floor(minor / 10_000) * 10_000;

/** Every leg with its best swaps, for the transport rules. */
function swapsOf({ b }: Ctx) {
  return legsOf(orderStops(b.stops)).map((leg) => {
    const people = travellersOn(leg, b.members);
    return { leg, people, ...bestSwaps(leg, people, b.trip.currency) };
  });
}

const cheaperTransport: RuleFn = (c) => {
  const best = swapsOf(c)
    .filter((x) => x.cheaper)
    .sort((x, y) => (y.cheaper?.saves ?? 0) - (x.cheaper?.saves ?? 0))[0];
  const swap = best?.cheaper;
  if (!best || !swap?.saves) return [];
  const { leg } = best;
  const slower = -swap.savesMinutes;
  let time = "";
  if (slower >= 15) time = `, ${formatDuration(slower)} longer`;
  else if (slower <= -15) time = ` and is ${formatDuration(-slower)} faster`;
  const group = best.people === 1 ? "you" : `${best.people} people`;
  return [
    {
      id: `cheaper-${leg.to.id}`,
      text: `${leg.from.name} → ${leg.to.name}: ${mode(swap.option.mode)} instead of ${mode(leg.mode)} saves about ${c.money(swap.saves)} for ${group}${time}.`,
      tone: "good",
      action: {
        kind: "ask",
        prompt: `Is ${mode(swap.option.mode)} a good option from ${leg.from.name} to ${leg.to.name}?`,
      },
    },
  ];
};

const fasterTransport: RuleFn = (c) => {
  const best = swapsOf(c)
    .filter((x) => x.faster && (x.faster.current.minutes ?? 0) >= 360)
    .sort((x, y) => (y.faster?.savesMinutes ?? 0) - (x.faster?.savesMinutes ?? 0))[0];
  const swap = best?.faster;
  if (!best || !swap) return [];
  const { leg } = best;
  const cost = swap.saves !== null && swap.saves < 0 ? ` for about ${c.money(-swap.saves)} more` : "";
  return [
    {
      id: `faster-${leg.to.id}`,
      text: `${leg.from.name} → ${leg.to.name} takes about ${formatDuration(swap.current.minutes)} by ${MODE_LABEL[leg.mode].toLowerCase()}. ${capital(mode(swap.option.mode))} saves ${formatDuration(swap.savesMinutes)}${cost}.`,
      tone: "info",
      action: {
        kind: "ask",
        prompt: `How do we get from ${leg.from.name} to ${leg.to.name} quickly by ${MODE_LABEL[swap.option.mode].toLowerCase()}?`,
      },
    },
  ];
};

/** Days of the trip so far and in total, in the trip's time zone, and whether its last day has passed. */
function tripDays(b: TripBundle, now: number): { elapsed: number; total: number; over: boolean } | null {
  const today = dayKey(now, b.trip.timeZone);
  if (today < b.trip.startDate) return null;
  const total = daysBetween(b.trip.startDate, b.trip.endDate) + 1;
  if (total < 1) return null;
  const elapsed = Math.min(total, daysBetween(b.trip.startDate, today) + 1);
  return { elapsed, total, over: today > b.trip.endDate };
}

const budgetPace: RuleFn = ({ b, a, now, money }) => {
  const use = budgetUse(a);
  const days = tripDays(b, now);
  if (!use || !days || a.total === 0) return [];
  const left = days.total - days.elapsed;
  if (a.total > use.budget)
    return [
      {
        id: "pace",
        text: `You've spent ${money(a.total)}, ${money(a.total - use.budget)} over the ${money(use.budget)} budget.`,
        tone: "bad",
        action: { kind: "ask", prompt: "Where can we spend less for the rest of the trip?" },
      },
    ];
  if (days.over)
    return [
      {
        id: "pace",
        text: `The trip came in at ${money(a.total)}, ${money(use.budget - a.total)} under the ${money(use.budget)} budget.`,
        tone: "good",
        action: { kind: "ask", prompt: "How much have we spent?" },
      },
    ];
  if (left === 0)
    return [
      {
        id: "pace",
        text: `Last day: ${money(a.total)} spent, so ${money(use.budget - a.total)} of the ${money(use.budget)} budget is left for today.`,
        tone: "good",
        action: { kind: "ask", prompt: "How much have we spent?" },
      },
    ];
  const projected = hundreds((a.total / days.elapsed) * days.total);
  const perDay = hundreds((use.budget - a.total) / left);
  const dayWord = left === 1 ? "day" : `${left} days`;
  if (projected > use.budget)
    return [
      {
        id: "pace",
        text: `At this pace the trip costs about ${money(projected)}, ${money(projected - use.budget)} over budget. Keep to about ${money(perDay)} a day for the last ${dayWord}.`,
        tone: "bad",
        action: { kind: "ask", prompt: "Where can we spend less for the rest of the trip?" },
      },
    ];
  return [
    {
      id: "pace",
      text: `On pace: about ${money(projected)} by the end, within the ${money(use.budget)} budget. You can spend about ${money(perDay)} a day.`,
      tone: "good",
      action: { kind: "ask", prompt: "Is our budget OK for the rest of the trip?" },
    },
  ];
};

/**
 * What groups usually do to spend less in each everyday category, and the daily spend per person (₹, minor
 * units) above which the tip is worth showing. Rupee trips only: the levels are Indian price levels.
 */
const SAVE_IDEA: Partial<Record<Category, { idea: string; above: number }>> = {
  food: { idea: "Shared thalis and local dhabas cost far less than restaurants.", above: 60_000 },
  activities: { idea: "Combo tickets and group rates often cut entry fees.", above: 50_000 },
  shopping: { idea: "Agree a shopping limit and buy at local markets, not near monuments.", above: 50_000 },
};

const pricyCategory: RuleFn = ({ b, a, now, money }) => {
  const days = tripDays(b, now);
  const people = Math.max(1, b.members.filter(isCurrent).length);
  if (!days || b.trip.currency !== "INR") return [];
  const perDay = (total: number) => hundreds(total / people / days.elapsed);
  const top = a.byCategory
    .map((c) => ({ ...c, save: SAVE_IDEA[c.category], perPersonDay: perDay(c.total) }))
    .filter((c) => c.save && c.perPersonDay > c.save.above)
    .sort((x, y) => y.perPersonDay - x.perPersonDay)[0];
  if (!top?.save) return [];
  const label = CATEGORY_LABEL[top.category];
  const { perPersonDay } = top;
  return [
    {
      id: "pricy",
      text: `${label} is about ${money(perPersonDay)} per person per day. ${top.save.idea}`,
      tone: "info",
      action: { kind: "ask", prompt: `How can we spend less on ${label.toLowerCase()} on this trip?` },
    },
  ];
};

/** Each rule and the pages that show it, in order of importance. */
const RULES: Array<{ rule: RuleFn; pages: TipPage[] }> = [
  { rule: debts, pages: ["overview"] },
  { rule: budgetPace, pages: ["overview", "expenses", "insights"] },
  { rule: cheaperTransport, pages: ["overview", "route", "insights"] },
  { rule: nextStop, pages: ["overview", "route"] },
  { rule: fasterTransport, pages: ["route"] },
  { rule: overBudget, pages: ["overview", "expenses", "insights"] },
  { rule: nextPayer, pages: ["overview", "expenses"] },
  { rule: pricyCategory, pages: ["expenses", "insights"] },
  { rule: spending, pages: ["overview", "expenses", "insights"] },
  { rule: housekeeping, pages: ["overview", "expenses"] },
];

/**
 * Tips for a page: the next useful things to do and ways to save, ranked, from the trip's live data.
 * Every fact and amount is computed here by code; the AI model only answers when a person taps an "ask" item,
 * and then from the same trip analysis. Returns at most `limit` items.
 */
export function recommend(
  b: TripBundle,
  a: TripAnalysis,
  meUid: string,
  now: number,
  limit = 4,
  page: TipPage = "overview",
): Recommendation[] {
  const ctx: Ctx = {
    b,
    a,
    me: meUid,
    now,
    base: `/t/${b.trip.id}`,
    money: (m) => formatMoney(m, b.trip.currency, { whole: true }),
  };
  return RULES.filter((r) => r.pages.includes(page))
    .flatMap((r) => r.rule(ctx))
    .slice(0, limit);
}
