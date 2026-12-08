import type { Expense, Interval, Member } from "@/lib/domain/types";

/** True when the member is on the trip at time `t` (start inclusive, end exclusive). */
export function isActiveAt(member: Pick<Member, "intervals">, t: number): boolean {
  return member.intervals.some((i) => t >= i.from && (i.to === null || t < i.to));
}

/** The member is currently on the trip (their last interval is open). */
export function isCurrent(member: Pick<Member, "intervals">): boolean {
  return member.intervals.at(-1)?.to === null;
}

export const joinedAt = (m: Pick<Member, "intervals">): number => m.intervals[0]?.from ?? 0;
export const leftAt = (m: Pick<Member, "intervals">): number | null => m.intervals.at(-1)?.to ?? null;

/**
 * Late-joiner / early-leaver rule: by default an expense is split only among people who were on the trip
 * when it happened. Fixed costs instead list their payers explicitly.
 */
export function defaultParticipants(members: readonly Member[], occurredAt: number): string[] {
  return members.filter((m) => isActiveAt(m, occurredAt)).map((m) => m.uid);
}

/** Close the open interval: the person is not charged for anything at or after `at`. */
export function markLeft(intervals: readonly Interval[], at: number): Interval[] {
  const last = intervals.at(-1);
  if (!last || last.to !== null) throw new Error("This person has already left.");
  if (at <= last.from) throw new Error("The leaving time must be after they joined.");
  return [...intervals.slice(0, -1), { from: last.from, to: at }];
}

/** Open a new interval for someone coming back. */
export function markRejoined(intervals: readonly Interval[], at: number): Interval[] {
  const last = intervals.at(-1);
  if (!last || last.to === null) throw new Error("This person is still on the trip.");
  if (at < last.to) throw new Error("They can only rejoin after they left.");
  return [...intervals, { from: at, to: null }];
}

export interface EligibilityIssue {
  expenseId: string;
  uid: string;
  kind: "before-join" | "after-leave" | "not-member";
}

/**
 * People charged for an expense while they were not on the trip and without an admin's explicit consent.
 * Fixed (pre-agreed) costs are exempt because their payer list is decided up front.
 */
export function eligibilityIssues(expense: Expense, members: readonly Member[]): EligibilityIssue[] {
  if (expense.fixed) return [];
  const byId = new Map(members.map((m) => [m.uid, m]));
  const issues: EligibilityIssue[] = [];
  for (const uid of expense.split.participants) {
    if (expense.adminIncluded.includes(uid)) continue;
    const m = byId.get(uid);
    if (!m) {
      issues.push({ expenseId: expense.id, uid, kind: "not-member" });
      continue;
    }
    if (isActiveAt(m, expense.occurredAt)) continue;
    issues.push({
      expenseId: expense.id,
      uid,
      kind: expense.occurredAt < joinedAt(m) ? "before-join" : "after-leave",
    });
  }
  return issues;
}
