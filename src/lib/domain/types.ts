import { z } from "zod";

/**
 * Domain schemas. Every value that crosses a boundary (Firestore, localStorage, API body) is parsed with these.
 * Money is ALWAYS an integer count of minor units (paise, cents): no floating-point money anywhere.
 */

export const CATEGORIES = ["stay", "food", "transport", "activities", "shopping", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const MODES = ["car", "bus", "train", "flight", "bike", "walk", "ferry", "metro"] as const;
export type TravelMode = (typeof MODES)[number];

/** Currencies with two decimal places (so one minor unit = 1/100). */
export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "THB", "NPR", "LKR", "AUD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const MAX_MINOR = 1_000_000_000; // ₹1 crore in paise: far above any one trip expense
const minor = z.number().int().min(0).max(MAX_MINOR);
const id = z.string().min(1).max(64);
const epochMs = z.number().int().min(0);
const text = (max: number) => z.string().trim().max(max);

export const intervalSchema = z.object({ from: epochMs, to: epochMs.nullable() });
export type Interval = z.infer<typeof intervalSchema>;

export const memberSchema = z.object({
  uid: id,
  name: text(40).min(1),
  role: z.enum(["admin", "member"]),
  /** Periods the person is on the trip. A join opens an interval; leaving closes it; rejoining opens another. */
  intervals: z.array(intervalSchema).min(1).max(20),
  color: z.number().int().min(0).max(11),
  upi: text(60).optional(),
});
export type Member = z.infer<typeof memberSchema>;

export const tripSchema = z.object({
  id,
  name: text(60).min(1),
  origin: text(60).min(1),
  destination: text(60).min(1),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  currency: z.enum(CURRENCIES),
  timeZone: text(60).default("Asia/Kolkata"),
  status: z.enum(["open", "closed"]),
  joinCode: z.string().regex(/^[A-Z2-9]{6}$/),
  createdBy: id,
  createdAt: epochMs,
  closedAt: epochMs.nullable(),
  budgets: z.partialRecord(z.enum(CATEGORIES), minor).default({}),
  /** Secret for the read-only family page (`/family/<token>`). Null or missing = family link off. */
  familyToken: z
    .string()
    .regex(/^[A-Za-z0-9_-]{20,40}$/)
    .nullable()
    .optional(),
  rev: z.number().int().min(0),
});
export type Trip = z.infer<typeof tripSchema>;

export const stopSchema = z.object({
  id,
  name: text(80).min(1),
  lat: z.number().min(-90).max(90).nullable(),
  lon: z.number().min(-180).max(180).nullable(),
  /** Fractional index: inserting between two stops writes only the new stop. */
  orderKey: z.string().min(1).max(64),
  /** How the group travels INTO this stop from the previous one (ignored for the first stop). */
  modeIn: z.enum(MODES),
  arriveAt: epochMs.nullable(),
  departAt: epochMs.nullable(),
  notes: text(500).default(""),
  rev: z.number().int().min(0),
});
export type Stop = z.infer<typeof stopSchema>;

export const splitSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("equal"), participants: z.array(id).min(1).max(50) }),
  /** Exact amounts per person in the expense's own currency; they must add up to the expense amount. */
  z.object({
    type: z.literal("exact"),
    participants: z.array(id).min(1).max(50),
    amounts: z.record(id, minor),
  }),
  /** Relative shares (e.g. 2 nights vs 1 night). */
  z.object({
    type: z.literal("shares"),
    participants: z.array(id).min(1).max(50),
    weights: z.record(id, z.number().int().min(0).max(1000)),
  }),
  /** Percentages in basis points (100% = 10000). */
  z.object({
    type: z.literal("percent"),
    participants: z.array(id).min(1).max(50),
    weights: z.record(id, z.number().int().min(0).max(10_000)),
  }),
]);
export type Split = z.infer<typeof splitSchema>;
export type SplitType = Split["type"];

export const expenseSchema = z.object({
  id,
  title: text(80).min(1),
  /** In the expense's own currency, minor units. */
  amount: minor.min(1),
  currency: z.enum(CURRENCIES),
  /** Base-currency units per one unit of `currency`, locked when the expense was entered. */
  fxRate: z.number().positive().max(100_000),
  /** amount converted to the trip currency (minor units), rounded once. All splitting uses this. */
  baseAmount: minor.min(1),
  category: z.enum(CATEGORIES),
  occurredAt: epochMs,
  paidBy: id,
  split: splitSchema,
  /** Known-in-advance cost (hotel, cab, tickets): the people listed must pay regardless of join dates. */
  fixed: z.boolean(),
  /** People the admin explicitly charged even though they were not on the trip at that time. */
  adminIncluded: z.array(id).max(50),
  stopId: id.nullable(),
  note: text(300).default(""),
  createdBy: id,
  createdAt: epochMs,
  rev: z.number().int().min(0),
});
export type Expense = z.infer<typeof expenseSchema>;

export const paymentSchema = z.object({
  id,
  from: id,
  to: id,
  amount: minor.min(1),
  at: epochMs,
  method: z.enum(["upi", "cash", "other"]),
  createdBy: id,
});
export type Payment = z.infer<typeof paymentSchema>;

export const activitySchema = z.object({
  id,
  actor: id,
  text: text(200),
  at: epochMs,
});
export type Activity = z.infer<typeof activitySchema>;

/** One full trip as the UI sees it. */
export interface TripBundle {
  trip: Trip;
  members: Member[];
  stops: Stop[];
  expenses: Expense[];
  payments: Payment[];
  activity: Activity[];
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/**
 * A fare someone saw (or the live scan found) for one leg, per person in minor units (ADR-0018).
 * `legKey` is "<fromStopId>><toStopId>". Shared with the whole group; never edited, only added.
 */
export const priceSchema = z.object({
  id,
  legKey: z.string().min(3).max(130),
  source: text(40).min(1),
  mode: z.enum(MODES),
  perPerson: z.number().int().min(1).max(100_000_000),
  at: epochMs,
  by: z.enum(["scan", "seen"]),
  url: z.string().url().max(300).optional(),
});
export type PriceObs = z.infer<typeof priceSchema>;

/** "Tell us when it drops under this", one per leg, settable by any member. */
export const priceTargetSchema = z.object({
  id,
  legKey: z.string().min(3).max(130),
  kind: z.literal("target"),
  perPerson: z.number().int().min(1).max(100_000_000),
  at: epochMs,
});
export type PriceTarget = z.infer<typeof priceTargetSchema>;
