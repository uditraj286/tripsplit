import type { TripBundle } from "@/lib/domain/types";
import type { TripAnalysis } from "@/lib/engine/analysis";
import { formatMoney } from "@/lib/engine/money";
import { orderStops } from "@/lib/engine/route";
import { isCurrent } from "@/lib/engine/eligibility";
import { CATEGORY_LABEL } from "@/lib/labels";
import { lastDayVsAverage } from "@/lib/dashboard";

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
type Rule = (c: Ctx) => Recommendation[];
const nameIn = (b: TripBundle, uid: string) => b.members.find((m) => m.uid === uid)?.name ?? "someone";

const debts: Rule = ({ b, a, me, base, money }) => {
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

const nextStop: Rule = ({ b, now, base }) => {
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

const overBudget: Rule = ({ a, money }) => {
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

const nextPayer: Rule = ({ b, a }) => {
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

const spending: Rule = ({ a, money }) => {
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

const housekeeping: Rule = ({ b, base }) => {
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

const RULES: Rule[] = [debts, nextStop, overBudget, nextPayer, spending, housekeeping];

/**
 * "Recommended for you" in the assistant: the next useful things to do, ranked, from the trip's live data.
 * Every fact and amount is computed here by code; Gemini only answers when a person taps an "ask" item,
 * and then from the same trip analysis. Returns at most `limit` items.
 */
export function recommend(
  b: TripBundle,
  a: TripAnalysis,
  meUid: string,
  now: number,
  limit = 4,
): Recommendation[] {
  const ctx: Ctx = {
    b,
    a,
    me: meUid,
    now,
    base: `/t/${b.trip.id}`,
    money: (m) => formatMoney(m, b.trip.currency),
  };
  return RULES.flatMap((rule) => rule(ctx)).slice(0, limit);
}
