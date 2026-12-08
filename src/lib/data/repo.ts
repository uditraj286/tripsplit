import type {
  Activity,
  Expense,
  Member,
  Payment,
  PriceObs,
  PriceTarget,
  Stop,
  Trip,
  TripBundle,
} from "@/lib/domain/types";
import type { FamilyView } from "@/lib/engine/family";

export interface Me {
  uid: string;
  name: string;
}

export interface TripSummary {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: Trip["status"];
  origin: string;
  destination: string;
}

/** Thrown when someone else changed a document after we read it (optimistic concurrency). */
export class ConflictError extends Error {
  constructor(
    message: string,
    readonly latest: unknown,
  ) {
    super(message);
    this.name = "ConflictError";
  }
}

export class NotAllowedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotAllowedError";
  }
}

export type Unsubscribe = () => void;

/** Fares the group has seen or scanned, and the price alerts set per leg (ADR-0018). */
export interface TripPrices {
  prices: PriceObs[];
  targets: PriceTarget[];
  /** The database refused prices (its rules for them aren't deployed), so they are kept on this device. */
  deviceOnly?: boolean;
}
export type BundleListener = (bundle: TripBundle | null, error?: Error) => void;

/**
 * Storage port. Two adapters implement it: Firestore (multi-device, real-time) and local (this browser; tabs sync
 * through BroadcastChannel). Every write that edits an existing document passes the revision it was based on, and
 * fails with ConflictError if somebody else saved first, so concurrent edits never silently overwrite each other.
 */
export interface TripRepo {
  readonly mode: "cloud" | "local";
  me(): Promise<Me>;
  setMyName(name: string): Promise<Me>;
  subscribeTrip(tripId: string, listener: BundleListener): Unsubscribe;
  subscribeMyTrips(listener: (trips: TripSummary[]) => void): Unsubscribe;
  /** Create a whole trip at once (new trip or the demo seed). */
  createTrip(bundle: TripBundle): Promise<string>;
  findTripByCode(code: string): Promise<{ tripId: string } | null>;
  /** Add the signed-in person as a member, proving the join code. */
  join(tripId: string, code: string, member: Member): Promise<void>;
  updateTrip(tripId: string, patch: Partial<Omit<Trip, "id" | "rev">>, baseRev: number): Promise<void>;
  putMember(tripId: string, member: Member): Promise<void>;
  saveStop(tripId: string, stop: Stop, baseRev: number | null): Promise<void>;
  deleteStop(tripId: string, stopId: string): Promise<void>;
  saveExpense(tripId: string, expense: Expense, baseRev: number | null): Promise<void>;
  deleteExpense(tripId: string, expenseId: string): Promise<void>;
  addPayment(tripId: string, payment: Payment): Promise<void>;
  deletePayment(tripId: string, paymentId: string): Promise<void>;
  log(tripId: string, activity: Activity): Promise<void>;
  /** Write the read-only family page for a secret token (members only). */
  publishFamily(token: string, view: FamilyView): Promise<void>;
  removeFamily(token: string): Promise<void>;
  /** Anyone holding the token may read the family page: no sign-in. */
  subscribeFamily(token: string, listener: (view: FamilyView | null, error?: Error) => void): Unsubscribe;
  /** Live prices and alerts for one trip (members only). */
  subscribePrices(tripId: string, listener: (prices: TripPrices) => void): Unsubscribe;
  /** Add one fare. Fares are never edited, only added. */
  addPrice(tripId: string, price: PriceObs): Promise<void>;
  /** Set (or replace) the price alert for one leg. */
  setTarget(tripId: string, target: PriceTarget): Promise<void>;
}
