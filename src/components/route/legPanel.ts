"use client";

import { useSyncExternalStore } from "react";

/** Which legs have their "Compare all ways" panel open. One shared store, so the chat can open a leg's tracker. */
let open: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const set = (legKey: string, on: boolean) => {
  const next = new Set(open);
  if (on) next.add(legKey);
  else next.delete(legKey);
  open = next;
  for (const l of listeners) l();
};

export const toggleLeg = (legKey: string) => set(legKey, !open.has(legKey));
export const openLeg = (legKey: string) => set(legKey, true);

export function useLegOpen(legKey: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => open.has(legKey),
    () => false,
  );
}

/** For tests. */
export const resetLegPanel = () => {
  open = new Set();
  for (const l of listeners) l();
};
