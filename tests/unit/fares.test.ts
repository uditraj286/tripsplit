import { describe, expect, it } from "vitest";
import type { Leg } from "@/lib/engine/route";
import { cabFares, compareAndBook, travellerIds } from "@/lib/engine/fares";
import { rideLinks, sourcesFor } from "@/lib/booking";
import { bookingSeed, rememberBooking, takeBooking, type Booked } from "@/components/route/useBookedPrompt";

const leg = (over: Partial<Leg> = {}): Leg => ({
  from: { id: "a", name: "Jaipur", lat: 26.9124, lon: 75.7873, departAt: null },
  to: { id: "b", name: "Udaipur", lat: 24.5854, lon: 73.7125, arriveAt: null },
  mode: "bus",
  km: 395,
  minutes: 420,
  co2Kg: 10,
  ...over,
});

describe("cab fares", () => {
  it("prices each cab for the group as a range, with enough vehicles for everyone", () => {
    const f = cabFares(12, 30, 4, "INR");
    const kinds = f.map((c) => c.kind);
    expect(kinds).toContain("auto");
    expect(kinds).not.toContain("bikeTaxi");
    const auto = f.find((c) => c.kind === "auto");
    expect(auto?.vehicles).toBe(2);
    const suv = f.find((c) => c.kind === "suv");
    expect(suv?.vehicles).toBe(1);
    for (const c of f) {
      expect(c.low).toBeLessThan(c.high);
      expect(c.perPersonHigh).toBeLessThanOrEqual(c.high);
    }
    expect(f.map((c) => c.low)).toEqual([...f.map((c) => c.low)].sort((a, b) => a - b));
  });

  it("charges at least the minimum fare and uses outstation rates on long rides", () => {
    const short = cabFares(1, 3, 1, "INR").find((c) => c.kind === "sedan");
    expect(short?.low).toBeGreaterThanOrEqual(Math.round((12_000 * 0.85) / 1000) * 1000);
    const long = cabFares(300, 360, 2, "INR");
    expect(long.map((c) => c.kind)).toEqual(["mini", "sedan", "suv"]);
  });

  it("never guesses foreign prices", () => {
    expect(cabFares(10, 20, 2, "USD")).toEqual([]);
  });
});

describe("compare and book", () => {
  it("lists the planned way first and marks the cheapest and fastest", () => {
    const { rows, cabs } = compareAndBook(leg(), 4, "INR", "2026-12-20");
    expect(rows[0]?.mode).toBe("bus");
    expect(rows[0]?.badges).toContain("planned");
    expect(rows.filter((r) => r.badges.includes("cheapest"))).toHaveLength(1);
    expect(rows.find((r) => r.badges.includes("fastest"))?.mode).toBe("flight");
    expect(rows.some((r) => r.mode === "walk")).toBe(false);
    expect(rows.find((r) => r.mode === "train")?.sources.map((s) => s.label)).toContain("IRCTC");
    expect(cabs).toEqual([]);
  });

  it("adds cab apps for short road legs and car legs", () => {
    const city = compareAndBook(leg({ km: 15, mode: "car" }), 2, "INR", null);
    expect(city.cabs.length).toBeGreaterThan(0);
    expect(city.cabLinks.map((l) => l.label)).toEqual(["Uber", "Ola", "Rapido"]);
    expect(city.rows.some((r) => r.mode === "metro")).toBe(false);
    const mini = city.cabs.find((c) => c.kind === "mini");
    const car = city.rows.find((r) => r.mode === "car");
    expect(car?.cost).toBe(Math.round(((mini?.low ?? 0) + (mini?.high ?? 0)) / 2 / 1000) * 1000);
  });

  it("shows no prices for trips in other currencies", () => {
    const { rows } = compareAndBook(leg(), 4, "EUR", null);
    expect(rows.every((r) => r.cost === null && r.perPerson === null)).toBe(true);
  });
});

describe("booking links", () => {
  it("cab links carry only the two map points", () => {
    const [uber, ola, rapido] = rideLinks(leg().from, leg().to);
    expect(uber?.href).toContain("pickup%5Blatitude%5D=26.91240");
    expect(ola?.href).toContain("drop_lng=73.71250");
    expect(`${uber?.href}${ola?.href}`).not.toMatch(/Jaipur|Udaipur/);
    expect(rapido?.href).toBeNull();
    expect(rideLinks({ lat: null, lon: null }, leg().to).map((l) => l.label)).toEqual(["Rapido"]);
  });

  it("offers more than one site for trains, buses and flights", () => {
    expect(sourcesFor("flight", "Delhi", "Goa", null).map((s) => s.label)).toEqual([
      "Google Flights",
      "Skyscanner",
      "MakeMyTrip",
    ]);
    expect(sourcesFor("bus", "Pushkar", "Udaipur", null).map((s) => s.label)).toEqual(["redBus", "AbhiBus"]);
  });
});

describe("booked it? log it", () => {
  class Mem implements Storage {
    private m = new Map<string, string>();
    get length() {
      return this.m.size;
    }
    clear() {
      this.m.clear();
    }
    getItem(k: string) {
      return this.m.get(k) ?? null;
    }
    key(i: number) {
      return [...this.m.keys()][i] ?? null;
    }
    removeItem(k: string) {
      this.m.delete(k);
    }
    setItem(k: string, v: string) {
      this.m.set(k, v);
    }
  }
  const booked: Booked = {
    tripId: "t1",
    legKey: "a>b",
    title: "Bus Jaipur → Udaipur (redBus)",
    what: "the bus Jaipur → Udaipur",
    amount: 180_000,
    stopId: "b",
    participants: ["u1", "u2"],
  };

  it("asks once per leg, only on the same trip", () => {
    const s = new Mem();
    rememberBooking(booked, s);
    expect(takeBooking("other", s)).toBeNull();
    expect(takeBooking("t1", s)).toEqual(booked);
    expect(takeBooking("t1", s)).toBeNull();
    rememberBooking(booked, s);
    expect(takeBooking("t1", s)).toBeNull();
  });

  it("fills in a transport expense at the destination for the people on the leg", () => {
    expect(bookingSeed(booked, 5)).toMatchObject({
      title: "Bus Jaipur → Udaipur (redBus)",
      category: "transport",
      amount: 180_000,
      stopId: "b",
      participants: ["u1", "u2"],
      occurredAt: 5,
      fixed: true,
    });
    expect(bookingSeed({ ...booked, amount: null }, 5)).not.toHaveProperty("amount");
  });

  it("counts only the people on the trip when the leg leaves", () => {
    const members = [
      { uid: "u1", intervals: [{ from: 0, to: null }] },
      { uid: "u2", intervals: [{ from: 0, to: 100 }] },
    ];
    expect(travellerIds(leg({ from: { ...leg().from, departAt: 500 } }), members)).toEqual(["u1"]);
  });
});
