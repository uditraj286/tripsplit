import type { Transfer } from "@/lib/domain/types";

/** Exact search is O(2^n · n); beyond this many non-zero balances we fall back to the greedy pass. */
export const EXACT_LIMIT = 16;

/**
 * Settlement with the minimum possible number of payments ("debt simplification").
 *
 * Theory: with k people who have a non-zero balance, any settlement needs at least k − g payments, where g is the
 * largest number of disjoint groups whose balances each sum to zero (each group can settle on its own in
 * size − 1 payments, and no group can do better). We find g exactly with a subset DP, split people into those
 * groups, and settle each group greedily (largest debtor pays largest creditor), which uses size − 1 payments.
 *
 * Circular debts (A→B→C→A) cancel inside the balances and produce no payments at all.
 * Deterministic: ties are broken by person id.
 */
export function settle(net: ReadonlyMap<string, number>): Transfer[] {
  let total = 0;
  for (const v of net.values()) {
    if (!Number.isSafeInteger(v)) throw new RangeError("balances must be integers");
    total += v;
  }
  if (total !== 0) throw new RangeError(`balances must sum to zero (off by ${total})`);

  const people = [...net.entries()].filter(([, v]) => v !== 0).sort(([a], [b]) => a.localeCompare(b));
  if (people.length === 0) return [];
  const groups =
    people.length <= EXACT_LIMIT ? zeroSumGroups(people.map(([, v]) => v)) : [people.map((_, i) => i)];
  return groups.flatMap((g) => greedy(g.map((i) => people[i] as [string, number])));
}

/** The person whose removal from `mask` leaves the most zero-sum closures (lowest index wins ties). */
function bestRemoval(mask: number, n: number, dp: readonly number[]): [number, number] {
  let best = -1;
  let pick = -1;
  for (let i = 0; i < n; i++) {
    if (!(mask & (1 << i))) continue;
    const v = dp[mask ^ (1 << i)] ?? 0;
    if (v > best) {
      best = v;
      pick = i;
    }
  }
  return [best, pick];
}

/**
 * Partition indexes into the maximum number of zero-sum groups.
 * dp[mask] = most zero-sum "closures" along any ordering of the people in mask.
 */
export function zeroSumGroups(values: readonly number[]): number[][] {
  const n = values.length;
  const full = (1 << n) - 1;
  const sum = new Array<number>(1 << n).fill(0);
  const dp = new Array<number>(1 << n).fill(0);
  const pick = new Array<number>(1 << n).fill(-1);
  for (let mask = 1; mask <= full; mask++) {
    const low = Math.clz32(mask & -mask) ^ 31; // index of the lowest set bit
    sum[mask] = (sum[mask & (mask - 1)] ?? 0) + (values[low] ?? 0);
    const [best, i] = bestRemoval(mask, n, dp);
    pick[mask] = i;
    dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
  }
  // Walk back from the full set; every zero-sum mask on the path closes a group.
  const groups: number[][] = [];
  let current: number[] = [];
  let mask = full;
  while (mask) {
    if (sum[mask] === 0 && current.length) {
      groups.push(current);
      current = [];
    }
    const i = pick[mask] ?? 0;
    current.push(i);
    mask ^= 1 << i;
  }
  if (current.length) groups.push(current);
  return groups.map((g) => g.sort((a, b) => a - b));
}

/** Largest debtor pays largest creditor until everyone is square. At most (size − 1) payments. */
export function greedy(entries: ReadonlyArray<readonly [string, number]>): Transfer[] {
  const debtors = entries.filter(([, v]) => v < 0).map(([k, v]) => ({ k, v: -v }));
  const creditors = entries.filter(([, v]) => v > 0).map(([k, v]) => ({ k, v }));
  const order = (a: { k: string; v: number }, b: { k: string; v: number }) =>
    b.v - a.v || a.k.localeCompare(b.k);
  const out: Transfer[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort(order);
    creditors.sort(order);
    const d = debtors[0] as { k: string; v: number };
    const c = creditors[0] as { k: string; v: number };
    const amount = Math.min(d.v, c.v);
    out.push({ from: d.k, to: c.k, amount });
    d.v -= amount;
    c.v -= amount;
    if (d.v === 0) debtors.shift();
    if (c.v === 0) creditors.shift();
  }
  return out;
}
