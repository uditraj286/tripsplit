import { generateKeyBetween } from "fractional-indexing";
import type { Stop, TravelMode } from "@/lib/domain/types";

/** Stops in route order. Equal keys (two people inserting at the same spot at once) fall back to id order. */
export function orderStops<T extends Pick<Stop, "orderKey" | "id">>(stops: readonly T[]): T[] {
  return [...stops].sort((a, b) => {
    if (a.orderKey !== b.orderKey) return a.orderKey < b.orderKey ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Order key for a stop placed at `index` in the ordered list (0 = new origin, length = new destination).
 * Only the new or moved stop is written, so the rest of the route is never rewritten and concurrent edits can't clash.
 */
export function keyForIndex(ordered: readonly Pick<Stop, "orderKey">[], index: number): string {
  const i = Math.max(0, Math.min(index, ordered.length));
  const before = ordered[i - 1]?.orderKey ?? null;
  let after = ordered[i]?.orderKey ?? null;
  // Duplicate keys from a race: generate after the previous one, which still sorts before `after`'s successor.
  if (before !== null && after !== null && before >= after) after = null;
  return generateKeyBetween(before, after);
}

/** Order key to move stop `from` to position `to` (indexes in the current order). */
export function keyForMove(
  ordered: readonly Pick<Stop, "orderKey" | "id">[],
  from: number,
  to: number,
): string {
  const rest = ordered.filter((_, i) => i !== from);
  return keyForIndex(rest, to);
}

export interface Leg {
  from: Pick<Stop, "id" | "name" | "lat" | "lon" | "departAt">;
  to: Pick<Stop, "id" | "name" | "lat" | "lon" | "arriveAt">;
  mode: TravelMode;
  km: number | null;
  minutes: number | null;
  co2Kg: number | null;
}

/**
 * Typical door-to-door speeds (km/h) and per-passenger emissions (kg CO₂e per km).
 * Emission factors: UK DESNZ "Greenhouse gas reporting: conversion factors 2023" (passenger transport),
 * rounded; Indian rail and metro use the lower electric-traction figure. Estimates for comparison only.
 */
export const MODE_FACTS: Record<
  TravelMode,
  { label: string; kmh: number; co2PerKm: number; detour: number }
> = {
  car: { label: "Car / cab", kmh: 55, co2PerKm: 0.171, detour: 1.3 },
  bus: { label: "Bus", kmh: 45, co2PerKm: 0.097, detour: 1.3 },
  train: { label: "Train", kmh: 60, co2PerKm: 0.035, detour: 1.25 },
  flight: { label: "Flight", kmh: 600, co2PerKm: 0.246, detour: 1.05 },
  bike: { label: "Bike / two-wheeler", kmh: 40, co2PerKm: 0.114, detour: 1.3 },
  walk: { label: "Walking", kmh: 4.5, co2PerKm: 0, detour: 1.3 },
  ferry: { label: "Ferry", kmh: 25, co2PerKm: 0.113, detour: 1.2 },
  metro: { label: "Metro", kmh: 32, co2PerKm: 0.028, detour: 1.2 },
};

/** Great-circle distance in km (haversine). */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** The journey between every two consecutive stops, with an estimated distance, time and CO₂. */
export function legsOf(ordered: readonly Stop[]): Leg[] {
  const legs: Leg[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const from = ordered[i - 1] as Stop;
    const to = ordered[i] as Stop;
    const facts = MODE_FACTS[to.modeIn];
    let km: number | null = null;
    if (from.lat !== null && from.lon !== null && to.lat !== null && to.lon !== null) {
      km = Math.round(haversineKm(from.lat, from.lon, to.lat, to.lon) * facts.detour);
    }
    legs.push({
      from,
      to,
      mode: to.modeIn,
      km,
      minutes: km === null ? null : Math.round((km / facts.kmh) * 60),
      co2Kg: km === null ? null : Math.round(km * facts.co2PerKm * 10) / 10,
    });
  }
  return legs;
}

/** "3 h 20 min" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
