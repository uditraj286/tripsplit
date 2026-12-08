import { CATEGORIES, type Category, type TripBundle } from "@/lib/domain/types";
import { computeBalances, netMap, type PersonTotals } from "@/lib/engine/balances";
import { settle } from "@/lib/engine/settle";
import { dateRange, dayKey, dayNumber } from "@/lib/engine/time";
import { orderStops } from "@/lib/engine/route";
import { sharesOf } from "@/lib/engine/split";

export interface DayPoint {
  date: string;
  /** Day number from the trip's start (Day 1). Zero or negative before the trip, past the end after it. */
  day: number;
  /** Short axis label: always the calendar date ("9 Dec"), so days before, during and after the trip read alike. */
  label: string;
  /** Spoken name: "Day 3" or "30 Nov". */
  name: string;
  total: number;
  count: number;
}

export interface TripAnalysis {
  total: number;
  expenseCount: number;
  people: PersonTotals[];
  byCategory: Array<{ category: Category; total: number; budget: number | null }>;
  byDay: DayPoint[];
  byStop: Array<{ stopId: string | null; name: string; total: number; count: number }>;
  byPersonCategory: Map<string, Map<Category, number>>;
  settlement: ReturnType<typeof settle>;
  /** Payments a naive "everyone pays back whoever they owe" approach would need, for comparison. */
  naiveTransfers: number;
  peakDay: DayPoint | null;
  topSpender: PersonTotals | null;
}

const SHORT_DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function dayPoint(start: string, end: string, date: string): DayPoint {
  const day = dayNumber(start, date);
  const inside = date >= start && date <= end;
  const short = SHORT_DATE.format(Date.parse(`${date}T00:00:00Z`));
  return {
    date,
    day,
    label: short,
    name: inside ? `Day ${day}` : short,
    total: 0,
    count: 0,
  };
}

/**
 * The days to chart: the trip's own dates, plus any day with spending before or after them, so an expense logged
 * today always shows up live even when the trip dates are in the future or already past. Empty days in between are
 * left out, so a booking made two weeks early doesn't stretch the chart.
 */
export function spendDays(start: string, end: string, expenseDays: string[]): string[] {
  return [...new Set([...dateRange(start, end), ...expenseDays])].sort();
}

/** Everything the end-of-trip report and the dashboard show. Pure and deterministic. */
export function analyse(bundle: TripBundle): TripAnalysis {
  const { trip, members, expenses, payments, stops } = bundle;
  const rows = computeBalances(members, expenses, payments);
  const people = [...rows.values()];
  const total = expenses.reduce((s, e) => s + e.baseAmount, 0);

  const cat = new Map<Category, number>(CATEGORIES.map((c) => [c, 0]));
  const byPersonCategory = new Map<string, Map<Category, number>>();
  const debts = new Set<string>();
  for (const e of expenses) {
    cat.set(e.category, (cat.get(e.category) ?? 0) + e.baseAmount);
    for (const [uid, share] of sharesOf(e)) {
      const m = byPersonCategory.get(uid) ?? new Map<Category, number>();
      m.set(e.category, (m.get(e.category) ?? 0) + share);
      byPersonCategory.set(uid, m);
      if (uid !== e.paidBy) debts.add(`${uid}->${e.paidBy}`);
    }
  }

  const dayIndex = new Map(
    spendDays(
      trip.startDate,
      trip.endDate,
      expenses.map((e) => dayKey(e.occurredAt, trip.timeZone)),
    ).map((d) => [d, dayPoint(trip.startDate, trip.endDate, d)]),
  );
  for (const e of expenses) {
    const p = dayIndex.get(dayKey(e.occurredAt, trip.timeZone));
    if (!p) continue;
    p.total += e.baseAmount;
    p.count += 1;
  }
  const byDay = [...dayIndex.values()];

  const ordered = orderStops(stops);
  const stopTotals = new Map<string | null, { total: number; count: number }>();
  for (const e of expenses) {
    const key = e.stopId && ordered.some((s) => s.id === e.stopId) ? e.stopId : null;
    const cur = stopTotals.get(key) ?? { total: 0, count: 0 };
    stopTotals.set(key, { total: cur.total + e.baseAmount, count: cur.count + 1 });
  }
  const byStop: TripAnalysis["byStop"] = ordered.map((s) => ({
    stopId: s.id,
    name: s.name,
    ...(stopTotals.get(s.id) ?? { total: 0, count: 0 }),
  }));
  const unassigned = stopTotals.get(null);
  if (unassigned) byStop.push({ stopId: null, name: "Not at a stop", ...unassigned });

  const peakDay = byDay.reduce<DayPoint | null>((best, d) => (d.total > (best?.total ?? 0) ? d : best), null);
  const topSpender = people.reduce<PersonTotals | null>(
    (best, p) => (p.paid > (best?.paid ?? 0) ? p : best),
    null,
  );

  return {
    total,
    expenseCount: expenses.length,
    people,
    byCategory: CATEGORIES.map((c) => ({
      category: c,
      total: cat.get(c) ?? 0,
      budget: trip.budgets[c] ?? null,
    })),
    byDay,
    byStop,
    byPersonCategory,
    settlement: settle(netMap(rows)),
    naiveTransfers: debts.size,
    peakDay,
    topSpender,
  };
}
