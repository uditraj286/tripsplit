/**
 * Convert an amount in another currency to the trip's base currency.
 * `rate` = base units per one foreign unit (both currencies have two decimals, so minor units scale the same).
 * Rounded once, half away from zero; the split engine then shares this exact integer.
 */
export function toBase(amount: number, rate: number): number {
  if (!Number.isSafeInteger(amount) || amount < 0)
    throw new RangeError("amount must be a non-negative integer");
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError("rate must be positive");
  // Work in millionths of a rate unit so typical rates like 83.123456 multiply exactly.
  const micro = Math.round(rate * 1_000_000);
  const scaled = BigInt(amount) * BigInt(micro);
  const q = scaled / 1_000_000n;
  const r = scaled % 1_000_000n;
  return Number(q + (r * 2n >= 1_000_000n ? 1n : 0n));
}
