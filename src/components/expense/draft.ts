import type { Category, Currency } from "@/lib/domain/types";

/** Partial pre-fill for the expense form (from plain words, a receipt photo, or a stop's page). */
export interface ExpenseDraftSeed {
  title?: string;
  amount?: number;
  currency?: Currency;
  category?: Category;
  occurredAt?: number;
  paidBy?: string;
  participants?: string[];
  stopId?: string | null;
  fixed?: boolean;
  note?: string;
}
