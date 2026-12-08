import type { Transfer, TripBundle } from "@/lib/domain/types";
import { formatMoney } from "@/lib/engine/money";

const nameOf = (b: TripBundle, uid: string) => b.members.find((m) => m.uid === uid)?.name ?? "Someone";

/** Plain-text settlement for WhatsApp or any chat. */
export function settlementText(b: TripBundle, transfers: readonly Transfer[], total: number): string {
  const cur = b.trip.currency;
  const lines = transfers.map(
    (t) => `• ${nameOf(b, t.from)} pays ${nameOf(b, t.to)} ${formatMoney(t.amount, cur)}`,
  );
  return [
    `${b.trip.name}: settle-up`,
    `Total spent: ${formatMoney(total, cur)}`,
    "",
    ...(lines.length ? lines : ["Everyone is square."]),
    "",
    "Worked out by TripSplit (fewest payments possible).",
  ].join("\n");
}

/**
 * UPI deep link (NPCI "upi://pay" spec): opens any UPI app with payee, amount and note filled in.
 * Only for INR trips and payees who added a UPI id. The person still confirms the payment in their app.
 */
export function upiLink(payeeVpa: string, payeeName: string, amountMinor: number, note: string): string {
  const q = new URLSearchParams({
    pa: payeeVpa,
    pn: payeeName,
    am: (amountMinor / 100).toFixed(2),
    cu: "INR",
    tn: note.slice(0, 50),
  });
  return `upi://pay?${q.toString()}`;
}

export const isUpiId = (v: string) => /^[\w.-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/.test(v);

/** CSV of every expense (opens in Excel / Sheets). Fields with commas or quotes are escaped. */
export function expensesCsv(b: TripBundle): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = [
    "Date",
    "Title",
    "Category",
    "Amount",
    "Currency",
    `Amount (${b.trip.currency})`,
    "Paid by",
    "Split between",
    "Split type",
    "Fixed cost",
  ];
  const rows = [...b.expenses]
    .sort((x, y) => x.occurredAt - y.occurredAt)
    .map((e) => [
      new Date(e.occurredAt).toISOString(),
      e.title,
      e.category,
      (e.amount / 100).toFixed(2),
      e.currency,
      (e.baseAmount / 100).toFixed(2),
      nameOf(b, e.paidBy),
      e.split.participants.map((p) => nameOf(b, p)).join("; "),
      e.split.type,
      e.fixed ? "yes" : "no",
    ]);
  return [head, ...rows].map((r) => r.map(esc).join(",")).join("\n");
}
