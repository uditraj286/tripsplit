"use client";

import { useEffect, useState } from "react";
import type { Sight } from "@/lib/places/sights";

export type StopSights = { sights: Sight[] };
type Where = { id: string; name: string; lat: number; lon: number };

const pending = new Map<string, Promise<StopSights | null>>();

function load(s: Where): Promise<StopSights | null> {
  const qs = new URLSearchParams({ lat: s.lat.toFixed(4), lon: s.lon.toFixed(4), name: s.name });
  const key = qs.toString();
  let p = pending.get(key);
  if (!p) {
    p = fetch(`/api/sights?${key}`)
      .then((r) => (r.ok ? (r.json() as Promise<StopSights>) : null))
      .catch(() => null);
    pending.set(key, p);
  }
  return p;
}

/** Nearby sights for every placed stop, loaded once per place and shared across the app. */
export function useSights(stops: readonly Where[]): Map<string, StopSights> {
  const [data, setData] = useState(new Map<string, StopSights>());
  // A value key: the lookup re-runs only when a stop's id, name or position changes, not on every new array.
  const key = JSON.stringify(stops.map(({ id, name, lat, lon }) => ({ id, name, lat, lon })));
  useEffect(() => {
    let gone = false;
    const places = JSON.parse(key) as Where[];
    Promise.all(places.map(async (s) => [s.id, await load(s)] as const)).then(
      (rows) => {
        if (gone) return;
        setData(new Map(rows.filter((r): r is readonly [string, StopSights] => r[1] !== null)));
      },
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, [key]);
  return data;
}
