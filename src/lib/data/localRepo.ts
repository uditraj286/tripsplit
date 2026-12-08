"use client";

import { z } from "zod";
import {
  activitySchema,
  expenseSchema,
  memberSchema,
  paymentSchema,
  priceSchema,
  priceTargetSchema,
  stopSchema,
  tripSchema,
  type TripBundle,
} from "@/lib/domain/types";
import { newId } from "@/lib/ids";
import { familyViewSchema, type FamilyView } from "@/lib/engine/family";
import {
  ConflictError,
  NotAllowedError,
  type BundleListener,
  type Me,
  type TripPrices,
  type TripRepo,
  type TripSummary,
} from "@/lib/data/repo";

const bundleSchema = z.object({
  trip: tripSchema,
  members: z.array(memberSchema),
  stops: z.array(stopSchema),
  expenses: z.array(expenseSchema),
  payments: z.array(paymentSchema),
  activity: z.array(activitySchema),
});

const PREFIX = "tripsplit.local.";
const tripKey = (id: string) => `${PREFIX}trip.${id}`;
const INDEX = `${PREFIX}index`;
const ME = "tripsplit.local.me";
const familyKey = (token: string) => `${PREFIX}family.${token}`;
const pricesKey = (tripId: string) => `${PREFIX}prices.${tripId}`;
const pricesSchema = z.object({ prices: z.array(priceSchema), targets: z.array(priceTargetSchema) });
const MAX_PRICES = 300;

/**
 * Local adapter: trips live in this browser's localStorage, and every tab gets live updates through a
 * BroadcastChannel. Identity is per tab (sessionStorage), so two tabs can act as two different people,
 * which is how the end-to-end tests exercise "two people editing at the same time".
 */
export class LocalRepo implements TripRepo {
  readonly mode = "local" as const;
  private readonly listeners = new Set<() => void>();
  private readonly channel: BroadcastChannel | null;

  constructor(
    private readonly store: Storage = window.localStorage,
    private readonly session: Storage = window.sessionStorage,
  ) {
    this.channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("tripsplit");
    this.channel?.addEventListener("message", () => this.emit());
  }

  private emit() {
    for (const l of this.listeners) l();
  }

  private notify() {
    this.channel?.postMessage("changed");
    this.emit();
  }

  private read(tripId: string): TripBundle | null {
    const raw = this.store.getItem(tripKey(tripId));
    if (!raw) return null;
    const parsed = bundleSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  }

  private write(bundle: TripBundle) {
    this.store.setItem(tripKey(bundle.trip.id), JSON.stringify(bundle));
    const ids = new Set(this.index());
    ids.add(bundle.trip.id);
    this.store.setItem(INDEX, JSON.stringify([...ids]));
    this.notify();
  }

  private index(): string[] {
    const parsed = z.array(z.string()).safeParse(JSON.parse(this.store.getItem(INDEX) ?? "[]"));
    return parsed.success ? parsed.data : [];
  }

  /** Read-modify-write one trip. JS is single-threaded, so this is atomic within the tab. */
  private async mutate(tripId: string, fn: (b: TripBundle) => void): Promise<void> {
    const b = this.read(tripId);
    if (!b) throw new NotAllowedError("This trip no longer exists.");
    fn(b);
    this.write(b);
  }

  async me(): Promise<Me> {
    const parsed = z
      .object({ uid: z.string(), name: z.string() })
      .safeParse(JSON.parse(this.session.getItem(ME) ?? "null"));
    if (parsed.success) return parsed.data;
    const me = { uid: `local_${newId()}`, name: "" };
    this.session.setItem(ME, JSON.stringify(me));
    return me;
  }

  async setMyName(name: string): Promise<Me> {
    const me = { ...(await this.me()), name };
    this.session.setItem(ME, JSON.stringify(me));
    return me;
  }

  subscribeTrip(tripId: string, listener: BundleListener) {
    const run = () => listener(this.read(tripId));
    this.listeners.add(run);
    queueMicrotask(run);
    return () => void this.listeners.delete(run);
  }

  subscribeMyTrips(listener: (trips: TripSummary[]) => void) {
    const run = () => {
      void this.me().then((me) => {
        const trips = this.index()
          .map((id) => this.read(id))
          .filter((b): b is TripBundle => !!b && b.members.some((m) => m.uid === me.uid))
          .map(({ trip: t }) => ({
            id: t.id,
            name: t.name,
            startDate: t.startDate,
            endDate: t.endDate,
            status: t.status,
            origin: t.origin,
            destination: t.destination,
          }));
        listener(trips);
      });
    };
    this.listeners.add(run);
    queueMicrotask(run);
    return () => void this.listeners.delete(run);
  }

  async createTrip(bundle: TripBundle) {
    this.write(bundle);
    return bundle.trip.id;
  }

  async findTripByCode(code: string) {
    const hit = this.index()
      .map((id) => this.read(id))
      .find((b) => b?.trip.joinCode === code.toUpperCase());
    return hit ? { tripId: hit.trip.id } : null;
  }

  async join(tripId: string, code: string, member: TripBundle["members"][number]) {
    await this.mutate(tripId, (b) => {
      if (b.trip.joinCode !== code.toUpperCase())
        throw new NotAllowedError("That join code doesn't match this trip.");
      if (!b.members.some((m) => m.uid === member.uid)) b.members.push(member);
    });
  }

  async updateTrip(tripId: string, patch: Partial<TripBundle["trip"]>, baseRev: number) {
    await this.mutate(tripId, (b) => {
      if (b.trip.rev !== baseRev) throw new ConflictError("Someone else changed the trip settings.", b.trip);
      b.trip = { ...b.trip, ...patch, id: b.trip.id, rev: baseRev + 1 };
    });
  }

  async putMember(tripId: string, member: TripBundle["members"][number]) {
    await this.mutate(tripId, (b) => {
      b.members = [...b.members.filter((m) => m.uid !== member.uid), member];
    });
  }

  async saveStop(tripId: string, stop: TripBundle["stops"][number], baseRev: number | null) {
    await this.mutate(tripId, (b) => {
      const cur = b.stops.find((s) => s.id === stop.id);
      if (baseRev !== null && (!cur || cur.rev !== baseRev))
        throw new ConflictError("Someone else changed this stop.", cur ?? null);
      b.stops = [...b.stops.filter((s) => s.id !== stop.id), { ...stop, rev: (baseRev ?? -1) + 1 }];
    });
  }

  async deleteStop(tripId: string, stopId: string) {
    await this.mutate(tripId, (b) => {
      b.stops = b.stops.filter((s) => s.id !== stopId);
    });
  }

  async saveExpense(tripId: string, expense: TripBundle["expenses"][number], baseRev: number | null) {
    await this.mutate(tripId, (b) => {
      if (b.trip.status === "closed")
        throw new NotAllowedError("This trip is closed. An admin can reopen it to change expenses.");
      const cur = b.expenses.find((e) => e.id === expense.id);
      if (baseRev !== null && (!cur || cur.rev !== baseRev))
        throw new ConflictError("Someone else changed this expense.", cur ?? null);
      b.expenses = [
        ...b.expenses.filter((e) => e.id !== expense.id),
        { ...expense, rev: (baseRev ?? -1) + 1 },
      ];
    });
  }

  async deleteExpense(tripId: string, expenseId: string) {
    await this.mutate(tripId, (b) => {
      if (b.trip.status === "closed")
        throw new NotAllowedError("This trip is closed. An admin can reopen it to change expenses.");
      b.expenses = b.expenses.filter((e) => e.id !== expenseId);
    });
  }

  async addPayment(tripId: string, payment: TripBundle["payments"][number]) {
    await this.mutate(tripId, (b) => {
      b.payments = [...b.payments.filter((p) => p.id !== payment.id), payment];
    });
  }

  async deletePayment(tripId: string, paymentId: string) {
    await this.mutate(tripId, (b) => {
      b.payments = b.payments.filter((p) => p.id !== paymentId);
    });
  }

  async log(tripId: string, activity: TripBundle["activity"][number]) {
    await this.mutate(tripId, (b) => {
      b.activity = [activity, ...b.activity].slice(0, 100);
    });
  }

  async publishFamily(token: string, view: FamilyView) {
    this.store.setItem(familyKey(token), JSON.stringify(familyViewSchema.parse(view)));
    this.notify();
  }

  async removeFamily(token: string) {
    this.store.removeItem(familyKey(token));
    this.notify();
  }

  subscribeFamily(token: string, listener: (view: FamilyView | null, error?: Error) => void) {
    const run = () => {
      const raw = this.store.getItem(familyKey(token));
      const parsed = raw ? familyViewSchema.safeParse(JSON.parse(raw)) : null;
      listener(parsed?.success ? parsed.data : null);
    };
    this.listeners.add(run);
    queueMicrotask(run);
    return () => void this.listeners.delete(run);
  }

  private readPrices(tripId: string): TripPrices {
    const raw = this.store.getItem(pricesKey(tripId));
    const parsed = raw ? pricesSchema.safeParse(JSON.parse(raw)) : null;
    return parsed?.success ? parsed.data : { prices: [], targets: [] };
  }

  private writePrices(tripId: string, next: TripPrices) {
    this.store.setItem(pricesKey(tripId), JSON.stringify(next));
    this.notify();
  }

  subscribePrices(tripId: string, listener: (prices: TripPrices) => void) {
    const run = () => listener(this.readPrices(tripId));
    this.listeners.add(run);
    queueMicrotask(run);
    return () => void this.listeners.delete(run);
  }

  async addPrice(tripId: string, price: TripPrices["prices"][number]) {
    if (!this.read(tripId)) throw new NotAllowedError("This trip isn't on this device.");
    const cur = this.readPrices(tripId);
    const prices = [...cur.prices.filter((p) => p.id !== priceSchema.parse(price).id), price].slice(
      -MAX_PRICES,
    );
    this.writePrices(tripId, { ...cur, prices });
  }

  async setTarget(tripId: string, target: TripPrices["targets"][number]) {
    if (!this.read(tripId)) throw new NotAllowedError("This trip isn't on this device.");
    const cur = this.readPrices(tripId);
    const t = priceTargetSchema.parse(target);
    this.writePrices(tripId, { ...cur, targets: [...cur.targets.filter((x) => x.legKey !== t.legKey), t] });
  }
}
