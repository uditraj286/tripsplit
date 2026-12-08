import { CATEGORIES, type Category, type TripBundle } from "@/lib/domain/types";
import type { TripAnalysis } from "@/lib/engine/analysis";

/** Numbers for the dashboard cards (ADR-0012). Pure, deterministic and computed from the trip; never by AI. */

export type DayPart = "morning" | "afternoon" | "evening";
export const DAY_PARTS: Array<{ key: DayPart; label: string; hours: string }> = [
  { key: "morning", label: "Morning", hours: "5 AM–12 PM" },
  { key: "afternoon", label: "Afternoon", hours: "12–5 PM" },
  { key: "evening", label: "Evening and night", hours: "5 PM–5 AM" },
];

function hourIn(ms: number, timeZone: string): number {
  const h = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(ms);
  return Number.parseInt(h, 10) % 24;
}

function partOf(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "evening";
}

/** Share of spending (whole percents that add up to 100, or all 0) by time of day, in the trip's time zone. */
export function spendByDayPart(b: TripBundle): Record<DayPart, number> {
  const sums: Record<DayPart, number> = { morning: 0, afternoon: 0, evening: 0 };
  for (const e of b.expenses) sums[partOf(hourIn(e.occurredAt, b.trip.timeZone))] += e.baseAmount;
  const total = sums.morning + sums.afternoon + sums.evening;
  if (!total) return { morning: 0, afternoon: 0, evening: 0 };
  const morning = Math.round((sums.morning / total) * 100);
  const afternoon = Math.round((sums.afternoon / total) * 100);
  return { morning, afternoon, evening: 100 - morning - afternoon };
}

export interface HeatCell {
  day: number;
  category: Category;
  total: number;
  /** 0 = nothing spent, 1 = low, 2 = medium, 3 = high (thirds of the largest cell). */
  level: 0 | 1 | 2 | 3;
}

/** Spending per category per trip day (the reference's activity heatmap). Only categories with spending, last 7 days. */
export function spendHeatmap(
  b: TripBundle,
  a: TripAnalysis,
): { days: number[]; dates: string[]; labels: string[]; rows: Category[]; cells: HeatCell[]; max: number } {
  // The 7 days ending on the latest day with spending (or the trip's last day), so today's spend is always in view.
  const lastSpend = a.byDay.findLastIndex((d) => d.count > 0);
  let end = lastSpend >= 0 ? lastSpend + 1 : a.byDay.length;
  const start = Math.max(0, end - 7);
  // Fewer than 7 days before it? Fill the rest with the days that follow, so the grid is always a full week.
  end = Math.min(a.byDay.length, start + 7);
  const shown = a.byDay.slice(start, end);
  const days = shown.map((d) => d.day);
  const dates = shown.map((d) => d.date);
  const labels = shown.map((d) => d.label);
  const rows = CATEGORIES.filter((c) => (a.byCategory.find((x) => x.category === c)?.total ?? 0) > 0);
  const byDay = new Map(a.byDay.map((d) => [d.date, d.day]));
  const sums = new Map<string, number>();
  for (const e of b.expenses) {
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: b.trip.timeZone }).format(e.occurredAt);
    const day = byDay.get(date);
    if (day === undefined) continue;
    const k = `${day}:${e.category}`;
    sums.set(k, (sums.get(k) ?? 0) + e.baseAmount);
  }
  const max = Math.max(0, ...[...sums.values()]);
  const cells: HeatCell[] = [];
  for (const category of rows)
    for (const day of days) {
      const total = sums.get(`${day}:${category}`) ?? 0;
      const level = (total === 0 ? 0 : Math.min(3, Math.ceil((total / max) * 3))) as HeatCell["level"];
      cells.push({ day, category, total, level });
    }
  return { days, dates, labels, rows, cells, max };
}

/** How much of what was owed has already been paid back: settle-up payments ÷ (payments + still owed). 0–100. */
export function settledPercent(b: TripBundle, a: TripAnalysis): number {
  const paid = b.payments.reduce((s, p) => s + p.amount, 0);
  const owed = a.settlement.reduce((s, t) => s + t.amount, 0);
  if (paid + owed === 0) return 100;
  return Math.round((paid / (paid + owed)) * 100);
}

/** Total budget and the share used, or null when no budget is set. */
export function budgetUse(a: TripAnalysis): { budget: number; percent: number } | null {
  const budget = a.byCategory.reduce((s, c) => s + (c.budget ?? 0), 0);
  if (!budget) return null;
  return { budget, percent: Math.round((a.total / budget) * 100) };
}

/** The latest day with spending compared with the average of all days with spending, in whole percent. */
export function lastDayVsAverage(
  a: TripAnalysis,
): { day: number; name: string; total: number; percent: number } | null {
  const active = a.byDay.filter((d) => d.total > 0);
  const last = active.at(-1);
  if (!last || active.length < 2) return null;
  const avg = active.reduce((s, d) => s + d.total, 0) / active.length;
  return {
    day: last.day,
    name: last.name,
    total: last.total,
    percent: Math.round(((last.total - avg) / avg) * 100),
  };
}
