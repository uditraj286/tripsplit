import type { Expense, Split } from "@/lib/domain/types";
import { allocate } from "@/lib/engine/allocate";

export type SplitCheck = { ok: true } | { ok: false; reason: string; gap?: number };

/** Weight of each participant for the split type (equal → 1 each). */
function weightsOf(split: Split): Array<[string, number]> {
  switch (split.type) {
    case "equal":
      return split.participants.map((p) => [p, 1]);
    case "exact":
      return split.participants.map((p) => [p, split.amounts[p] ?? 0]);
    case "shares":
    case "percent":
      return split.participants.map((p) => [p, split.weights[p] ?? 0]);
  }
}

/** Validate a split against the expense amount (in the expense's own currency). Plain-language reasons. */
export function checkSplit(split: Split, amount: number): SplitCheck {
  const unique = new Set(split.participants);
  if (unique.size !== split.participants.length) return { ok: false, reason: "Someone is listed twice." };
  if (split.participants.length === 0)
    return { ok: false, reason: "Pick at least one person to split with." };
  const w = weightsOf(split);
  const sum = w.reduce((s, [, x]) => s + x, 0);
  if (split.type === "exact" && sum !== amount) {
    const gap = amount - sum;
    return {
      ok: false,
      reason:
        gap > 0 ? "Some of the amount is not assigned yet." : "The amounts add up to more than the total.",
      gap,
    };
  }
  if (split.type === "percent" && sum !== 10_000) {
    return { ok: false, reason: "Percentages must add up to 100%.", gap: 10_000 - sum };
  }
  if (sum <= 0) return { ok: false, reason: "Give at least one person a share." };
  return { ok: true };
}

/**
 * What each participant consumed from this expense, in the trip's base currency (minor units).
 * Always sums exactly to `expense.baseAmount`. People with a zero weight are omitted.
 */
export function sharesOf(expense: Pick<Expense, "id" | "baseAmount" | "split">): Map<string, number> {
  const weights = weightsOf(expense.split).filter(([, w]) => w > 0);
  const out = allocate(expense.baseAmount, weights, expense.id);
  for (const [k, v] of out) if (v === 0) out.delete(k);
  return out;
}
