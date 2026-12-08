"use client";

import { useMemo, useState } from "react";
import type { Category, Currency, Expense, Split, SplitType, TripBundle } from "@/lib/domain/types";
import type { ExpenseDraft } from "@/lib/data/actions";
import type { ExpenseDraftSeed } from "@/components/expense/draft";
import { defaultParticipants, isActiveAt } from "@/lib/engine/eligibility";
import { checkSplit, sharesOf, type SplitCheck } from "@/lib/engine/split";
import { parseAmount, toInput } from "@/lib/engine/money";
import { toBase } from "@/lib/engine/fx";

export interface FormState {
  amountText: string;
  currency: Currency;
  rateText: string;
  title: string;
  category: Category;
  occurredAt: number;
  paidBy: string;
  participants: string[];
  /** Once the person picks people by hand, changing the date no longer resets the list. */
  participantsTouched: boolean;
  splitType: SplitType;
  /** Per-person inputs for exact / shares / percent, as typed. */
  perPerson: Record<string, string>;
  fixed: boolean;
  stopId: string | null;
  note: string;
}

/** The per-person text boxes for an existing split (amounts, share counts or percentages). */
function perPersonInputs(s: Expense["split"]): Record<string, string> {
  const out: Record<string, string> = {};
  if (s.type === "equal") return out;
  for (const p of s.participants) {
    if (s.type === "exact") out[p] = toInput(s.amounts[p] ?? 0);
    else if (s.type === "shares") out[p] = String(s.weights[p] ?? 0);
    else out[p] = String((s.weights[p] ?? 0) / 100);
  }
  return out;
}

/** Editing: the form starts from the saved expense exactly as stored. */
function fromExisting(existing: Expense): FormState {
  const s = existing.split;
  return {
    amountText: toInput(existing.amount),
    currency: existing.currency,
    rateText: String(existing.fxRate),
    title: existing.title,
    category: existing.category,
    occurredAt: existing.occurredAt,
    paidBy: existing.paidBy,
    participants: s.participants,
    participantsTouched: true,
    splitType: s.type,
    perPerson: perPersonInputs(s),
    fixed: existing.fixed,
    stopId: existing.stopId,
    note: existing.note,
  };
}

/** Adding: start from a draft (typed text, a receipt, a booking) or from sensible defaults. */
function fromSeed(b: TripBundle, meUid: string, seed: ExpenseDraftSeed = {}): FormState {
  const occurredAt = seed.occurredAt ?? Date.now();
  const payerKnown = seed.paidBy !== undefined && b.members.some((m) => m.uid === seed.paidBy);
  const seeded = Boolean(seed.participants?.length);
  return {
    amountText: seed.amount ? toInput(seed.amount) : "",
    currency: seed.currency ?? b.trip.currency,
    rateText: "1",
    title: seed.title ?? "",
    category: seed.category ?? "food",
    occurredAt,
    paidBy: payerKnown && seed.paidBy ? seed.paidBy : meUid,
    participants:
      seeded && seed.participants ? seed.participants : defaultParticipants(b.members, occurredAt),
    participantsTouched: seeded,
    splitType: "equal",
    perPerson: {},
    fixed: seed.fixed ?? false,
    stopId: seed.stopId ?? null,
    note: seed.note ?? "",
  };
}

function initialState(
  b: TripBundle,
  meUid: string,
  seed: ExpenseDraftSeed | undefined,
  existing: Expense | undefined,
): FormState {
  return existing ? fromExisting(existing) : fromSeed(b, meUid, seed);
}

/** Turn the per-person text inputs into a typed split. */
function buildSplit(f: FormState): Split {
  const parts = f.participants;
  const num = (uid: string) => Number(f.perPerson[uid] ?? 0) || 0;
  switch (f.splitType) {
    case "equal":
      return { type: "equal", participants: parts };
    case "exact":
      return {
        type: "exact",
        participants: parts,
        amounts: Object.fromEntries(parts.map((p) => [p, parseAmount(f.perPerson[p] ?? "0") ?? 0])),
      };
    case "shares":
      return {
        type: "shares",
        participants: parts,
        weights: Object.fromEntries(parts.map((p) => [p, Math.max(0, Math.round(num(p)))])),
      };
    case "percent":
      return {
        type: "percent",
        participants: parts,
        weights: Object.fromEntries(parts.map((p) => [p, Math.round(num(p) * 100)])),
      };
  }
}

export function useExpenseForm(b: TripBundle, meUid: string, seed?: ExpenseDraftSeed, existing?: Expense) {
  const [f, setF] = useState<FormState>(() => initialState(b, meUid, seed, existing));
  const set = (patch: Partial<FormState>) => setF((cur) => ({ ...cur, ...patch }));

  const amount = parseAmount(f.amountText);
  const rate = f.currency === b.trip.currency ? 1 : Number(f.rateText);
  const split = useMemo(() => buildSplit(f), [f]);

  const derived = useMemo(() => {
    const check: SplitCheck = amount ? checkSplit(split, amount) : { ok: false, reason: "Enter an amount." };
    let baseAmount: number | null = null;
    if (amount && rate > 0 && Number.isFinite(rate)) baseAmount = toBase(amount, rate);
    const preview =
      check.ok && baseAmount
        ? sharesOf({ id: existing?.id ?? "preview", baseAmount, split })
        : new Map<string, number>();
    const inactive = new Set(b.members.filter((m) => !isActiveAt(m, f.occurredAt)).map((m) => m.uid));
    return { check, baseAmount, preview, inactive };
  }, [f, split, amount, rate, b.members, existing?.id]);

  const setOccurredAt = (ms: number) =>
    setF((cur) => ({
      ...cur,
      occurredAt: ms,
      participants:
        cur.participantsTouched || cur.fixed ? cur.participants : defaultParticipants(b.members, ms),
    }));

  const toggle = (uid: string) =>
    setF((cur) => ({
      ...cur,
      participantsTouched: true,
      participants: cur.participants.includes(uid)
        ? cur.participants.filter((p) => p !== uid)
        : [...cur.participants, uid],
    }));

  const draft = (): ExpenseDraft | string => {
    if (!f.title.trim()) return "Add a short title, like “Dinner”.";
    if (!amount) return "Enter an amount, like 2400.";
    if (!Number.isFinite(rate) || rate <= 0) return "Enter the exchange rate.";
    if (!derived.check.ok) return derived.check.reason;
    return {
      title: f.title,
      amount,
      currency: f.currency,
      fxRate: rate,
      category: f.category,
      occurredAt: f.occurredAt,
      paidBy: f.paidBy,
      split,
      fixed: f.fixed,
      stopId: f.stopId,
      note: f.note,
    };
  };

  return { f, set, setOccurredAt, toggle, amount, rate, ...derived, draft };
}
