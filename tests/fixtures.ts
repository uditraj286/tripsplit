import type { Expense, Member } from "@/lib/domain/types";
import { seedDemo } from "@/lib/data/demoSeed";

export const NOW = Date.parse("2026-12-08T12:00:00+05:30");

let n = 0;
export const testId = () => `id${++n}`;

export const scenario = (extras = false) =>
  seedDemo({ now: NOW, ownerUid: "aman", newId: () => "trip1", joinCode: "ABC234", extras });

export function member(
  uid: string,
  from = 0,
  to: number | null = null,
  role: Member["role"] = "member",
): Member {
  return { uid, name: uid, role, intervals: [{ from, to }], color: 0 };
}

export function expense(p: Partial<Expense> & Pick<Expense, "amount" | "paidBy" | "split">): Expense {
  return {
    id: p.id ?? testId(),
    title: "Test",
    currency: "INR",
    fxRate: 1,
    baseAmount: p.amount,
    category: "other",
    occurredAt: 1000,
    fixed: false,
    adminIncluded: [],
    stopId: null,
    note: "",
    createdBy: p.paidBy,
    createdAt: 0,
    rev: 0,
    ...p,
  };
}
