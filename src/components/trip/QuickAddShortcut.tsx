"use client";

import { useEffect } from "react";
import { useTripCtx } from "@/components/trip/TripContext";

/** ⌘K / Ctrl+K opens "Add expense" from anywhere in the trip. */
export function QuickAddShortcut() {
  const { addExpense, bundle } = useTripCtx();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && bundle.trip.status === "open") {
        e.preventDefault();
        addExpense();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addExpense, bundle.trip.status]);
  return null;
}
