import type { Currency, Member, TravelMode } from "@/lib/domain/types";
import { isActiveAt, isCurrent } from "@/lib/engine/eligibility";
import { MODE_FACTS, type Leg } from "@/lib/engine/route";

/**
 * Typical fares in India, in paise per km. Estimates for comparing options, never for booking:
 * - train: IRCTC sleeper / 3A average base fare, about ₹1.5 per km per person;
 * - bus: state transport ordinary / AC average, about ₹2;
 * - car: outstation cab, about ₹13 per km for the whole car (up to 4 people share it);
 * - flight: domestic economy booked a few weeks ahead, about ₹5;
 * - bike: two-wheeler fuel at about 40 km per litre, about ₹3;
 * - metro and ferry: about ₹2; walking: free.
 */
export const MODE_FARE: Record<TravelMode, { paisePerKm: number; perVehicle?: number }> = {
  train: { paisePerKm: 150 },
  bus: { paisePerKm: 200 },
  car: { paisePerKm: 1300, perVehicle: 4 },
  flight: { paisePerKm: 500 },
  bike: { paisePerKm: 300 },
  metro: { paisePerKm: 200 },
  ferry: { paisePerKm: 200 },
  walk: { paisePerKm: 0 },
};

/** Fixed time on top of moving time: getting to the airport or station, check-in, boarding. */
const OVERHEAD_MIN: Record<TravelMode, number> = {
  flight: 150,
  train: 30,
  bus: 15,
  car: 0,
  bike: 0,
  walk: 0,
  ferry: 20,
  metro: 10,
};

export interface ModeOption {
  mode: TravelMode;
  km: number;
  minutes: number;
  /** Estimated cost for the whole group in minor units, or null when the trip is not in rupees. */
  cost: number | null;
  co2Kg: number;
}

/** Whether a mode makes sense for a trip of this length. */
function sensible(mode: TravelMode, km: number, current: TravelMode): boolean {
  if (mode === current) return true;
  switch (mode) {
    case "walk":
      return km < 5;
    case "metro":
      return km < 40;
    case "bike":
      return km <= 250;
    case "train":
      return km >= 50;
    case "flight":
      return km >= 300;
    case "ferry":
      return false;
    default:
      return true;
  }
}

/** Round a rupee estimate to the nearest ₹10 so it never looks more exact than it is. */
const roundCost = (paise: number) => Math.round(paise / 1000) * 1000;

/** How many people travel a leg: those on the trip when it leaves (else everyone on the trip now). */
export function travellersOn(leg: Leg, members: readonly Pick<Member, "intervals">[]): number {
  const t = leg.from.departAt ?? leg.to.arriveAt;
  const n = t === null ? members.filter(isCurrent).length : members.filter((m) => isActiveAt(m, t)).length;
  return Math.max(1, n);
}

/** Every sensible way to travel a leg, with estimated time, group cost and CO₂ per person. */
export function compareModes(leg: Leg, people: number, currency: Currency): ModeOption[] {
  if (leg.km === null) return [];
  const straight = leg.km / MODE_FACTS[leg.mode].detour;
  const group = Math.max(1, people);
  return (Object.keys(MODE_FACTS) as TravelMode[])
    .filter((mode) => sensible(mode, straight, leg.mode))
    .map((mode) => {
      const facts = MODE_FACTS[mode];
      const fare = MODE_FARE[mode];
      const km = Math.round(straight * facts.detour);
      const units = fare.perVehicle ? Math.ceil(group / fare.perVehicle) : group;
      return {
        mode,
        km,
        minutes: Math.round((km / facts.kmh) * 60) + OVERHEAD_MIN[mode],
        cost: currency === "INR" ? roundCost(km * fare.paisePerKm * units) : null,
        co2Kg: Math.round(km * facts.co2PerKm * 10) / 10,
      };
    });
}

export interface Swap {
  option: ModeOption;
  current: ModeOption;
  /** Money saved for the group (minor units), negative when it costs more; null without prices. */
  saves: number | null;
  /** Minutes saved, negative when slower. */
  savesMinutes: number;
}

const swapOf = (option: ModeOption, current: ModeOption): Swap => ({
  option,
  current,
  saves: option.cost !== null && current.cost !== null ? current.cost - option.cost : null,
  savesMinutes: current.minutes - option.minutes,
});

/**
 * The cheapest and the fastest alternative to the current mode, when they are a real improvement:
 * cheaper by at least ₹200 and 15%, or faster by at least 45 minutes and 25%.
 */
export function bestSwaps(
  leg: Leg,
  people: number,
  currency: Currency,
): { cheaper: Swap | null; faster: Swap | null } {
  const options = compareModes(leg, people, currency);
  const current = options.find((o) => o.mode === leg.mode);
  if (!current) return { cheaper: null, faster: null };
  const others = options.filter((o) => o.mode !== leg.mode);

  let cheaper: Swap | null = null;
  if (current.cost !== null) {
    const best = [...others].sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0) || a.minutes - b.minutes)[0];
    const swap = best && swapOf(best, current);
    if (swap?.saves && swap.saves >= 20_000 && swap.saves >= current.cost * 0.15) cheaper = swap;
  }

  let faster: Swap | null = null;
  const quickest = [...others].sort((a, b) => a.minutes - b.minutes)[0];
  const quick = quickest && swapOf(quickest, current);
  if (quick && quick.savesMinutes >= 45 && quick.savesMinutes >= current.minutes * 0.25) faster = quick;

  return { cheaper, faster };
}
