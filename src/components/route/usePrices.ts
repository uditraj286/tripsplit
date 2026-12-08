"use client";

import { useSyncExternalStore } from "react";
import { getRepo } from "@/lib/data";
import type { TripPrices } from "@/lib/data/repo";
import type { PriceObs, PriceTarget, TravelMode } from "@/lib/domain/types";
import { newId } from "@/lib/ids";

/** One live subscription per trip for the price tracker, shared by every leg on the page (ADR-0018). */
const EMPTY: TripPrices = { prices: [], targets: [] };

class PriceStore {
  private state = EMPTY;
  private readonly listeners = new Set<() => void>();
  private stop: (() => void) | null = null;

  constructor(private readonly tripId: string) {}

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    this.stop ??= getRepo().subscribePrices(this.tripId, (p) => {
      this.state = p;
      this.listeners.forEach((x) => x());
    });
    return () => {
      this.listeners.delete(l);
      if (this.listeners.size > 0) return;
      this.stop?.();
      this.stop = null;
      stores.delete(this.tripId);
    };
  };

  get = () => this.state;
}

const stores = new Map<string, PriceStore>();

/** The fares already loaded for a trip, outside React (the chat uses this to skip fares it already saved). */

export function usePrices(tripId: string): TripPrices {
  let store = stores.get(tripId);
  if (!store) {
    store = new PriceStore(tripId);
    stores.set(tripId, store);
  }
  return useSyncExternalStore(store.subscribe, store.get, () => EMPTY);
}

/** Record a fare someone saw on a booking site. */
export function logPrice(
  tripId: string,
  p: {
    legKey: string;
    source: string;
    mode: TravelMode;
    perPerson: number;
    by: PriceObs["by"];
    url?: string;
  },
): Promise<void> {
  const price: PriceObs = { id: newId(), at: Date.now(), ...p };
  return getRepo().addPrice(tripId, price);
}

/** Set the price alert for one leg. One per leg: a new one replaces the old. */
export function setPriceTarget(tripId: string, legKey: string, perPerson: number): Promise<void> {
  const safe = legKey.replace(/[^A-Za-z0-9_>-]/g, "").replaceAll(">", "_");
  const target: PriceTarget = {
    id: `target_${safe}`.slice(0, 64),
    legKey,
    kind: "target",
    perPerson,
    at: Date.now(),
  };
  return getRepo().setTarget(tripId, target);
}
