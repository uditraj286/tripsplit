"use client";

import { createContext, useContext } from "react";
import type { TripBundle } from "@/lib/domain/types";
import type { Me } from "@/lib/data/repo";
import type { TripAnalysis } from "@/lib/engine/analysis";
import type { ExpenseDraftSeed } from "@/components/expense/draft";

export interface TripCtx {
  bundle: TripBundle;
  me: Me;
  admin: boolean;
  analysis: TripAnalysis;
  /** Open the add-expense sheet, optionally pre-filled (from plain words, a receipt, or a stop). */
  addExpense: (seed?: ExpenseDraftSeed) => void;
  editExpense: (id: string) => void;
}

export const TripContext = createContext<TripCtx | null>(null);

export function useTripCtx(): TripCtx {
  const c = useContext(TripContext);
  if (!c) throw new Error("useTripCtx must be used inside a trip");
  return c;
}
