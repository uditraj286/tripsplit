import type { Expense, Member, Transfer, TripBundle } from "@/lib/domain/types";
import type { TripAnalysis } from "@/lib/engine/analysis";
import { sharesOf } from "@/lib/engine/split";
import { isActiveAt } from "@/lib/engine/eligibility";

/**
 * Why shares differ, and how to even them out (ADR-0019). "Paid" is the money someone put down; "share" is what
 * they used. Shares differ from an even split only for four reasons, each tied to real expenses:
 * - left out: an even split that skipped someone who was on the trip then (often a mistake);
 * - not there: they joined later or had left when the expense happened;
 * - uneven: the expense was split by exact amounts, shares or percentages;
 * - fewer people: the expense was shared by fewer people, so each share is bigger.
 * Everything here is plain arithmetic on the trip data; the chat only puts it into words.
 */
export type Reason = "left-out" | "not-there" | "uneven" | "fewer-people";

export interface Driver {
  expenseId: string;
  title: string;
  /** Their share minus an even split of this expense among everyone: positive means they carry more. */
  effect: number;
  reason: Reason;
}

export interface PersonShare {
  uid: string;
  paid: number;
  share: number;
  /** Basis points (100% = 10000) of all spending. */
  paidBp: number;
  shareBp: number;
  /** Share minus an even split of the whole trip. */
  gap: number;
  drivers: Driver[];
}

const bp = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 10_000) : 0);

function reasonFor(e: Expense, m: Member, inSplit: boolean, memberCount: number): Reason {
  if (!inSplit) return isActiveAt(m, e.occurredAt) ? "left-out" : "not-there";
  if (e.split.type !== "equal") return "uneven";
  return e.split.participants.length < memberCount ? "fewer-people" : "uneven";
}

/** Per person: paid, share, their percentages, the gap to an even split and the expenses that cause it. */
export function explainShares(
  b: TripBundle,
  analysis: TripAnalysis,
): { equal: number; people: PersonShare[] } {
  const n = Math.max(1, b.members.length);
  const total = analysis.total;
  const people = analysis.people.map((p): PersonShare => {
    const member = b.members.find((m) => m.uid === p.uid);
    const drivers: Driver[] = [];
    for (const e of b.expenses) {
      if (!member) break;
      const mine = sharesOf(e).get(p.uid) ?? 0;
      const effect = mine - Math.round(e.baseAmount / n);
      if (Math.abs(effect) < 100) continue;
      drivers.push({
        expenseId: e.id,
        title: e.title,
        effect,
        reason: reasonFor(e, member, e.split.participants.includes(p.uid), n),
      });
    }
    drivers.sort((a, c) => Math.abs(c.effect) - Math.abs(a.effect));
    return {
      uid: p.uid,
      paid: p.paid,
      share: p.consumed,
      paidBp: bp(p.paid, total),
      shareBp: bp(p.consumed, total),
      gap: p.consumed - Math.round(total / n),
      drivers: drivers.slice(0, 4),
    };
  });
  return { equal: Math.round(total / n), people };
}

export type Fix =
  /** Add people to an even split they were left out of while on the trip. */
  | { kind: "include"; expenseId: string; title: string; uids: string[] }
  /** One settle-up payment from the plan with the fewest payments. */
  | { kind: "settle"; transfer: Transfer }
  /** Instead of a transfer: let whoever owes most pay for the next shared costs. */
  | { kind: "pay-next"; uid: string; amount: number };

/** Even equal splits that skip someone who was on the trip at the time: the most common data-entry slip. */
export function leftOut(b: TripBundle): Array<Extract<Fix, { kind: "include" }>> {
  const fixes: Array<Extract<Fix, { kind: "include" }>> = [];
  for (const e of b.expenses) {
    if (e.split.type !== "equal" || e.fixed) continue;
    const missing = b.members
      .filter((m) => !e.split.participants.includes(m.uid) && isActiveAt(m, e.occurredAt))
      .map((m) => m.uid);
    if (missing.length) fixes.push({ kind: "include", expenseId: e.id, title: e.title, uids: missing });
  }
  return fixes;
}

/** What to do about it, most useful first: fix left-out splits, then settle (or pay the next costs instead). */
export function suggestFixes(b: TripBundle, analysis: TripAnalysis): Fix[] {
  const fixes: Fix[] = leftOut(b).slice(0, 3);
  for (const transfer of analysis.settlement.slice(0, 3)) fixes.push({ kind: "settle", transfer });
  const debtor = [...analysis.people].sort((a, c) => a.net - c.net)[0];
  if (debtor && debtor.net < 0) fixes.push({ kind: "pay-next", uid: debtor.uid, amount: -debtor.net });
  return fixes;
}

/** The expense with these people added to its even split (same amount, everyone pays the same again). */
export function withPeople(e: Expense, uids: readonly string[]): Expense {
  if (e.split.type !== "equal") return e;
  const participants = [...new Set([...e.split.participants, ...uids])];
  return { ...e, split: { type: "equal", participants } };
}
