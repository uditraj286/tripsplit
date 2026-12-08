import { z } from "zod";
import { priceSchema, priceTargetSchema, type PriceObs, type PriceTarget } from "@/lib/domain/types";
import type { TripPrices } from "@/lib/data/repo";

/**
 * Fallback store for the price tracker on cloud trips. When the database refuses prices (its rules for them
 * aren't deployed), fares and alerts are kept in this browser so the tracker keeps working instead of failing.
 */
const MAX = 300;
const key = (tripId: string) => `tripsplit.devicePrices.${tripId}`;
const stored = z.object({ prices: z.array(priceSchema), targets: z.array(priceTargetSchema) });

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readDevicePrices(tripId: string): Pick<TripPrices, "prices" | "targets"> {
  const raw = storage()?.getItem(key(tripId));
  if (!raw) return { prices: [], targets: [] };
  try {
    const parsed = stored.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { prices: [], targets: [] };
  } catch {
    return { prices: [], targets: [] };
  }
}

function write(tripId: string, next: Pick<TripPrices, "prices" | "targets">) {
  storage()?.setItem(key(tripId), JSON.stringify(next));
}

export function saveDevicePrice(tripId: string, price: PriceObs) {
  const p = priceSchema.parse(price);
  const cur = readDevicePrices(tripId);
  write(tripId, { ...cur, prices: [...cur.prices.filter((x) => x.id !== p.id), p].slice(-MAX) });
}

export function saveDeviceTarget(tripId: string, target: PriceTarget) {
  const t = priceTargetSchema.parse(target);
  const cur = readDevicePrices(tripId);
  write(tripId, { ...cur, targets: [...cur.targets.filter((x) => x.legKey !== t.legKey), t] });
}

/** The newest first, as the cloud query returns them. */
export function devicePricesView(tripId: string): TripPrices {
  const { prices, targets } = readDevicePrices(tripId);
  return { prices: [...prices].sort((a, b) => b.at - a.at), targets, deviceOnly: true };
}

export const isPermissionError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).toLowerCase().includes("permission");
