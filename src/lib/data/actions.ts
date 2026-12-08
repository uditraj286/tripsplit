"use client";

import type {
  Category,
  Currency,
  Expense,
  Member,
  Split,
  Stop,
  Transfer,
  TravelMode,
  Trip,
  TripBundle,
} from "@/lib/domain/types";
import { CURRENCIES } from "@/lib/domain/types";
import { getRepo } from "@/lib/data";
import type { Me } from "@/lib/data/repo";
import { NotAllowedError } from "@/lib/data/repo";
import { seedDemo } from "@/lib/data/demoSeed";
import { eligibilityIssues, markLeft, markRejoined } from "@/lib/engine/eligibility";
import { checkSplit } from "@/lib/engine/split";
import { toBase } from "@/lib/engine/fx";
import { formatMoney } from "@/lib/engine/money";
import { keyForIndex, keyForMove, orderStops } from "@/lib/engine/route";
import { newId, newJoinCode } from "@/lib/ids";
import { findPlace } from "@/lib/places";
import { runInBackground } from "@/lib/async";
import { familyViewOf, newFamilyToken } from "@/lib/engine/family";

export const isAdmin = (b: TripBundle, uid: string): boolean =>
  b.members.some((m) => m.uid === uid && m.role === "admin");
export const nameOf = (b: TripBundle, uid: string): string =>
  b.members.find((m) => m.uid === uid)?.name ?? "Someone";

function requireAdmin(b: TripBundle, me: Me) {
  if (!isAdmin(b, me.uid)) throw new NotAllowedError("Only a trip admin can do that.");
}

function requireOpen(b: TripBundle) {
  if (b.trip.status === "closed")
    throw new NotAllowedError("This trip is closed. An admin can reopen it to make changes.");
}

/** Record what happened in the trip's activity feed (best effort: never blocks the action). */
function log(tripId: string, me: Me, text: string) {
  runInBackground(getRepo().log(tripId, { id: newId(), actor: me.uid, text, at: Date.now() }));
}

const nextColor = (members: readonly Member[]) => members.length % 12;

export interface NewTripInput {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: Currency;
  /** How the group travels to the destination (the first leg). Defaults to car. */
  mode?: TravelMode;
}

export async function createTrip(tripInput: NewTripInput, me: Me): Promise<string> {
  const { mode = "car", ...input } = tripInput;
  if (input.endDate < input.startDate) throw new Error("The trip can't end before it starts.");
  const start = findPlace(input.origin);
  const end = findPlace(input.destination);
  const now = Date.now();
  const id = newId();
  const k1 = keyForIndex([], 0);
  const k2 = keyForIndex([{ orderKey: k1 }], 1);
  const bundle: TripBundle = {
    trip: {
      id,
      ...input,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
      status: "open",
      joinCode: newJoinCode(),
      createdBy: me.uid,
      createdAt: now,
      closedAt: null,
      budgets: {},
      rev: 0,
    },
    members: [
      {
        uid: me.uid,
        name: me.name,
        role: "admin",
        intervals: [{ from: Math.min(now, Date.parse(`${input.startDate}T00:00:00`)), to: null }],
        color: 0,
      },
    ],
    stops: [
      {
        id: newId(),
        name: input.origin,
        lat: start?.lat ?? null,
        lon: start?.lon ?? null,
        orderKey: k1,
        modeIn: "car",
        arriveAt: null,
        departAt: null,
        notes: "",
        rev: 0,
      },
      {
        id: newId(),
        name: input.destination,
        lat: end?.lat ?? null,
        lon: end?.lon ?? null,
        orderKey: k2,
        modeIn: mode,
        arriveAt: null,
        departAt: null,
        notes: "",
        rev: 0,
      },
    ],
    expenses: [],
    payments: [],
    activity: [{ id: newId(), actor: me.uid, text: "created the trip", at: now }],
  };
  return getRepo().createTrip(bundle);
}

export function createDemoTrip(me: Me): Promise<string> {
  const bundle = seedDemo({
    now: Date.now(),
    ownerUid: me.uid,
    ownerName: me.name || "Aman",
    newId,
    joinCode: newJoinCode(),
    extras: true,
  });
  return getRepo().createTrip(bundle);
}

/** Join from a link or code. The join time is recorded so earlier expenses are not charged by default. */
export async function joinTrip(code: string, me: Me): Promise<string> {
  const repo = getRepo();
  const clean = code.trim().toUpperCase();
  const hit = await repo.findTripByCode(clean);
  if (!hit) throw new NotAllowedError("No trip uses that code. Check it with whoever invited you.");
  const member: Member = {
    uid: me.uid,
    name: me.name,
    role: "member",
    intervals: [{ from: Date.now(), to: null }],
    color: (me.uid.charCodeAt(0) + me.uid.length) % 12,
  };
  await repo.join(hit.tripId, clean, member);
  log(hit.tripId, me, "joined the trip");
  return hit.tripId;
}

export async function addGuest(b: TripBundle, me: Me, name: string, joinedAt: number) {
  requireAdmin(b, me);
  const member: Member = {
    uid: `guest_${newId()}`,
    name: name.trim(),
    role: "member",
    intervals: [{ from: joinedAt, to: null }],
    color: nextColor(b.members),
  };
  await getRepo().putMember(b.trip.id, member);
  log(b.trip.id, me, `added ${member.name} to the trip`);
}

export async function setLeft(b: TripBundle, me: Me, m: Member, at: number) {
  requireAdmin(b, me);
  await getRepo().putMember(b.trip.id, { ...m, intervals: markLeft(m.intervals, at) });
  log(b.trip.id, me, `marked ${m.name} as left`);
}

export async function setRejoined(b: TripBundle, me: Me, m: Member, at: number) {
  requireAdmin(b, me);
  await getRepo().putMember(b.trip.id, { ...m, intervals: markRejoined(m.intervals, at) });
  log(b.trip.id, me, `marked ${m.name} as back on the trip`);
}

export async function setRole(b: TripBundle, me: Me, m: Member, role: Member["role"]) {
  requireAdmin(b, me);
  if (role === "member" && b.members.filter((x) => x.role === "admin").length === 1 && m.role === "admin") {
    throw new NotAllowedError("A trip needs at least one admin.");
  }
  await getRepo().putMember(b.trip.id, { ...m, role });
  log(b.trip.id, me, `made ${m.name} ${role === "admin" ? "an admin" : "a member"}`);
}

/** People edit their own name and UPI id; admins can edit anyone's. */
export async function updateProfile(
  b: TripBundle,
  me: Me,
  m: Member,
  patch: { name?: string; upi?: string },
) {
  if (m.uid !== me.uid) requireAdmin(b, me);
  await getRepo().putMember(b.trip.id, { ...m, ...patch });
}

/* ---------- Route ---------- */

export interface StopDraft {
  name: string;
  lat: number | null;
  lon: number | null;
  modeIn: Stop["modeIn"];
  arriveAt: number | null;
  departAt: number | null;
  notes: string;
}

export async function insertStop(b: TripBundle, me: Me, index: number, draft: StopDraft) {
  requireOpen(b);
  const ordered = orderStops(b.stops);
  const stop: Stop = { id: newId(), ...draft, orderKey: keyForIndex(ordered, index), rev: 0 };
  await getRepo().saveStop(b.trip.id, stop, null);
  const before = ordered[index - 1]?.name;
  const after = ordered[index]?.name;
  log(
    b.trip.id,
    me,
    before && after ? `added ${stop.name} between ${before} and ${after}` : `added ${stop.name} to the route`,
  );
}

export async function updateStop(b: TripBundle, me: Me, stop: Stop, patch: Partial<StopDraft>) {
  requireOpen(b);
  await getRepo().saveStop(b.trip.id, { ...stop, ...patch }, stop.rev);
  if (patch.modeIn && patch.modeIn !== stop.modeIn)
    log(b.trip.id, me, `changed the way to ${stop.name} to ${patch.modeIn}`);
}

export async function moveStop(b: TripBundle, me: Me, from: number, to: number) {
  requireOpen(b);
  const ordered = orderStops(b.stops);
  const stop = ordered[from];
  if (!stop || from === to) return;
  await getRepo().saveStop(b.trip.id, { ...stop, orderKey: keyForMove(ordered, from, to) }, stop.rev);
  log(b.trip.id, me, `moved ${stop.name} in the route`);
}

export async function removeStop(b: TripBundle, me: Me, stop: Stop) {
  requireOpen(b);
  if (b.stops.length <= 2)
    throw new NotAllowedError("A route needs a start and an end. Edit a stop instead of removing it.");
  await getRepo().deleteStop(b.trip.id, stop.id);
  log(b.trip.id, me, `removed ${stop.name} from the route`);
}

/* ---------- Expenses ---------- */

export interface ExpenseDraft {
  title: string;
  amount: number;
  currency: Currency;
  fxRate: number;
  category: Category;
  occurredAt: number;
  paidBy: string;
  split: Split;
  fixed: boolean;
  stopId: string | null;
  note: string;
}

/** Reject a draft that could never be saved: closed trip, unknown currency, a split that doesn't add up. */
function validateDraft(b: TripBundle, draft: ExpenseDraft) {
  requireOpen(b);
  if (!CURRENCIES.includes(draft.currency)) throw new Error("Unsupported currency.");
  const check = checkSplit(draft.split, draft.amount);
  if (!check.ok) throw new Error(check.reason);
  if (!b.members.some((m) => m.uid === draft.paidBy)) throw new Error("Pick who paid.");
}

/** The expense as it will be stored: base-currency amount, and creation details kept when editing. */
function toExpense(b: TripBundle, me: Me, draft: ExpenseDraft, existing?: Expense): Expense {
  const fxRate = draft.currency === b.trip.currency ? 1 : draft.fxRate;
  return {
    id: existing?.id ?? newId(),
    ...draft,
    title: draft.title.trim(),
    fxRate,
    baseAmount: toBase(draft.amount, fxRate),
    adminIncluded: [],
    createdBy: existing?.createdBy ?? me.uid,
    createdAt: existing?.createdAt ?? Date.now(),
    rev: existing?.rev ?? 0,
  };
}

/** People charged while not on the trip. Allowed only for an admin, who is then recorded as including them. */
function outsidersAllowed(b: TripBundle, me: Me, candidate: Expense): string[] {
  const outside = eligibilityIssues(candidate, b.members).map((i) => i.uid);
  if (outside.length && !isAdmin(b, me.uid)) {
    const names = outside.map((u) => nameOf(b, u)).join(", ");
    throw new NotAllowedError(
      `${names} wasn't on the trip then. Only an admin can include them in this expense.`,
    );
  }
  return outside;
}

/**
 * Validate and save an expense. The split must add up, and people who were not on the trip at that time may be
 * charged only if this is a fixed cost or an admin explicitly includes them.
 */
export async function saveExpense(
  b: TripBundle,
  me: Me,
  draft: ExpenseDraft,
  existing?: Expense,
): Promise<Expense> {
  validateDraft(b, draft);
  const candidate = toExpense(b, me, draft, existing);
  const outside = outsidersAllowed(b, me, candidate);
  candidate.adminIncluded = outside;
  await getRepo().saveExpense(b.trip.id, candidate, existing ? existing.rev : null);
  const payer = nameOf(b, candidate.paidBy);
  const amount = formatMoney(candidate.baseAmount, b.trip.currency);
  log(
    b.trip.id,
    me,
    existing ? `edited “${candidate.title}”` : `added “${candidate.title}” (${amount}) paid by ${payer}`,
  );
  if (outside.length) {
    const names = outside.map((u) => nameOf(b, u)).join(", ");
    log(b.trip.id, me, `included ${names} in “${candidate.title}” as admin`);
  }
  return candidate;
}

export async function deleteExpense(b: TripBundle, me: Me, e: Expense) {
  requireOpen(b);
  await getRepo().deleteExpense(b.trip.id, e.id);
  log(b.trip.id, me, `deleted “${e.title}”`);
}

/* ---------- Settle up ---------- */

export async function recordPayment(b: TripBundle, me: Me, t: Transfer, method: "upi" | "cash" | "other") {
  await getRepo().addPayment(b.trip.id, {
    id: newId(),
    from: t.from,
    to: t.to,
    amount: t.amount,
    at: Date.now(),
    method,
    createdBy: me.uid,
  });
  log(
    b.trip.id,
    me,
    `recorded ${nameOf(b, t.from)} paying ${nameOf(b, t.to)} ${formatMoney(t.amount, b.trip.currency)}`,
  );
}

/* ---------- Family view ---------- */

/** Turn on the read-only family link (route and progress only, no money). Admins only. */
export async function enableFamilyLink(b: TripBundle, me: Me): Promise<string> {
  requireAdmin(b, me);
  if (b.trip.familyToken) return b.trip.familyToken;
  const token = newFamilyToken();
  await getRepo().updateTrip(b.trip.id, { familyToken: token }, b.trip.rev);
  await getRepo().publishFamily(token, { ...familyViewOf(b), updatedAt: Date.now() });
  log(b.trip.id, me, "turned on the family link");
  return token;
}

/** Turn the family link off: the old link stops working at once. */
export async function disableFamilyLink(b: TripBundle, me: Me) {
  requireAdmin(b, me);
  const token = b.trip.familyToken;
  if (!token) return;
  await getRepo().removeFamily(token);
  await getRepo().updateTrip(b.trip.id, { familyToken: null }, b.trip.rev);
  log(b.trip.id, me, "turned off the family link");
}

export async function undoPayment(b: TripBundle, me: Me, paymentId: string) {
  await getRepo().deletePayment(b.trip.id, paymentId);
  log(b.trip.id, me, "undid a settle-up payment");
}

export async function closeTrip(b: TripBundle, me: Me) {
  requireAdmin(b, me);
  await getRepo().updateTrip(b.trip.id, { status: "closed", closedAt: Date.now() }, b.trip.rev);
  log(b.trip.id, me, "closed the trip and generated the settlement");
}

export async function reopenTrip(b: TripBundle, me: Me) {
  requireAdmin(b, me);
  await getRepo().updateTrip(b.trip.id, { status: "open", closedAt: null }, b.trip.rev);
  log(b.trip.id, me, "reopened the trip");
}

export async function updateTripSettings(
  b: TripBundle,
  me: Me,
  patch: Partial<Pick<Trip, "name" | "origin" | "destination" | "startDate" | "endDate" | "budgets">>,
) {
  requireAdmin(b, me);
  await getRepo().updateTrip(b.trip.id, patch, b.trip.rev);
  log(b.trip.id, me, "updated the trip settings");
}
