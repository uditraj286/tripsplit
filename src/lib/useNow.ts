"use client";

import { useSyncExternalStore } from "react";

/** One shared minute clock for the whole app, so "today", "next stop" and "x min ago" move on their own. */
const MINUTE = 60_000;
const floorToMinute = (ms: number) => Math.floor(ms / MINUTE) * MINUTE;

let now = floorToMinute(Date.now());
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (!timer) {
    timer = setInterval(() => {
      const next = floorToMinute(Date.now());
      if (next === now) return;
      now = next;
      listeners.forEach((l) => l());
    }, 5_000);
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** The current time, rounded down to the minute; updates every minute while something is listening. */
export function useNow(): number {
  return useSyncExternalStore(
    subscribe,
    () => now,
    () => now,
  );
}
