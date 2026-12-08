"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { TripBundle } from "@/lib/domain/types";
import { getRepo } from "@/lib/data";
import type { Me, TripSummary } from "@/lib/data/repo";
import { runInBackground } from "@/lib/async";

type TripState =
  | { status: "loading" }
  | { status: "ready"; bundle: TripBundle }
  | { status: "missing" }
  | { status: "error"; error: Error };

/** One live subscription per trip, shared by every component that shows it. */
class TripStore {
  private state: TripState = { status: "loading" };
  private readonly listeners = new Set<() => void>();
  private stop: (() => void) | null = null;

  constructor(private readonly tripId: string) {}

  private idle: ReturnType<typeof setTimeout> | null = null;

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    if (this.idle) clearTimeout(this.idle);
    this.idle = null;
    this.stop ??= getRepo().subscribeTrip(this.tripId, (bundle, error) => {
      if (error) this.state = { status: "error", error };
      else this.state = bundle ? { status: "ready", bundle } : { status: "missing" };
      this.listeners.forEach((x) => x());
    });
    return () => {
      this.listeners.delete(l);
      // Components swap during navigation (skeleton → page), so wait before closing the live connection.
      // Closing at once would hand the next component a fresh "loading" store and loop.
      if (this.listeners.size === 0) this.idle = setTimeout(this.close, IDLE_CLOSE_MS);
    };
  };

  private close = () => {
    if (this.listeners.size > 0) return;
    this.stop?.();
    this.stop = null;
    stores.delete(this.tripId);
  };

  get = () => this.state;
}

const stores = new Map<string, TripStore>();
const IDLE_CLOSE_MS = 30_000;
const LOADING: TripState = { status: "loading" };

function storeFor(tripId: string): TripStore {
  let s = stores.get(tripId);
  if (!s) {
    s = new TripStore(tripId);
    stores.set(tripId, s);
  }
  return s;
}

export function useTrip(tripId: string): TripState {
  const store = storeFor(tripId);
  return useSyncExternalStore(store.subscribe, store.get, () => LOADING);
}

/** The signed-in person (anonymous until they choose Google). */
export function useMe(): { me: Me | null; setName: (name: string) => Promise<Me> } {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let alive = true;
    runInBackground(
      getRepo()
        .me()
        .then((m) => alive && setMe(m)),
    );
    return () => {
      alive = false;
    };
  }, []);
  const setName = async (name: string) => {
    const m = await getRepo().setMyName(name.trim());
    setMe(m);
    return m;
  };
  return { me, setName };
}

export function useMyTrips(): TripSummary[] | null {
  const [trips, setTrips] = useState<TripSummary[] | null>(null);
  useEffect(() => getRepo().subscribeMyTrips(setTrips), []);
  return trips;
}
