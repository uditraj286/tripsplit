import type { PriceObs, PriceTarget, TravelMode } from "@/lib/domain/types";
import { daysBetween } from "@/lib/engine/time";

/**
 * The price tracker's maths (ADR-0018). Prices come from two places: the live scan (published fares a search
 * found, each with its page) and what people in the group saw on a booking site. The AI model only finds and cites
 * fares; everything below (sanity checks, the best deal, the verdict, the trend and the advice) is plain code.
 * All amounts are per person, in minor units (paise).
 */

/** Our rate-card estimate for one person, widened for fare classes: the range a real fare should sit in. */
export interface Band {
  low: number;
  high: number;
}

export const bandFor = (perPersonEstimate: number): Band => ({
  low: Math.round(perPersonEstimate * 0.7),
  high: Math.round(perPersonEstimate * 1.4),
});

/** A fare far outside the estimate is a typo, a different route or a made-up number, so it is left out. */
export function isSane(perPerson: number, band: Band | null): boolean {
  if (!band || band.low <= 0) return perPerson > 0;
  return perPerson >= band.low * 0.3 && perPerson <= band.high * 3;
}

export function saneObs(obs: readonly PriceObs[], band: Band | null): { kept: PriceObs[]; ignored: number } {
  const kept = obs.filter((o) => isSane(o.perPerson, band));
  return { kept, ignored: obs.length - kept.length };
}

const HOUR = 3_600_000;
export const FRESH_MS = 48 * HOUR;

/** The cheapest fresh fare per source (last 48 hours), cheapest first. */
export function bestNow(obs: readonly PriceObs[], now: number): PriceObs[] {
  const bySource = new Map<string, PriceObs>();
  for (const o of obs) {
    if (now - o.at > FRESH_MS || o.at > now + HOUR) continue;
    const key = o.source.toLowerCase();
    const had = bySource.get(key);
    if (!had || o.perPerson < had.perPerson || (o.perPerson === had.perPerson && o.at > had.at)) {
      bySource.set(key, o);
    }
  }
  return [...bySource.values()].sort((a, b) => a.perPerson - b.perPerson || b.at - a.at);
}

export type Verdict = "good" | "fair" | "high";

/** The p-th percentile (0–1) of sorted values, by nearest rank. */
function percentile(sorted: readonly number[], p: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[i] ?? 0;
}

/**
 * Is this a good price? Against what the group has seen in the last 30 days when there are at least three
 * prices; otherwise against the middle of our estimate.
 */
export function dealVerdict(
  price: number,
  history: readonly PriceObs[],
  band: Band | null,
  now: number,
): { verdict: Verdict; usual: number | null } {
  const recent = history
    .filter((o) => now - o.at <= 30 * 24 * HOUR)
    .map((o) => o.perPerson)
    .sort((a, b) => a - b);
  if (recent.length >= 3) {
    const usual = percentile(recent, 0.5);
    if (price <= percentile(recent, 0.25)) return { verdict: "good", usual };
    if (price >= percentile(recent, 0.75) && price > usual) return { verdict: "high", usual };
    return { verdict: "fair", usual };
  }
  if (!band) return { verdict: "fair", usual: null };
  const mid = Math.round((band.low + band.high) / 2);
  if (price < mid * 0.9) return { verdict: "good", usual: mid };
  if (price > band.high) return { verdict: "high", usual: mid };
  return { verdict: "fair", usual: mid };
}

export interface TrendPoint {
  day: string;
  low: number;
}

/** The lowest fare seen on each day, oldest first, with a sentence for screen readers and the caption. */
export function trend(
  obs: readonly PriceObs[],
  dayOf: (ms: number) => string,
  label: (day: string) => string,
): { points: TrendPoint[]; summary: string } {
  const byDay = new Map<string, number>();
  for (const o of obs) {
    const d = dayOf(o.at);
    byDay.set(d, Math.min(byDay.get(d) ?? Infinity, o.perPerson));
  }
  const points = [...byDay].map(([day, low]) => ({ day, low })).sort((a, b) => a.day.localeCompare(b.day));
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 2)
    return { points, summary: "Not enough prices yet to show a trend." };
  const change = Math.round(((last.low - first.low) / first.low) * 100);
  if (change === 0) return { points, summary: `About the same since ${label(first.day)}.` };
  const dir = change < 0 ? "Down" : "Up";
  return { points, summary: `${dir} ${Math.abs(change)}% since ${label(first.day)}.` };
}

export interface Advice {
  act: "now" | "wait" | "day";
  text: string;
}

/**
 * When to book, by way of travel and days to go. Sources:
 * - IRCTC opens reserved tickets 60 days before the journey (Railway Board, from 1 Nov 2024); Tatkal opens the
 *   day before at 10:00 for AC classes and 11:00 for sleeper (IRCTC Tatkal rules).
 * - Domestic air fares in India climb steeply inside the last two weeks (DGCA fare monitoring; airline revenue
 *   management books cheaper fare buckets first).
 * - Bus operators raise fares close to weekends and festivals (dynamic pricing on bus aggregators).
 */
export function bookingAdvice(mode: TravelMode, today: string, departs: string | null): Advice | null {
  if (!departs) return null;
  const days = daysBetween(today, departs);
  if (days < 0) return null;
  switch (mode) {
    case "train":
      if (days > 60) return { act: "wait", text: `Bookings open 60 days before, in ${days - 60} days.` };
      if (days <= 1)
        return { act: "now", text: "Try Tatkal: it opens the day before at 10 AM (AC) and 11 AM." };
      return { act: "now", text: "Book now: seats on popular trains fill up weeks ahead." };
    case "flight":
      if (days <= 14) return { act: "now", text: "Book now: fares usually rise in the last two weeks." };
      return { act: "wait", text: "You can watch for a week: fares are usually steady this far out." };
    case "bus": {
      const weekday = new Date(`${departs}T00:00:00Z`).getUTCDay();
      if (days <= 3 || weekday === 0 || weekday === 5 || weekday === 6)
        return { act: "now", text: "Book now: bus fares rise close to the day and at weekends." };
      return {
        act: "wait",
        text: "You can wait a little: weekday bus fares stay steady until a few days before.",
      };
    }
    case "car":
    case "bike":
      return { act: "day", text: "Book on the day: cab prices depend on traffic and demand at that moment." };
    default:
      return null;
  }
}

/** The newest fresh fare at or under the target, if any. */
export function targetHit(
  obs: readonly PriceObs[],
  target: PriceTarget | null,
  now: number,
): PriceObs | null {
  if (!target) return null;
  const hits = obs.filter(
    (o) => o.legKey === target.legKey && o.perPerson <= target.perPerson && now - o.at <= FRESH_MS,
  );
  return hits.sort((a, b) => b.at - a.at)[0] ?? null;
}

/** The leg key used everywhere for one leg. */
export const legKeyOf = (fromId: string, toId: string): string => `${fromId}>${toId}`;

/** How a fare moved: the newest fare against the one before it (from the same site when a site is given). */
export interface Change {
  delta: number;
  pct: number;
}

export function changeOf(values: readonly number[]): Change | null {
  const last = values.at(-1);
  const prev = values.at(-2);
  if (last === undefined || prev === undefined || prev <= 0) return null;
  const delta = last - prev;
  return { delta, pct: Math.round((delta / prev) * 1000) / 10 };
}

export type Range = "1d" | "1w" | "1m" | "all";
export const RANGE_MS: Record<Range, number> = {
  "1d": 24 * HOUR,
  "1w": 7 * 24 * HOUR,
  "1m": 30 * 24 * HOUR,
  all: Infinity,
};

/** One site's fares inside a time range, oldest first: the points of the detail chart. */
export function siteSeries(
  obs: readonly PriceObs[],
  source: string,
  range: Range,
  now: number,
): { at: number; v: number }[] {
  const key = source.toLowerCase();
  return obs
    .filter((o) => o.source.toLowerCase() === key && now - o.at <= RANGE_MS[range])
    .sort((a, b) => a.at - b.at)
    .map((o) => ({ at: o.at, v: o.perPerson }));
}

/** Low, high and count of a set of fares, for the overview table. */
export function spread(values: readonly number[]): { low: number; high: number; count: number } | null {
  if (values.length === 0) return null;
  return { low: Math.min(...values), high: Math.max(...values), count: values.length };
}
