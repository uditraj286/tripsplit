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
  const key = stops.map((s) => `${s.id}:${s.lat}:${s.lon}:${s.name}`).join("|");
  useEffect(() => {
    let gone = false;
    Promise.all(stops.map(async (s) => [s.id, await load(s)] as const)).then(
      (rows) => {
        if (gone) return;
        setData(new Map(rows.filter((r): r is readonly [string, StopSights] => r[1] !== null)));
      },
      () => undefined,
    );
    return () => {
      gone = true;
    };
    // `key` captures every stop field the lookup depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return data;
}
