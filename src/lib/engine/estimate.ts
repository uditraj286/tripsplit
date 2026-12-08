import type { Member, Stop, Trip } from "@/lib/domain/types";
import { isCurrent } from "@/lib/engine/eligibility";
import { legsOf, orderStops } from "@/lib/engine/route";
import { daysBetween } from "@/lib/engine/time";
import { compareModes, travellersOn } from "@/lib/engine/transport";

/**
 * "What will this trip cost?" before anyone books: travel from the fare table, plus typical Indian prices for
 * rooms, food and local spending. All figures are estimates in paise, rounded to ₹100; INR trips only, so we
 * never invent foreign prices.
 *
 * Typical prices per day (2024–25 averages on travel sites, rounded):
 * - budget: hostel or ₹1,500 double room; ₹400 food (thalis, street food); ₹300 local (autos, entry tickets);
 * - comfort: ₹3,500 three-star room; ₹800 food (restaurants); ₹600 local (cabs, guided visits);
 * - premium: ₹8,000 four-star room; ₹1,600 food; ₹1,200 local.
 * Rooms are doubles: two people share each room.
 */
export const STYLES = ["budget", "comfort", "premium"] as const;
export type TripStyle = (typeof STYLES)[number];

export const STYLE_PRICES: Record<TripStyle, { room: number; food: number; local: number }> = {
  budget: { room: 150_000, food: 40_000, local: 30_000 },
  comfort: { room: 350_000, food: 80_000, local: 60_000 },
  premium: { room: 800_000, food: 160_000, local: 120_000 },
};

/**
 * Travel class per style, as a multiplier on the fare table (which is priced at about train 3A, AC bus, a
 * sedan cab and a saver economy flight). Budget: sleeper class, ordinary buses, shared cabs. Premium: AC 2-tier,
 * Volvo sleeper buses, an SUV, flexible flight fares.
 */
export const TRAVEL_CLASS: Record<TripStyle, { factor: number; label: string }> = {
  budget: { factor: 0.6, label: "sleeper class, ordinary buses, shared cabs" },
  comfort: { factor: 1, label: "3AC trains, AC buses, a private cab" },
  premium: { factor: 1.8, label: "2AC trains, Volvo buses, an SUV, flexible fares" },
};

export interface TripEstimate {
  people: number;
  days: number;
  nights: number;
  rooms: number;
  travel: number;
  stay: number;
  food: number;
  local: number;
  total: number;
  perPerson: number;
  /** Legs whose distance is unknown (a stop without a map position), so travel is missing for them. */
  unknownLegs: number;
}

const round100 = (paise: number) => Math.round(paise / 10_000) * 10_000;

export function estimateTrip(
  trip: Pick<Trip, "currency" | "startDate" | "endDate">,
  stops: readonly Stop[],
  members: readonly Pick<Member, "intervals">[],
  style: TripStyle,
): TripEstimate | null {
  if (trip.currency !== "INR") return null;
  const people = Math.max(1, members.filter(isCurrent).length || members.length);
  const days = Math.max(1, daysBetween(trip.startDate, trip.endDate) + 1);
  const nights = Math.max(0, days - 1);
  const rooms = Math.ceil(people / 2);
  let travel = 0;
  let unknownLegs = 0;
  for (const leg of legsOf(orderStops(stops))) {
    const planned = compareModes(leg, travellersOn(leg, members), trip.currency).find(
      (o) => o.mode === leg.mode,
    );
    if (planned?.cost == null) unknownLegs++;
    else travel += planned.cost;
  }
  const p = STYLE_PRICES[style];
  const stay = round100(p.room * rooms * nights);
  const food = round100(p.food * people * days);
  const local = round100(p.local * people * days);
  travel = round100(travel * TRAVEL_CLASS[style].factor);
  const total = travel + stay + food + local;
  return {
    people,
    days,
    nights,
    rooms,
    travel,
    stay,
    food,
    local,
    total,
    perPerson: round100(total / people),
    unknownLegs,
  };
}
