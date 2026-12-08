import type { TripBundle } from "@/lib/domain/types";
import type { TripAnalysis } from "@/lib/engine/analysis";
import { formatMoney } from "@/lib/engine/money";
import { joinedAt, leftAt } from "@/lib/engine/eligibility";
import { CATEGORY_LABEL } from "@/lib/labels";

export interface Insight {
  id: string;
  big: string;
  headline: string;
  body: string;
}

function settleInsight(a: TripAnalysis): Insight {
  if (a.settlement.length === 0)
    return {
      id: "settle",
      big: "₹0",
      headline: "owed between friends.",
      body: "Every bill has been paid back. New bills will show up here as soon as they are added.",
    };
  const saved = a.naiveTransfers - a.settlement.length;
  return {
    id: "settle",
    big: String(a.settlement.length),
    headline: `${a.settlement.length === 1 ? "payment" : "payments"} settle the whole trip.`,
    body:
      saved > 0
        ? `Without simplifying, the group would need ${a.naiveTransfers} separate paybacks. That's ${saved} fewer transfers to chase.`
        : "Every balance is already as simple as it gets.",
  };
}

/**
 * Plain-language observations, computed by code from the trip's numbers. (The AI model may only re-word these;
 * it never produces a number.) Ordered from most to least useful.
 */
export function buildInsights(b: TripBundle, a: TripAnalysis): Insight[] {
  const cur = b.trip.currency;
  const out: Insight[] = [];
  if (a.total === 0) {
    return [
      {
        id: "empty",
        big: "0",
        headline: "No expenses yet.",
        body: "Add the first one: who paid, how much, and who it was for. Balances update for everyone instantly.",
      },
    ];
  }

  if (a.naiveTransfers > 0) out.push(settleInsight(a));

  const topCat = [...a.byCategory].sort((x, y) => y.total - x.total)[0];
  if (topCat && topCat.total > 0) {
    const pct = Math.round((topCat.total / a.total) * 100);
    out.push({
      id: "category",
      big: `${pct}%`,
      headline: `of the spend went on ${CATEGORY_LABEL[topCat.category].toLowerCase()}.`,
      body: `${formatMoney(topCat.total, cur)} out of ${formatMoney(a.total, cur)} in total.`,
    });
  }

  const over = a.byCategory.filter((c) => c.budget !== null && c.budget > 0 && c.total > c.budget);
  for (const c of over.slice(0, 1)) {
    const pct = Math.round(((c.total - (c.budget ?? 0)) / (c.budget ?? 1)) * 100);
    out.push({
      id: `budget-${c.category}`,
      big: `+${pct}%`,
      headline: `over the ${CATEGORY_LABEL[c.category].toLowerCase()} budget.`,
      body: `${formatMoney(c.total, cur)} spent against a plan of ${formatMoney(c.budget ?? 0, cur)}.`,
    });
  }

  if (a.peakDay && a.peakDay.total > 0) {
    out.push({
      id: "peak",
      big: a.peakDay.name,
      headline: "was the most expensive day.",
      body: `${formatMoney(a.peakDay.total, cur)} across ${a.peakDay.count} ${a.peakDay.count === 1 ? "expense" : "expenses"}.`,
    });
  }

  const late = b.members.filter((m) => joinedAt(m) > b.trip.createdAt + 3_600_000 || leftAt(m) !== null);
  for (const m of late.slice(0, 1)) {
    const charged = b.expenses.filter((e) => e.split.participants.includes(m.uid)).length;
    out.push({
      id: `fair-${m.uid}`,
      big: `${charged}/${b.expenses.length}`,
      headline: `expenses include ${m.name}.`,
      body: `${m.name} ${leftAt(m) === null ? "joined late" : "left early"}, so they're only charged for what happened while they were there.`,
    });
  }
  return out;
}
