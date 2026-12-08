import { describe, expect, it } from "vitest";
import type { Stop, TripBundle } from "@/lib/domain/types";
import { estimateTrip } from "@/lib/engine/estimate";
import {
  describeNow,
  familyFingerprint,
  familyNow,
  familyViewOf,
  familyViewSchema,
  newFamilyToken,
  stopStatuses,
  type FamilyView,
} from "@/lib/engine/family";
import { bookingLinks } from "@/lib/booking";

const H = 3_600_000;
const T0 = Date.parse("2026-12-03T00:00:00Z");
const tz = "UTC";

const stop = (
  id: string,
  name: string,
  lat: number,
  lon: number,
  key: string,
  mode: Stop["modeIn"],
): Stop => ({
  id,
  name,
  lat,
  lon,
  orderKey: key,
  modeIn: mode,
  arriveAt: null,
  departAt: null,
  notes: "",
  rev: 0,
});

describe("trip cost estimate", () => {
  const stops = [
    stop("d", "Delhi", 28.61, 77.21, "a", "car"),
    stop("j", "Jaipur", 26.91, 75.79, "b", "train"),
  ];
  const four = Array.from({ length: 4 }, () => ({ intervals: [{ from: 0, to: null }] }));
  const t = { currency: "INR" as const, startDate: "2026-12-03", endDate: "2026-12-05" };

  it("adds travel, rooms for two, food and local spending", () => {
    const e = estimateTrip(t, stops, four, "budget");
    expect(e).toMatchObject({ people: 4, days: 3, nights: 2, rooms: 2, stay: 600_000, food: 480_000 });
    expect(e?.local).toBe(360_000);
    expect(e?.travel).toBeGreaterThan(0);
    expect(e?.total).toBe((e?.travel ?? 0) + 600_000 + 480_000 + 360_000);
    expect(e?.unknownLegs).toBe(0);
  });

  it("prices travel by class: sleeper on budget, AC 2-tier on premium", () => {
    const travel = (style: "budget" | "comfort" | "premium") =>
      estimateTrip(t, stops, four, style)?.travel ?? 0;
    expect(travel("budget")).toBeLessThan(travel("comfort"));
    expect(travel("premium")).toBeGreaterThan(travel("comfort"));
  });

  it("costs more in a higher travel style and never guesses foreign prices", () => {
    const budget = estimateTrip(t, stops, four, "budget")?.total ?? 0;
    expect(estimateTrip(t, stops, four, "premium")?.total ?? 0).toBeGreaterThan(budget);
    expect(estimateTrip({ ...t, currency: "USD" }, stops, four, "budget")).toBeNull();
  });

  it("counts legs it cannot price", () => {
    const lost = [stops[0] as Stop, { ...(stops[1] as Stop), lat: null, lon: null }];
    expect(estimateTrip(t, lost, four, "budget")?.unknownLegs).toBe(1);
  });
});

describe("family view", () => {
  const bundle = {
    trip: {
      id: "t1",
      name: "Rajasthan",
      origin: "Delhi",
      destination: "Udaipur",
      startDate: "2026-12-03",
      endDate: "2026-12-05",
      timeZone: tz,
    },
    members: [
      { uid: "a", name: "Aman Gupta", intervals: [{ from: 0, to: null }] },
      { uid: "b", name: "Riya", intervals: [{ from: 0, to: 5 }] },
    ],
    stops: [
      { ...stop("d", "Delhi", 0, 0, "a", "car"), departAt: T0 + 6 * H },
      { ...stop("j", "Jaipur", 0, 0, "b", "train"), arriveAt: T0 + 11 * H, departAt: T0 + 30 * H },
      { ...stop("u", "Udaipur", 0, 0, "c", "bus"), arriveAt: T0 + 38 * H },
    ],
  } as unknown as TripBundle;
  const view: FamilyView = { ...familyViewOf(bundle), updatedAt: T0 };
  const fmt = (ms: number) => `${(ms - T0) / H}h`;

  it("shares route and first names of people still on the trip, nothing about money", () => {
    expect(familyViewSchema.parse(view)).toEqual(view);
    expect(view.travellers).toEqual(["Aman"]);
    expect(Object.keys(view)).not.toContain("expenses");
    expect(view.stops.map((s) => s.name)).toEqual(["Delhi", "Jaipur", "Udaipur"]);
  });

  it("says where the group is through the day", () => {
    const at = (h: number) => familyNow(view, T0 + h * H);
    expect(describeNow(view, familyNow(view, T0 - 48 * H), fmt).title).toBe("Trip starts in 2 days");
    expect(describeNow(view, at(8), fmt)).toEqual({
      title: "On the way to Jaipur",
      detail: "Left Delhi 6h by train, arriving about 11h.",
    });
    expect(describeNow(view, at(12), fmt)).toEqual({
      title: "In Jaipur",
      detail: "Leaves 30h by bus for Udaipur.",
    });
    expect(stopStatuses(view, at(12))).toEqual(["done", "here", "later"]);
    expect(describeNow(view, at(40), fmt).title).toBe("Reached Udaipur");
  });

  it("falls back to the trip dates when stops have no times", () => {
    const untimed = { ...view, stops: view.stops.map((s) => ({ ...s, arriveAt: null, departAt: null })) };
    expect(describeNow(untimed, familyNow(untimed, T0 + 30 * H), fmt).title).toBe("On the trip: day 2 of 3");
    expect(describeNow(untimed, familyNow(untimed, T0 + 100 * H), fmt).title).toBe("Trip finished");
  });

  it("compares views without the update time and makes long random tokens", () => {
    expect(familyFingerprint(view)).toBe(familyFingerprint({ ...view, updatedAt: T0 + 1 }));
    const a = newFamilyToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(newFamilyToken()).not.toBe(a);
  });
});

describe("booking links", () => {
  it("opens the right site with the route filled in", () => {
    expect(bookingLinks("flight", "Delhi", "Udaipur", "2026-12-05")[0]?.href).toBe(
      "https://www.google.com/travel/flights?q=Flights%20from%20Delhi%20to%20Udaipur%20on%202026-12-05",
    );
    expect(bookingLinks("bus", "Pushkar", "Udaipur City", null)[0]?.href).toBe(
      "https://www.redbus.in/bus-tickets/pushkar-to-udaipur-city",
    );
    expect(bookingLinks("train", "Delhi", "Jaipur", null).map((l) => l.label)).toEqual([
      "Trains on Google",
      "IRCTC",
    ]);
    expect(bookingLinks("car", "Ajmer", "Pushkar", null)[0]?.href).toContain("travelmode=driving");
  });
});
