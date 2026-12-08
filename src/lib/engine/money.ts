import type { Currency } from "@/lib/domain/types";

/**
 * Format minor units as money, e.g. 240000 INR → "₹2,400". Whole amounts drop the decimals.
 * `whole` rounds to the nearest rupee (or dollar…) for summaries people read at a glance; exact amounts to pay
 * keep their paise.
 */
export function formatMoney(
  amount: number,
  currency: Currency | string,
  opts: { sign?: boolean; whole?: boolean } = {},
): string {
  const minor = opts.whole ? Math.round(amount / 100) * 100 : amount;
  const whole = minor % 100 === 0;
  const s = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(minor) / 100);
  if (minor < 0) return `−${s}`;
  return opts.sign && minor > 0 ? `+${s}` : s;
}

/** Compact form for chart labels: ₹41.5k. */
export function formatCompact(minor: number, currency: Currency | string): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(minor / 100);
}

/**
 * Parse what a person typed ("2,400", "2400.5", "₹ 1,200.75") into minor units without floating-point drift.
 * Returns null when it isn't a valid positive amount with at most two decimals.
 */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[\s,₹$€£]/g, "");
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!m) return null;
  const units = Number(m[1]);
  const cents = Number((m[2] ?? "").padEnd(2, "0"));
  return units * 100 + cents;
}

/** Minor units → an editable string ("2400" or "2400.50"). */
export const toInput = (minor: number): string =>
  minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);
