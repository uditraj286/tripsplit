import { z } from "zod";
import { MODES, type TravelMode, type TripBundle } from "@/lib/domain/types";
import { orderStops } from "@/lib/engine/route";
import { isCurrent } from "@/lib/engine/eligibility";
import { dayKey, daysBetween } from "@/lib/engine/time";

/**
 * Family view: a read-only page for parents and relatives, opened from a secret link with no sign-in.
 * It carries the route and where the group is now. Never money, UPI ids, notes or expenses, and first names only.
 */
const epochMs = z.number().int().min(0);
const name = z.string().trim().min(1).max(80);

export const familyViewSchema = z.object({
  tripId: z.string().min(1).max(64),
  name,
  origin: name,
  destination: name,
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  timeZone: z.string().min(1).max(60),
  stops: z
    .array(
      z.object({
        name,
        modeIn: z.enum(MODES),
        arriveAt: epochMs.nullable(),
        departAt: epochMs.nullable(),
      }),
    )
    .max(40),
  travellers: z.array(z.string().trim().min(1).max(40)).max(50),
  updatedAt: epochMs,
});
export type FamilyView = z.infer<typeof familyViewSchema>;
export type FamilyStop = FamilyView["stops"][number];

/** A stable text form of a family view without `updatedAt`, to tell whether the published copy is out of date. */
export function familyFingerprint(v: Omit<FamilyView, "updatedAt"> & { updatedAt?: number }): string {
  return JSON.stringify(familyViewSchema.omit({ updatedAt: true }).parse(v));
}

/** A new secret for the family link: 24 URL-safe random characters (about 143 bits). */
export function newFamilyToken(): string {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => abc[b % 64]).join("");
}

/** What the family page shows, built from the trip. `updatedAt` is left out so unchanged trips compare equal. */
export function familyViewOf(b: TripBundle): Omit<FamilyView, "updatedAt"> {
  const { trip } = b;
  return {
    tripId: trip.id,
    name: trip.name,
    origin: trip.origin,
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    timeZone: trip.timeZone,
    stops: orderStops(b.stops)
      .slice(0, 40)
      .map((s) => ({ name: s.name, modeIn: s.modeIn, arriveAt: s.arriveAt, departAt: s.departAt })),
    travellers: b.members
      .filter(isCurrent)
      .map((m) => m.name.trim().split(/\s+/)[0] ?? m.name)
      .slice(0, 50),
  };
}

export const BY_MODE: Record<TravelMode, string> = {
  car: "by car",
  bus: "by bus",
  train: "by train",
  flight: "by flight",
  bike: "by bike",
  walk: "on foot",
  ferry: "by ferry",
  metro: "by metro",
};

export type StopStatus = "done" | "here" | "next" | "later";

export type FamilyNow =
  | { phase: "before"; startsIn: number }
  | { phase: "at"; index: number }
  | { phase: "moving"; from: number; to: number }
  | { phase: "during"; day: number; days: number }
  | { phase: "after" };

/** Has the group reached stop i by `now`? The first stop counts once the trip has started. */
function reached(stops: readonly FamilyStop[], i: number, now: number, started: boolean): boolean {
  const s = stops[i];
  if (!s) return false;
  if (i === 0) return started || (s.departAt !== null && s.departAt <= now);
  return s.arriveAt !== null && s.arriveAt <= now;
}

/** Where the group is now, from the planned stop times (or only the trip dates when there are no times). */
export function familyNow(v: FamilyView, now: number): FamilyNow {
  const today = dayKey(now, v.timeZone);
  const days = daysBetween(v.startDate, v.endDate) + 1;
  const started = today >= v.startDate;
  if (!started && !(v.stops[0]?.departAt != null && v.stops[0].departAt <= now))
    return { phase: "before", startsIn: daysBetween(today, v.startDate) };
  const timed = v.stops.some((s) => s.arriveAt !== null || s.departAt !== null);
  if (!timed) {
    if (today > v.endDate) return { phase: "after" };
    return { phase: "during", day: daysBetween(v.startDate, today) + 1, days };
  }
  let last = -1;
  for (let i = 0; i < v.stops.length; i++) if (reached(v.stops, i, now, started)) last = i;
  if (last < 0) return { phase: "before", startsIn: 0 };
  const here = v.stops[last] as FamilyStop;
  const left = here.departAt !== null && here.departAt <= now;
  if (left && last + 1 < v.stops.length) return { phase: "moving", from: last, to: last + 1 };
  return { phase: "at", index: last };
}

/** Each stop's status for the timeline. */
export function stopStatuses(v: FamilyView, at: FamilyNow): StopStatus[] {
  return v.stops.map((_, i) => {
    if (at.phase === "after") return "done";
    if (at.phase === "at") return statusAround(i, at.index, "here");
    if (at.phase === "moving") return statusAround(i, at.to, "next");
    return "later";
  });
}

function statusAround(i: number, current: number, label: "here" | "next"): StopStatus {
  if (i < current) return "done";
  return i === current ? label : "later";
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Headline = { title: string; detail: string };
type Fmt = (ms: number) => string;
type Phase<P extends FamilyNow["phase"]> = Extract<FamilyNow, { phase: P }>;

const route = (v: FamilyView) => `${v.origin} → ${v.destination}`;

/** Between two stops: where they left from and roughly when they arrive. */
function describeMoving(v: FamilyView, at: Phase<"moving">, fmt: Fmt): Headline {
  const from = v.stops[at.from];
  const to = v.stops[at.to];
  const left =
    from?.departAt != null ? `Left ${from.name} ${fmt(from.departAt)}` : `Left ${from?.name ?? ""}`;
  const arrive = to?.arriveAt != null ? `, arriving about ${fmt(to.arriveAt)}` : "";
  const by = to ? BY_MODE[to.modeIn] : "";
  return { title: `On the way to ${to?.name ?? v.destination}`, detail: `${left} ${by}${arrive}.` };
}

/** At a stop: when they leave and for where, or that this is the last stop. */
function describeAt(v: FamilyView, at: Phase<"at">, fmt: Fmt): Headline {
  const here = v.stops[at.index];
  const next = v.stops[at.index + 1];
  if (!next) return { title: `Reached ${here?.name ?? v.destination}`, detail: "The last stop of the trip." };
  const leaves = here?.departAt != null ? `Leaves ${fmt(here.departAt)}` : "Next";
  return { title: `In ${here?.name ?? ""}`, detail: `${leaves} ${BY_MODE[next.modeIn]} for ${next.name}.` };
}

/** The headline and one supporting line for the family page. `fmt` formats a time in the trip's time zone. */
export function describeNow(v: FamilyView, at: FamilyNow, fmt: Fmt): Headline {
  switch (at.phase) {
    case "before":
      return {
        title: at.startsIn > 0 ? `Trip starts in ${plural(at.startsIn, "day", "days")}` : "Trip starts today",
        detail: route(v),
      };
    case "during":
      return { title: `On the trip: day ${at.day} of ${at.days}`, detail: route(v) };
    case "after":
      return { title: "Trip finished", detail: route(v) };
    case "moving":
      return describeMoving(v, at, fmt);
    case "at":
      return describeAt(v, at, fmt);
  }
}
