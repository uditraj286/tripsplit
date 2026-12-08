import type { Currency, Member, TravelMode } from "@/lib/domain/types";
import type { Leg } from "@/lib/engine/route";
import { isActiveAt, isCurrent } from "@/lib/engine/eligibility";
import { compareModes, type ModeOption } from "@/lib/engine/transport";
import { rideLinks, sourcesFor, type BookingSource } from "@/lib/booking";

/**
 * Compare and book: every sensible way to travel a leg, with estimated prices, and the sites to book each one.
 * Live fares from IRCTC, redBus, Uber or Ola need paid partner access, so every price here is an estimate from a
 * rate card, shown as a range, and each source opens with the route filled in so the real price is one tap away.
 */

export type CabKind = "auto" | "bikeTaxi" | "mini" | "sedan" | "suv";

/**
 * Typical app-cab rate cards in Indian cities (fare screens of Uber, Ola and Rapido in Delhi and Jaipur,
 * 2025, rounded), in paise: base fare, per km, per minute, minimum fare, and seats. Beyond 60 km the
 * outstation per-km rate applies instead (driver allowance included, no per-minute charge).
 */
export const CAB_RATES: Record<
  CabKind,
  {
    label: string;
    seats: number;
    base: number;
    perKm: number;
    perMin: number;
    min: number;
    outstationPerKm: number | null;
  }
> = {
  auto: { label: "Auto", seats: 3, base: 3000, perKm: 1500, perMin: 0, min: 3000, outstationPerKm: null },
  bikeTaxi: {
    label: "Bike taxi",
    seats: 1,
    base: 2000,
    perKm: 800,
    perMin: 100,
    min: 2500,
    outstationPerKm: null,
  },
  mini: { label: "Mini", seats: 4, base: 5000, perKm: 1200, perMin: 150, min: 9000, outstationPerKm: 1100 },
  sedan: {
    label: "Sedan",
    seats: 4,
    base: 6000,
    perKm: 1500,
    perMin: 200,
    min: 12000,
    outstationPerKm: 1300,
  },
  suv: { label: "SUV", seats: 6, base: 9000, perKm: 2000, perMin: 250, min: 18000, outstationPerKm: 1700 },
};

/** City rides end here; longer rides are priced as outstation trips. */
export const CITY_KM = 60;
/** Surge, traffic and tolls move a cab fare by about this much either way. */
const SPREAD = 0.15;

export interface CabFare {
  kind: CabKind;
  label: string;
  vehicles: number;
  /** Group total range in minor units, rounded to ₹10. */
  low: number;
  high: number;
  perPersonLow: number;
  perPersonHigh: number;
}

const r10 = (paise: number) => Math.round(paise / 1000) * 1000;

/** Estimated fares for each kind of cab for the whole group, cheapest first. INR only; [] otherwise. */
export function cabFares(km: number, minutes: number, people: number, currency: Currency): CabFare[] {
  if (currency !== "INR" || km <= 0) return [];
  const group = Math.max(1, people);
  const city = km <= CITY_KM;
  const out: CabFare[] = [];
  for (const [kind, r] of Object.entries(CAB_RATES) as Array<[CabKind, (typeof CAB_RATES)[CabKind]]>) {
    if (!city && r.outstationPerKm === null) continue;
    // Bike taxis carry one rider each: only worth showing for one or two people.
    if (kind === "bikeTaxi" && group > 2) continue;
    const one = city
      ? Math.max(r.min, r.base + km * r.perKm + minutes * r.perMin)
      : km * (r.outstationPerKm ?? 0);
    const vehicles = Math.ceil(group / r.seats);
    const mid = one * vehicles;
    const low = r10(mid * (1 - SPREAD));
    const high = r10(mid * (1 + SPREAD));
    out.push({
      kind,
      label: r.label,
      vehicles,
      low,
      high,
      perPersonLow: r10(low / group),
      perPersonHigh: r10(high / group),
    });
  }
  return out.sort((a, b) => a.low - b.low);
}

export type Badge = "planned" | "cheapest" | "fastest";

export interface CompareRow extends ModeOption {
  perPerson: number | null;
  badges: Badge[];
  sources: BookingSource[];
}

export interface CompareResult {
  rows: CompareRow[];
  /** App cabs for road legs within a city, or any car leg; empty without rupee prices. */
  cabs: CabFare[];
  cabLinks: BookingSource[];
}

const BY_SPEED = (a: ModeOption, b: ModeOption) => a.minutes - b.minutes;

/** Every way to travel this leg with price, time, CO₂, badges and booking sites. `date` is YYYY-MM-DD or null. */
export function compareAndBook(
  leg: Leg,
  people: number,
  currency: Currency,
  date: string | null,
): CompareResult {
  const all = compareModes(leg, people, currency).filter(keepMode(leg.mode));
  const road = all.find((o) => o.mode === "car");
  const showCabs = road !== undefined && (leg.mode === "car" || road.km <= CITY_KM);
  const cabs = showCabs ? cabFares(road.km, road.minutes, people, currency) : [];
  // A city cab ride is priced like the cab apps below it, so the two numbers agree.
  const carCost = cityCarCost(cabs, road?.km ?? 0);
  const options = all.map((o) => (o.mode === "car" && carCost !== null ? { ...o, cost: carCost } : o));
  const priced = options.filter((o) => o.cost !== null && o.cost > 0);
  const cheapest = [...priced].sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0) || BY_SPEED(a, b))[0]?.mode;
  const fastest = [...options].sort(BY_SPEED)[0]?.mode;
  const group = Math.max(1, people);
  const rows: CompareRow[] = options.map((o) => ({
    ...o,
    perPerson: o.cost === null ? null : r10(o.cost / group),
    badges: badgesFor(o.mode, leg.mode, cheapest, fastest, priced.length, options.length),
    sources: sourcesFor(o.mode, leg.from.name, leg.to.name, date),
  }));
  rows.sort(
    (a, b) => Number(b.mode === leg.mode) - Number(a.mode === leg.mode) || (a.cost ?? 0) - (b.cost ?? 0),
  );
  return { rows, cabs, cabLinks: showCabs ? rideLinks(leg.from, leg.to) : [] };
}

/** Walking only for short hops; metro only when the leg already goes by metro (most towns have none). */
const keepMode = (planned: TravelMode) => (o: ModeOption) => {
  if (o.mode === planned) return true;
  if (o.mode === "metro") return false;
  return o.mode !== "walk" || o.km < 5;
};

/** The middle of the cheapest car-cab range (Mini, else Sedan or SUV) for rides within a city. */
function cityCarCost(cabs: readonly CabFare[], km: number): number | null {
  if (km > CITY_KM) return null;
  const car = cabs.find((c) => c.kind === "mini" || c.kind === "sedan" || c.kind === "suv");
  return car ? r10((car.low + car.high) / 2) : null;
}

function badgesFor(
  mode: TravelMode,
  planned: TravelMode,
  cheapest: TravelMode | undefined,
  fastest: TravelMode | undefined,
  pricedCount: number,
  count: number,
): Badge[] {
  const badges: Badge[] = [];
  if (mode === planned) badges.push("planned");
  if (mode === cheapest && pricedCount > 1) badges.push("cheapest");
  if (mode === fastest && count > 1) badges.push("fastest");
  return badges;
}

/** The uids of the people on a leg: those on the trip when it leaves (else everyone on the trip now). */
export function travellerIds(leg: Leg, members: readonly Pick<Member, "uid" | "intervals">[]): string[] {
  const t = leg.from.departAt ?? leg.to.arriveAt;
  const on = members.filter((m) => (t === null ? isCurrent(m) : isActiveAt(m, t)));
  return (on.length ? on : members).map((m) => m.uid);
}

export const MODE_NOUN: Record<TravelMode, string> = {
  train: "Train",
  bus: "Bus",
  car: "Cab",
  flight: "Flight",
  bike: "Bike",
  walk: "Walk",
  ferry: "Ferry",
  metro: "Metro",
};
