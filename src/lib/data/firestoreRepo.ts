"use client";

import { onAuthStateChanged, signInAnonymously, updateProfile, type User } from "firebase/auth";
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
} from "firebase/firestore";
import type { z } from "zod";
import {
  activitySchema,
  expenseSchema,
  memberSchema,
  paymentSchema,
  priceSchema,
  priceTargetSchema,
  stopSchema,
  tripSchema,
  type Activity,
  type Expense,
  type Member,
  type Payment,
  type PriceObs,
  type PriceTarget,
  type Stop,
  type Trip,
  type TripBundle,
} from "@/lib/domain/types";
import type { FirebaseHandles } from "@/lib/firebase/client";
import { familyViewSchema, type FamilyView } from "@/lib/engine/family";
import { logWarn } from "@/lib/log";
import { runInBackground } from "@/lib/async";
import {
  devicePricesView,
  isPermissionError,
  saveDevicePrice,
  saveDeviceTarget,
} from "@/lib/data/devicePrices";
import {
  ConflictError,
  NotAllowedError,
  type BundleListener,
  type Me,
  type TripPrices,
  type TripRepo,
  type TripSummary,
} from "@/lib/data/repo";

export const TRIPS = "tripsplit_trips";
export const INVITES = "tripsplit_invites";
export const FAMILY = "tripsplit_family";
const NAME_KEY = "tripsplit.name";

/** Real accounts that may read the trip. Guest members (added by an admin, no account) are not listed. */
const accountIds = (members: readonly Member[]) =>
  members.filter((m) => !m.uid.startsWith("guest_")).map((m) => m.uid);

/** Parse documents with zod; anything malformed is skipped (and logged) instead of crashing the screen. */
function parseAll<T>(
  schema: z.ZodType<T>,
  docs: Array<{ id: string; data: () => DocumentData }>,
  idField: string,
): T[] {
  const out: T[] = [];
  for (const d of docs) {
    const r = schema.safeParse({ ...d.data(), [idField]: d.id });
    if (r.success) out.push(r.data);
    else logWarn("firestore", `Skipped malformed ${idField} doc: ${r.error.issues[0]?.message ?? ""}`);
  }
  return out;
}

/**
 * How long a write waits for the server before the app moves on. Firestore has already saved the write in this
 * browser's cache, so screens update at once and it syncs in the background. A quick rejection (such as a rules
 * error) still throws; a later one is logged. Without this, a write could hang for a long time when another
 * TripSplit tab owns the connection and Chrome has slowed it down in the background.
 */
const ACK_WAIT_MS = 800;

export async function sent(write: Promise<unknown>, ms = ACK_WAIT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), ms);
  });
  try {
    const result = await Promise.race([write.then(() => "ok" as const), late]);
    if (result === "late")
      write.catch((e: unknown) => logWarn("firestore", e instanceof Error ? e.message : "Write failed"));
  } finally {
    clearTimeout(timer);
  }
}

export class FirestoreRepo implements TripRepo {
  readonly mode = "cloud" as const;
  private readonly db: Firestore;
  private userPromise: Promise<User> | null = null;

  constructor(private readonly fb: FirebaseHandles) {
    this.db = fb.db;
  }

  private user(): Promise<User> {
    this.userPromise ??= new Promise<User>((resolve, reject) => {
      const stop = onAuthStateChanged(this.fb.auth, (u) => {
        stop();
        if (u) resolve(u);
        else signInAnonymously(this.fb.auth).then((c) => resolve(c.user), reject);
      });
    });
    return this.userPromise;
  }

  async me(): Promise<Me> {
    const u = this.fb.auth.currentUser ?? (await this.user());
    return { uid: u.uid, name: u.displayName || localStorage.getItem(NAME_KEY) || "" };
  }

  async setMyName(name: string): Promise<Me> {
    const u = await this.user();
    localStorage.setItem(NAME_KEY, name);
    // The account name syncs in the background; the app uses the saved name straight away.
    runInBackground(updateProfile(u, { displayName: name }));
    return { uid: u.uid, name };
  }

  private tripRef(id: string) {
    return doc(this.db, TRIPS, id);
  }

  private sub(tripId: string, name: string) {
    return collection(this.db, TRIPS, tripId, name);
  }

  /** Trips created on this device whose write the server hasn't confirmed yet. */
  private readonly creating = new Map<string, Promise<void>>();

  /**
   * Listen to a trip. A trip created a moment ago may still be on its way to the server, which then refuses the
   * listen because it doesn't know you're a member yet. In that case we listen again once the write lands, instead
   * of showing the join screen to the person who made the trip.
   */
  subscribeTrip(tripId: string, listener: BundleListener): () => void {
    let stop = this.listenTrip(tripId, (bundle, error) => {
      const pending = error instanceof NotAllowedError ? this.creating.get(tripId) : undefined;
      if (!pending) return listener(bundle, error);
      stop();
      let cancelled = false;
      stop = () => {
        cancelled = true;
      };
      pending.then(
        () => {
          if (!cancelled) stop = this.listenTrip(tripId, listener);
        },
        () => !cancelled && listener(null, error),
      );
    });
    return () => stop();
  }

  private listenTrip(tripId: string, listener: BundleListener): () => void {
    const parts: Partial<TripBundle> & { loaded: Set<string> } = { loaded: new Set() };
    const KEYS = ["trip", "members", "stops", "expenses", "payments", "activity"] as const;
    const emit = () => {
      if (parts.loaded.size < KEYS.length || !parts.trip) return;
      listener({
        trip: parts.trip,
        members: parts.members ?? [],
        stops: parts.stops ?? [],
        expenses: parts.expenses ?? [],
        payments: parts.payments ?? [],
        activity: parts.activity ?? [],
      });
    };
    const fail = (err: Error) =>
      listener(
        null,
        err.message.includes("permission")
          ? new NotAllowedError("You're not a member of this trip yet.")
          : err,
      );
    const unsubs: Array<() => void> = [];
    let cancelled = false;
    this.user().then(() => {
      if (cancelled) return;
      unsubs.push(
        onSnapshot(
          this.tripRef(tripId),
          (s) => {
            const r = s.exists() ? tripSchema.safeParse({ ...s.data(), id: s.id }) : null;
            if (!r?.success) return listener(null);
            parts.trip = r.data;
            parts.loaded.add("trip");
            emit();
          },
          fail,
        ),
      );
      const watch = <K extends "members" | "stops" | "expenses" | "payments" | "activity">(
        key: K,
        schema: z.ZodType<NonNullable<TripBundle[K]>[number]>,
        idField: string,
        q = query(this.sub(tripId, key)),
      ) =>
        unsubs.push(
          onSnapshot(
            q,
            (s) => {
              (parts as Record<string, unknown>)[key] = parseAll(schema, s.docs, idField);
              parts.loaded.add(key);
              emit();
            },
            fail,
          ),
        );
      watch("members", memberSchema, "uid");
      watch("stops", stopSchema, "id");
      watch("expenses", expenseSchema, "id");
      watch("payments", paymentSchema, "id");
      watch(
        "activity",
        activitySchema,
        "id",
        query(this.sub(tripId, "activity"), orderBy("at", "desc"), limit(60)),
      );
    }, fail);
    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }

  subscribeMyTrips(listener: (trips: TripSummary[]) => void) {
    let unsub = () => {};
    let cancelled = false;
    this.user().then(
      (u) => {
        if (cancelled) return;
        unsub = onSnapshot(
          query(collection(this.db, TRIPS), where("memberIds", "array-contains", u.uid)),
          (s) =>
            listener(
              parseAll(tripSchema, s.docs, "id").map((t: Trip) => ({
                id: t.id,
                name: t.name,
                startDate: t.startDate,
                endDate: t.endDate,
                status: t.status,
                origin: t.origin,
                destination: t.destination,
              })),
            ),
          (e) => {
            logWarn("firestore", e.message);
            listener([]);
          },
        );
      },
      () => listener([]),
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }

  async createTrip(b: TripBundle) {
    await this.user();
    const batch = writeBatch(this.db);
    const { id, ...trip } = b.trip;
    batch.set(this.tripRef(id), { ...trip, memberIds: accountIds(b.members) });
    batch.set(doc(this.db, INVITES, b.trip.joinCode), { tripId: id });
    for (const m of b.members) batch.set(doc(this.sub(id, "members"), m.uid), m);
    for (const s of b.stops) batch.set(doc(this.sub(id, "stops"), s.id), s);
    for (const e of b.expenses) batch.set(doc(this.sub(id, "expenses"), e.id), e);
    for (const p of b.payments) batch.set(doc(this.sub(id, "payments"), p.id), p);
    for (const a of b.activity) batch.set(doc(this.sub(id, "activity"), a.id), a);
    const write = batch.commit();
    // Until the server has the trip, listening to it is refused ("not a member"). subscribeTrip waits for this.
    this.creating.set(id, write);
    write.then(
      () => this.creating.delete(id),
      () => this.creating.delete(id),
    );
    await sent(write);
    return id;
  }

  async findTripByCode(code: string) {
    await this.user();
    const s = await getDoc(doc(this.db, INVITES, code.toUpperCase()));
    const tripId: unknown = s.data()?.tripId;
    return typeof tripId === "string" ? { tripId } : null;
  }

  async join(tripId: string, code: string, member: Member) {
    await this.user();
    const batch = writeBatch(this.db);
    // The rules check this code against the trip's own join code before letting the member in.
    batch.set(doc(this.sub(tripId, "members"), member.uid), { ...member, joinCode: code.toUpperCase() });
    batch.update(this.tripRef(tripId), { memberIds: arrayUnion(member.uid) });
    await batch.commit();
  }

  async updateTrip(tripId: string, patch: Partial<Omit<Trip, "id" | "rev">>, baseRev: number) {
    await runTransaction(this.db, async (tx) => {
      const snap = await tx.get(this.tripRef(tripId));
      const rev: unknown = snap.data()?.rev;
      if (rev !== baseRev)
        throw new ConflictError("Someone else changed the trip settings.", snap.data() ?? null);
      tx.update(this.tripRef(tripId), { ...patch, rev: baseRev + 1 });
    });
  }

  async putMember(tripId: string, member: Member) {
    await setDoc(doc(this.sub(tripId, "members"), member.uid), member);
    if (!member.uid.startsWith("guest_"))
      await updateDoc(this.tripRef(tripId), { memberIds: arrayUnion(member.uid) }).catch(() => undefined);
  }

  /**
   * New documents are a plain set (works offline and syncs later). Edits run in a transaction that checks the
   * revision we started from, so two people editing the same thing can't overwrite each other.
   */
  private async saveVersioned(
    tripId: string,
    name: "stops" | "expenses",
    data: Stop | Expense,
    baseRev: number | null,
    what: string,
  ) {
    const ref = doc(this.sub(tripId, name), data.id);
    if (baseRev === null) {
      await sent(setDoc(ref, { ...data, rev: 0 }));
      return;
    }
    await runTransaction(this.db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists() || snap.data().rev !== baseRev)
        throw new ConflictError(`Someone else changed this ${what}.`, snap.data() ?? null);
      tx.set(ref, { ...data, rev: baseRev + 1 });
    });
  }

  saveStop(tripId: string, stop: Stop, baseRev: number | null) {
    return this.saveVersioned(tripId, "stops", stop, baseRev, "stop");
  }

  async deleteStop(tripId: string, stopId: string) {
    await sent(deleteDoc(doc(this.sub(tripId, "stops"), stopId)));
  }

  saveExpense(tripId: string, expense: Expense, baseRev: number | null) {
    return this.saveVersioned(tripId, "expenses", expense, baseRev, "expense");
  }

  async deleteExpense(tripId: string, expenseId: string) {
    await sent(deleteDoc(doc(this.sub(tripId, "expenses"), expenseId)));
  }

  async addPayment(tripId: string, payment: Payment) {
    await sent(setDoc(doc(this.sub(tripId, "payments"), payment.id), payment));
  }

  async deletePayment(tripId: string, paymentId: string) {
    await sent(deleteDoc(doc(this.sub(tripId, "payments"), paymentId)));
  }

  /** Trips whose prices the database refused: the tracker keeps them on this device instead (devicePrices.ts). */
  private readonly pricesOnDevice = new Set<string>();
  private readonly priceWatchers = new Map<string, Set<() => void>>();

  private keepPricesOnDevice(tripId: string) {
    this.pricesOnDevice.add(tripId);
    this.priceWatchers.get(tripId)?.forEach((notify) => notify());
  }

  subscribePrices(tripId: string, listener: (prices: TripPrices) => void) {
    let unsub = () => {};
    let cancelled = false;
    const showDevice = () => listener(devicePricesView(tripId));
    const watchers = this.priceWatchers.get(tripId) ?? new Set();
    watchers.add(showDevice);
    this.priceWatchers.set(tripId, watchers);
    if (this.pricesOnDevice.has(tripId)) {
      queueMicrotask(showDevice);
      return () => void watchers.delete(showDevice);
    }
    this.user().then(
      () => {
        if (cancelled) return;
        // The newest 300 are plenty for a trip; older ones only matter for the trend, which they barely move.
        unsub = onSnapshot(
          query(this.sub(tripId, "prices"), orderBy("at", "desc"), limit(300)),
          (s) => {
            if (this.pricesOnDevice.has(tripId)) return;
            const targets = s.docs.filter((d) => d.data().kind === "target");
            const prices = s.docs.filter((d) => d.data().kind !== "target");
            listener({
              prices: parseAll(priceSchema, prices, "id"),
              targets: parseAll(priceTargetSchema, targets, "id"),
            });
          },
          (e) => {
            logWarn("firestore", e.message);
            if (isPermissionError(e)) this.keepPricesOnDevice(tripId);
            else listener({ prices: [], targets: [] });
          },
        );
      },
      () => listener({ prices: [], targets: [] }),
    );
    return () => {
      cancelled = true;
      watchers.delete(showDevice);
      unsub();
    };
  }

  /** Share a price with the group; if the database refuses, keep it on this device so nothing is lost. */
  private async writePrice(tripId: string, id: string, data: PriceObs | PriceTarget, keep: () => void) {
    if (this.pricesOnDevice.has(tripId)) {
      keep();
      this.keepPricesOnDevice(tripId);
      return;
    }
    const write = setDoc(doc(this.sub(tripId, "prices"), id), data).catch((e: unknown) => {
      if (!isPermissionError(e)) throw e;
      logWarn("firestore", "Prices aren't allowed by the database rules; keeping them on this device.");
      keep();
      this.keepPricesOnDevice(tripId);
    });
    await sent(write);
  }

  async addPrice(tripId: string, price: PriceObs) {
    const p = priceSchema.parse(price);
    await this.writePrice(tripId, p.id, p, () => saveDevicePrice(tripId, p));
  }

  async setTarget(tripId: string, target: PriceTarget) {
    const t = priceTargetSchema.parse(target);
    await this.writePrice(tripId, t.id, t, () => saveDeviceTarget(tripId, t));
  }

  async log(tripId: string, activity: Activity) {
    await sent(setDoc(doc(this.sub(tripId, "activity"), activity.id), activity));
  }

  async publishFamily(token: string, view: FamilyView) {
    await this.user();
    await setDoc(doc(this.db, FAMILY, token), familyViewSchema.parse(view));
  }

  async removeFamily(token: string) {
    await this.user();
    await deleteDoc(doc(this.db, FAMILY, token));
  }

  /** No sign-in: the rules let anyone get one family doc by its secret id (never list). */
  subscribeFamily(token: string, listener: (view: FamilyView | null, error?: Error) => void) {
    return onSnapshot(
      doc(this.db, FAMILY, token),
      (s) => {
        const parsed = s.exists() ? familyViewSchema.safeParse(s.data()) : null;
        listener(parsed?.success ? parsed.data : null);
      },
      (err) => listener(null, err),
    );
  }
}
