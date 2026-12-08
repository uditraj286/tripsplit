import type { Expense, Member, Stop, TripBundle } from "@/lib/domain/types";
import { dateRange } from "@/lib/engine/time";
import { generateNKeysBetween } from "fractional-indexing";

const DAY = 86_400_000;

/** Instant of a local time on a trip day, in India Standard Time. */
export function atIst(date: string, hhmm: string): number {
  return Date.parse(`${date}T${hhmm}:00+05:30`);
}

export interface SeedOptions {
  /** "Now": the demo trip is placed so that today is Day 6 and it can be closed straight away. */
  now: number;
  ownerUid: string;
  ownerName?: string;
  newId: () => string;
  joinCode: string;
  /** Add the extra, richer expenses on top of the problem statement's exact scenario. */
  extras?: boolean;
}

/**
 * The problem statement's sample scenario, exactly: Aman's "Rajasthan Trip" (Day 1–6), Delhi → Jaipur → Pushkar →
 * Udaipur, Ajmer added between Jaipur and Pushkar on Day 3, Neha joining on Day 4, the ₹9,000 Jaipur hotel as a
 * fixed cost for three, Riya's ₹2,400 dinner on Day 2 and Karan's ₹1,200 scooter rental on Day 4 for four.
 * The visitor plays Aman (the admin); the others are guest members.
 */
export function seedDemo(opts: SeedOptions): TripBundle {
  const today = new Date(opts.now + 5.5 * 3600_000).toISOString().slice(0, 10);
  const start = new Date(Date.parse(`${today}T00:00:00Z`) - 5 * DAY).toISOString().slice(0, 10);
  const days = dateRange(start, today);
  const d = (n: number) => days[n - 1] as string;

  const aman = opts.ownerUid;
  const riya = "guest_riya";
  const karan = "guest_karan";
  const neha = "guest_neha";
  const t0 = atIst(d(1), "07:00");
  const members: Member[] = [
    {
      uid: aman,
      name: opts.ownerName ?? "Aman",
      role: "admin",
      intervals: [{ from: t0, to: null }],
      color: 0,
      upi: "aman@okaxis",
    },
    {
      uid: riya,
      name: "Riya",
      role: "member",
      intervals: [{ from: t0, to: null }],
      color: 1,
      upi: "riya@oksbi",
    },
    {
      uid: karan,
      name: "Karan",
      role: "member",
      intervals: [{ from: t0, to: null }],
      color: 2,
      upi: "karan@okicici",
    },
    {
      uid: neha,
      name: "Neha",
      role: "member",
      intervals: [{ from: atIst(d(4), "10:00"), to: null }],
      color: 3,
    },
  ];

  // Ajmer gets a key between Jaipur and Pushkar, exactly as an insert on Day 3 would.
  const [kDelhi, kJaipur, kPushkar, kUdaipur] = generateNKeysBetween(null, null, 4) as [
    string,
    string,
    string,
    string,
  ];
  const kAjmer = generateNKeysBetween(kJaipur, kPushkar, 1)[0] as string;
  const stop = (
    id: string,
    name: string,
    lat: number,
    lon: number,
    orderKey: string,
    modeIn: Stop["modeIn"],
    arrive: number | null,
    depart: number | null,
    notes = "",
  ): Stop => ({
    id,
    name,
    lat,
    lon,
    orderKey,
    modeIn,
    arriveAt: arrive,
    departAt: depart,
    notes,
    rev: 0,
  });
  const stops: Stop[] = [
    stop(
      "stop_delhi",
      "Delhi",
      28.6139,
      77.209,
      kDelhi,
      "train",
      null,
      atIst(d(1), "06:00"),
      "Shatabdi from New Delhi station",
    ),
    stop(
      "stop_jaipur",
      "Jaipur",
      26.9124,
      75.7873,
      kJaipur,
      "train",
      atIst(d(1), "10:30"),
      atIst(d(3), "09:00"),
      "Hotel near Hawa Mahal",
    ),
    stop(
      "stop_ajmer",
      "Ajmer",
      26.4499,
      74.6399,
      kAjmer,
      "car",
      atIst(d(3), "11:30"),
      atIst(d(3), "16:00"),
      "Added on Day 3",
    ),
    stop(
      "stop_pushkar",
      "Pushkar",
      26.4897,
      74.5511,
      kPushkar,
      "car",
      atIst(d(3), "17:00"),
      atIst(d(5), "08:00"),
    ),
    stop(
      "stop_udaipur",
      "Udaipur",
      24.5854,
      73.7125,
      kUdaipur,
      "bus",
      atIst(d(5), "14:00"),
      null,
      "Lake Pichola sunset",
    ),
  ];

  const exp = (
    e: Omit<Expense, "currency" | "fxRate" | "baseAmount" | "adminIncluded" | "note" | "createdAt" | "rev"> &
      Partial<Expense>,
  ): Expense => ({
    currency: "INR",
    fxRate: 1,
    baseAmount: e.amount,
    adminIncluded: [],
    note: "",
    createdAt: e.occurredAt,
    rev: 0,
    ...e,
  });
  const expenses: Expense[] = [
    exp({
      id: "exp_hotel",
      title: "Jaipur hotel booking",
      amount: 900_000,
      category: "stay",
      occurredAt: atIst(d(1), "12:00"),
      paidBy: aman,
      split: { type: "equal", participants: [aman, riya, karan] },
      fixed: true,
      stopId: "stop_jaipur",
      createdBy: aman,
    }),
    exp({
      id: "exp_dinner",
      title: "Dinner in Jaipur",
      amount: 240_000,
      category: "food",
      occurredAt: atIst(d(2), "21:00"),
      paidBy: riya,
      split: { type: "equal", participants: [aman, riya, karan] },
      fixed: false,
      stopId: "stop_jaipur",
      createdBy: aman,
    }),
    exp({
      id: "exp_scooter",
      title: "Scooter rental",
      amount: 120_000,
      category: "transport",
      occurredAt: atIst(d(4), "11:00"),
      paidBy: karan,
      split: { type: "equal", participants: [aman, riya, karan, neha] },
      fixed: false,
      stopId: "stop_pushkar",
      createdBy: aman,
    }),
  ];
  if (opts.extras) {
    expenses.push(
      exp({
        id: "exp_train",
        title: "Train tickets to Jaipur",
        amount: 255_000,
        category: "transport",
        occurredAt: atIst(d(1), "05:30"),
        paidBy: karan,
        split: {
          type: "exact",
          participants: [aman, riya, karan],
          amounts: { [aman]: 85_000, [riya]: 85_000, [karan]: 85_000 },
        },
        fixed: true,
        stopId: "stop_delhi",
        createdBy: karan,
      }),
      exp({
        id: "exp_amber",
        title: "Amber Fort tickets",
        amount: 150_000,
        category: "activities",
        occurredAt: atIst(d(2), "10:00"),
        paidBy: aman,
        split: { type: "equal", participants: [aman, riya, karan] },
        fixed: false,
        stopId: "stop_jaipur",
        createdBy: aman,
      }),
      exp({
        id: "exp_dargah",
        title: "Lunch near Ajmer Sharif",
        amount: 96_100,
        category: "food",
        occurredAt: atIst(d(3), "13:00"),
        paidBy: riya,
        split: { type: "equal", participants: [aman, riya, karan] },
        fixed: false,
        stopId: "stop_ajmer",
        createdBy: riya,
      }),
      exp({
        id: "exp_camel",
        title: "Camel safari at sunset",
        amount: 320_000,
        category: "activities",
        occurredAt: atIst(d(4), "17:30"),
        paidBy: neha,
        split: { type: "equal", participants: [aman, riya, karan, neha] },
        fixed: false,
        stopId: "stop_pushkar",
        createdBy: neha,
      }),
      exp({
        id: "exp_bus",
        title: "Bus to Udaipur",
        amount: 280_000,
        category: "transport",
        occurredAt: atIst(d(5), "08:00"),
        paidBy: aman,
        split: { type: "equal", participants: [aman, riya, karan, neha] },
        fixed: false,
        stopId: "stop_pushkar",
        createdBy: aman,
      }),
      exp({
        id: "exp_bangles",
        title: "Bangles and block prints",
        amount: 185_000,
        category: "shopping",
        occurredAt: atIst(d(5), "18:00"),
        paidBy: riya,
        split: { type: "shares", participants: [riya, neha], weights: { [riya]: 2, [neha]: 1 } },
        fixed: false,
        stopId: "stop_udaipur",
        createdBy: riya,
      }),
      exp({
        id: "exp_boat",
        title: "Lake Pichola boat ride",
        amount: 160_000,
        category: "activities",
        occurredAt: atIst(d(6), "17:00"),
        paidBy: neha,
        split: { type: "equal", participants: [aman, riya, karan, neha] },
        fixed: false,
        stopId: "stop_udaipur",
        createdBy: neha,
      }),
    );
  }

  return {
    trip: {
      id: opts.newId(),
      name: "Rajasthan Trip",
      origin: "Delhi",
      destination: "Udaipur",
      startDate: start,
      endDate: today,
      currency: "INR",
      timeZone: "Asia/Kolkata",
      status: "open",
      joinCode: opts.joinCode,
      createdBy: aman,
      createdAt: t0,
      closedAt: null,
      budgets: { stay: 1_200_000, food: 600_000, transport: 900_000, activities: 700_000, shopping: 300_000 },
      rev: 0,
    },
    members,
    stops,
    expenses,
    payments: [],
    activity: [
      { id: "act_1", actor: aman, text: "created the trip and invited Riya and Karan", at: t0 },
      { id: "act_2", actor: aman, text: "added Ajmer between Jaipur and Pushkar", at: atIst(d(3), "08:00") },
      { id: "act_3", actor: neha, text: "joined the trip", at: atIst(d(4), "10:00") },
    ],
  };
}
