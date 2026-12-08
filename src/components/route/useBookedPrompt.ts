"use client";

import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import type { ExpenseDraftSeed } from "@/components/expense/draft";
import { MODES } from "@/lib/domain/types";

/**
 * "Booked it? Log it": when someone opens a booking site from the route, we remember which leg it was in this
 * tab only (sessionStorage, no personal data). When they come back to the tab, we offer to add the booking as an
 * expense, filled in with the estimate, so they only check the amount and save.
 */
const KEY = "tripsplit.booked.v1";
const ASKED = "tripsplit.booked.asked.v1";

export const bookedSchema = z.object({
  tripId: z.string().min(1).max(64),
  legKey: z.string().min(1).max(160),
  /** "Train Jaipur → Udaipur (IRCTC)" */
  title: z.string().min(1).max(120),
  /** What it says in the prompt: "the train Jaipur → Udaipur" */
  what: z.string().min(1).max(120),
  amount: z.number().int().min(0).nullable(),
  stopId: z.string().min(1).max(64),
  participants: z.array(z.string().min(1).max(128)).max(50),
  /** For the price tracker: which site and way of travel, and how many people the price covers. */
  source: z.string().min(1).max(40).optional(),
  mode: z.enum(MODES).optional(),
  people: z.number().int().min(1).max(50).optional(),
});
export type Booked = z.infer<typeof bookedSchema>;

function read(store: Storage, key: string): unknown {
  try {
    return JSON.parse(store.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

const askedLegs = (store: Storage): string[] => {
  const v = z.array(z.string()).safeParse(read(store, ASKED));
  return v.success ? v.data : [];
};

/** Remember a booking click. Never stored for a leg we already asked about in this tab. */
export function rememberBooking(b: Booked, store: Storage = sessionStorage): void {
  if (askedLegs(store).includes(b.legKey)) return;
  store.setItem(KEY, JSON.stringify(b));
}

/** The pending booking for this trip, if any, and clears it so it is asked about once. */
export function takeBooking(tripId: string, store: Storage = sessionStorage): Booked | null {
  const parsed = bookedSchema.safeParse(read(store, KEY));
  if (!parsed.success || parsed.data.tripId !== tripId) return null;
  store.removeItem(KEY);
  store.setItem(ASKED, JSON.stringify([...askedLegs(store), parsed.data.legKey].slice(-50)));
  return parsed.data;
}

/** The expense draft for a booking: transport, the estimate, at the leg's destination, for the people on it. */
export function bookingSeed(b: Booked, now: number): ExpenseDraftSeed {
  return {
    title: b.title,
    category: "transport",
    ...(b.amount !== null && b.amount > 0 ? { amount: b.amount } : {}),
    stopId: b.stopId,
    occurredAt: now,
    participants: b.participants,
    fixed: true,
    note: "Estimate from TripSplit. Change it to the price you paid.",
  };
}

/** The booking to ask about once the person is back on the tab, and a way to dismiss it. */
export function useBookedPrompt(tripId: string): { pending: Booked | null; dismiss: () => void } {
  const [pending, setPending] = useState<Booked | null>(null);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const b = takeBooking(tripId);
      if (b) setPending(b);
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [tripId]);
  const dismiss = useCallback(() => setPending(null), []);
  return { pending, dismiss };
}
