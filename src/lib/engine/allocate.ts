/**
 * Largest-remainder allocation of an integer total by integer weights.
 *
 * Guarantees (property-tested):
 *  - every share is a non-negative integer;
 *  - the shares add up to `total` EXACTLY (no lost or invented paise);
 *  - each share is within 1 minor unit of its exact proportional value;
 *  - the result is deterministic for the same inputs and seed.
 *
 * The leftover minor units go to the largest fractional remainders. Ties are broken by a rotation seeded from
 * the expense id, so the odd paisa does not always land on the same person across many expenses.
 */
export function allocate(
  total: number,
  weights: ReadonlyArray<readonly [string, number]>,
  seed = "",
): Map<string, number> {
  if (!Number.isSafeInteger(total) || total < 0) throw new RangeError("total must be a non-negative integer");
  if (weights.length === 0) throw new RangeError("at least one participant is needed");
  const sumW = weights.reduce((s, [, w]) => s + w, 0);
  if (weights.some(([, w]) => !Number.isSafeInteger(w) || w < 0) || sumW <= 0) {
    throw new RangeError("weights must be non-negative integers with a positive sum");
  }
  if (new Set(weights.map(([k]) => k)).size !== weights.length) throw new RangeError("duplicate participant");

  const ids = weights.map(([k]) => k).sort();
  const rotation = hash(seed) % ids.length;
  const rank = new Map(ids.map((k, i) => [k, (i - rotation + ids.length) % ids.length]));

  // BigInt keeps total * weight exact even for large totals.
  const T = BigInt(total);
  const W = BigInt(sumW);
  const rows = weights.map(([k, w]) => {
    const num = T * BigInt(w);
    return { k, base: Number(num / W), rem: num % W };
  });
  let leftover = total - rows.reduce((s, r) => s + r.base, 0);
  const order = [...rows].sort((a, b) => {
    if (a.rem !== b.rem) return a.rem > b.rem ? -1 : 1;
    return (rank.get(a.k) ?? 0) - (rank.get(b.k) ?? 0);
  });
  const out = new Map(rows.map((r) => [r.k, r.base]));
  for (const r of order) {
    if (leftover === 0) break;
    out.set(r.k, (out.get(r.k) ?? 0) + 1);
    leftover -= 1;
  }
  return out;
}

/** Small stable string hash (FNV-1a, 32-bit). Not for security: only for a fair, repeatable tie-break. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
