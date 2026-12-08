/** Pure deal logic for the price tracker: verdicts, fresh best fares, and the headline numbers. */

import type { PriceObs, PriceTarget, TravelMode } from "@/lib/domain/types";
import type { BookingSource } from "@/lib/booking";
import {
  bandFor,
  bestNow,
  dealVerdict,
  saneObs,
  targetHit,
  type Change,
  type Verdict,
} from "@/lib/engine/deals";
import { type Stat } from "./StatCards";
import { type Guess } from "./SiteRows";

export const VERDICT: Record<Verdict, { text: string; cls: string }> = {
  good: { text: "Good deal", cls: "bg-good/15 text-good" },
  fair: { text: "Fair price", cls: "bg-ink/10 text-ink" },
  high: { text: "High price", cls: "bg-bad/10 text-bad" },
};

/** Change of a value against a base; under half a percent reads as no change, so rounding never shows a rise. */
function versus(value: number, base: number | null): Change | null {
  if (!base || base <= 0) return null;
  const pct = Math.round(((value - base) / base) * 1000) / 10;
  return Math.abs(pct) < 0.5 ? { delta: 0, pct: 0 } : { delta: value - base, pct };
}

/** What the tracker knows about one leg: fresh best fares, verdict, trend and alert. Pure, so the leg row can use it. */
export function legDeals(
  prices: readonly PriceObs[],
  targets: readonly PriceTarget[],
  legKey: string,
  estimate: number | null,
  now: number,
) {
  const band = estimate && estimate > 0 ? bandFor(estimate) : null;
  const mine = saneObs(
    prices.filter((p) => p.legKey === legKey),
    band,
  ).kept;
  const ranked = bestNow(mine, now);
  const best = ranked[0] ?? null;
  const target = targets.find((t) => t.legKey === legKey) ?? null;
  return {
    band,
    history: mine,
    ranked,
    best,
    verdict: best ? dealVerdict(best.perPerson, mine, band, now) : null,
    target,
    hit: targetHit(mine, target, now),
  };
}

export type Deals = ReturnType<typeof legDeals>;

/** The three headline numbers: best fare against the usual, the usual against our estimate, and the group total. */
export function buildStats(
  d: Deals,
  usual: number | null,
  estimate: number | null,
  people: number,
  lows: readonly number[],
  money: (v: number) => string,
): Stat[] {
  const sites = d.ranked.length;
  return [
    {
      label: "Best now",
      value: d.best ? money(d.best.perPerson) : "No fares yet",
      change: d.best ? versus(d.best.perPerson, usual) : null,
      changeSuffix: "against the usual price",
      spark: lows,
      note: d.verdict ? VERDICT[d.verdict.verdict].text : undefined,
    },
    {
      label: "Usual price",
      value: usual !== null ? money(usual) : "Not known yet",
      change: usual !== null ? versus(usual, estimate) : null,
      changeSuffix: "against our estimate",
      spark: [...d.history].sort((a, b) => a.at - b.at).map((o) => o.perPerson),
      note: "vs estimate",
    },
    {
      label: `For ${people} ${people === 1 ? "person" : "people"}`,
      value: d.best ? money(d.best.perPerson * people) : "—",
      change: null,
      spark: [],
      note: `${sites} ${sites === 1 ? "site" : "sites"} · ${d.history.length} fares`,
    },
  ];
}

/** Headline numbers before any real fare: our expected range, its middle and the group total, all marked as ours. */
export function estimateStats(g: Guess, people: number, money: (v: number) => string): Stat[] {
  return [
    {
      label: "Expected fare",
      value: `${money(g.low)}–${money(g.high)}`,
      change: null,
      spark: [],
      note: "Our estimate, each",
    },
    { label: "Usual price", value: money(g.mid), change: null, spark: [], note: "Our estimate, not live" },
    {
      label: `For ${people} ${people === 1 ? "person" : "people"}`,
      value: `${money(g.low * people)}–${money(g.high * people)}`,
      change: null,
      spark: [],
      note: "No fares logged yet",
    },
  ];
}

const isMapLink = (label: string) => /maps/i.test(label);

/** Sites a fare can be logged against. Road legs are priced on the cab apps, not on the map link. */
export function siteNamesFor(mode: TravelMode, sites: readonly BookingSource[]): string[] {
  if (mode === "car" || mode === "bike") return ["Uber", "Ola", "Rapido", "Other"];
  return [...sites.map((s) => s.label).filter((l) => !isMapLink(l)), "Other"];
}

/** Until a real fare arrives, every booking site shows our own range, clearly marked as an estimate. */
export function estimateGuesses(d: Deals, sites: readonly BookingSource[], estimate: number | null): Guess[] {
  if (d.ranked.length > 0 || !d.band || !estimate) return [];
  const { low, high } = d.band;
  return sites
    .filter((x) => !isMapLink(x.label))
    .map((x) => ({ source: x.label, href: x.href, low, high, mid: estimate }));
}

/** The entry for a site name, ignoring case. */
export const bySource = <T extends { source: string }>(
  list: readonly T[],
  name: string | null,
): T | undefined => (name ? list.find((o) => o.source.toLowerCase() === name.toLowerCase()) : undefined);
