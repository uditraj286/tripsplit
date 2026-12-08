import { analyse } from "@/lib/engine/analysis";
import { computeBalances, netMap } from "@/lib/engine/balances";
import { eligibilityIssues } from "@/lib/engine/eligibility";
import {
  orderStops,
  keyForIndex,
  keyForMove,
  legsOf,
  formatDuration,
  haversineKm,
  MODE_FACTS,
} from "@/lib/engine/route";
import { settle } from "@/lib/engine/settle";
import { atIst } from "@/lib/data/demoSeed";
import { tripSchema, memberSchema, stopSchema, expenseSchema } from "@/lib/domain/types";
import { scenario } from "../fixtures";

describe("the problem statement's sample scenario (golden test)", () => {
  const b = scenario();

  it("is valid data", () => {
    expect(() => tripSchema.parse(b.trip)).not.toThrow();
    b.members.forEach((m) => memberSchema.parse(m));
    b.stops.forEach((s) => stopSchema.parse(s));
    b.expenses.forEach((e) => expenseSchema.parse(e));
  });

  it("routes Delhi → Jaipur → Ajmer → Pushkar → Udaipur with a mode per leg", () => {
    const ordered = orderStops(b.stops);
    expect(ordered.map((s) => s.name)).toEqual(["Delhi", "Jaipur", "Ajmer", "Pushkar", "Udaipur"]);
    expect(legsOf(ordered).map((l) => `${l.from.name}→${l.to.name}:${l.mode}`)).toEqual([
      "Delhi→Jaipur:train",
      "Jaipur→Ajmer:car",
      "Ajmer→Pushkar:car",
      "Pushkar→Udaipur:bus",
    ]);
  });

  it("does not charge Neha for the Day 2 dinner or the Jaipur hotel", () => {
    const rows = computeBalances(b.members, b.expenses);
    expect(rows.get("guest_neha")?.consumed).toBe(30_000); // ₹300 = her quarter of the scooter
    for (const e of b.expenses) expect(eligibilityIssues(e, b.members)).toEqual([]);
  });

  it("settles everyone up in the minimum three payments, all to Aman", () => {
    const net = netMap(computeBalances(b.members, b.expenses));
    expect(Object.fromEntries(net)).toEqual({
      aman: 490_000,
      guest_riya: -170_000,
      guest_karan: -290_000,
      guest_neha: -30_000,
    });
    expect(settle(net)).toEqual([
      { from: "guest_karan", to: "aman", amount: 290_000 },
      { from: "guest_riya", to: "aman", amount: 170_000 },
      { from: "guest_neha", to: "aman", amount: 30_000 },
    ]);
  });

  it("produces the end-of-trip analysis", () => {
    const a = analyse(b);
    expect(a.total).toBe(1_260_000);
    expect(a.byCategory.find((c) => c.category === "stay")?.total).toBe(900_000);
    expect(a.byDay.map((d) => d.total)).toEqual([900_000, 240_000, 0, 120_000, 0, 0]);
    expect(a.peakDay?.day).toBe(1);
    expect(a.topSpender?.uid).toBe("aman");
    expect(a.byStop.find((s) => s.name === "Jaipur")?.total).toBe(1_140_000);
    expect(a.settlement).toHaveLength(3);
    expect(a.naiveTransfers).toBe(7); // every "who owes whom" pair before simplification
    expect(a.byPersonCategory.get("guest_neha")?.get("transport")).toBe(30_000);
  });

  it("the richer demo trip is consistent too", () => {
    const rich = scenario(true);
    const a = analyse(rich);
    expect(a.people.reduce((s, p) => s + p.net, 0)).toBe(0);
    expect(a.people.reduce((s, p) => s + p.consumed, 0)).toBe(a.total);
    for (const e of rich.expenses) expect(eligibilityIssues(e, rich.members)).toEqual([]);
    expect(a.settlement.length).toBeLessThanOrEqual(3);
  });

  it("an expense outside the trip dates or at an unknown stop is still counted", () => {
    const odd = scenario();
    odd.expenses.push({
      ...odd.expenses[1]!,
      id: "x",
      occurredAt: atIst("2020-01-01", "10:00"),
      stopId: "gone",
    });
    const a = analyse(odd);
    expect(a.total).toBe(1_500_000);
    expect(a.byStop.at(-1)).toMatchObject({ stopId: null, total: 240_000 });
  });
});

describe("route editing", () => {
  const ordered = orderStops(scenario().stops);

  it("inserts a stop anywhere by writing a single new key", () => {
    const positions = Array.from({ length: ordered.length + 1 }, (_, i) => i);
    for (const i of positions) {
      const key = keyForIndex(ordered, i);
      const next = orderStops([...ordered, { ...ordered[0]!, id: "new", orderKey: key }]);
      expect(next.findIndex((s) => s.id === "new")).toBe(i);
    }
    expect(keyForIndex([], 0)).toBeTruthy();
  });

  it("moves a stop to a new position", () => {
    const key = keyForMove(ordered, 4, 1); // Udaipur to second place
    const moved = orderStops(ordered.map((s, i) => (i === 4 ? { ...s, orderKey: key } : s)));
    expect(moved.map((s) => s.name)).toEqual(["Delhi", "Udaipur", "Jaipur", "Ajmer", "Pushkar"]);
  });

  it("two people inserting at the same spot never lose a stop", () => {
    const key = keyForIndex(ordered, 2);
    const both = orderStops([
      ...ordered,
      { ...ordered[0]!, id: "zz", orderKey: key },
      { ...ordered[0]!, id: "aa", orderKey: key },
    ]);
    expect(both.map((s) => s.id).slice(2, 4)).toEqual(["aa", "zz"]);
    // And a third insert between the duplicates still lands after them.
    const k3 = keyForIndex(both, 3);
    expect(k3 > key).toBe(true);
  });

  it("estimates distance, time and CO₂ per leg, and copes with unknown places", () => {
    const legs = legsOf(ordered);
    expect(legs[0]!.km).toBeGreaterThan(250);
    expect(legs[0]!.minutes).toBeGreaterThan(200);
    expect(legs[0]!.co2Kg).toBeGreaterThan(0);
    const unknown = legsOf([ordered[0]!, { ...ordered[1]!, lat: null, lon: null }]);
    expect(unknown[0]).toMatchObject({ km: null, minutes: null, co2Kg: null });
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(120)).toBe("2 h");
    expect(formatDuration(200)).toBe("3 h 20 min");
    expect(Math.round(haversineKm(0, 0, 0, 1))).toBe(111);
    expect(MODE_FACTS.walk.co2PerKm).toBe(0);
  });
});
