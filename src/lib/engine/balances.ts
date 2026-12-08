import type { Expense, Member, Payment } from "@/lib/domain/types";
import { sharesOf } from "@/lib/engine/split";

export interface PersonTotals {
  uid: string;
  /** Money this person paid for group expenses. */
  paid: number;
  /** Their share of everything they took part in. */
  consumed: number;
  /** Settle-up payments they sent / received. */
  sent: number;
  received: number;
  /** paid − consumed + sent − received. Positive: the group owes them. Negative: they owe. Sums to 0. */
  net: number;
}

/**
 * Running balances. The payer's own share is part of `consumed`, so it nets out and is never owed to themselves.
 * Only expenses (and payments) at or before `asOf` are counted, which powers the "balances on any day" slider.
 */
export function computeBalances(
  members: readonly Pick<Member, "uid">[],
  expenses: readonly Expense[],
  payments: readonly Payment[] = [],
  asOf = Number.POSITIVE_INFINITY,
): Map<string, PersonTotals> {
  const rows = new Map<string, PersonTotals>();
  const row = (uid: string): PersonTotals => {
    let r = rows.get(uid);
    if (!r) {
      r = { uid, paid: 0, consumed: 0, sent: 0, received: 0, net: 0 };
      rows.set(uid, r);
    }
    return r;
  };
  for (const m of members) row(m.uid);
  for (const e of expenses) {
    if (e.occurredAt > asOf) continue;
    row(e.paidBy).paid += e.baseAmount;
    for (const [uid, share] of sharesOf(e)) row(uid).consumed += share;
  }
  for (const p of payments) {
    if (p.at > asOf) continue;
    row(p.from).sent += p.amount;
    row(p.to).received += p.amount;
  }
  for (const r of rows.values()) r.net = r.paid - r.consumed + r.sent - r.received;
  return rows;
}

export const netMap = (rows: Map<string, PersonTotals>): Map<string, number> =>
  new Map([...rows.values()].map((r) => [r.uid, r.net]));

export interface BalanceLine {
  kind: "expense" | "payment";
  id: string;
  title: string;
  at: number;
  /** Effect on this person's net balance. */
  delta: number;
  paid: number;
  share: number;
}

/** "Why do I owe this?": every line that moves one person's balance, oldest first. */
export function explainBalance(
  uid: string,
  expenses: readonly Expense[],
  payments: readonly Payment[] = [],
): BalanceLine[] {
  const lines: BalanceLine[] = [];
  for (const e of expenses) {
    const share = sharesOf(e).get(uid) ?? 0;
    const paid = e.paidBy === uid ? e.baseAmount : 0;
    if (paid === 0 && share === 0) continue;
    lines.push({
      kind: "expense",
      id: e.id,
      title: e.title,
      at: e.occurredAt,
      delta: paid - share,
      paid,
      share,
    });
  }
  for (const p of payments) {
    if (p.from === uid)
      lines.push({
        kind: "payment",
        id: p.id,
        title: "Settle-up sent",
        at: p.at,
        delta: p.amount,
        paid: 0,
        share: 0,
      });
    if (p.to === uid)
      lines.push({
        kind: "payment",
        id: p.id,
        title: "Settle-up received",
        at: p.at,
        delta: -p.amount,
        paid: 0,
        share: 0,
      });
  }
  return lines.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}
