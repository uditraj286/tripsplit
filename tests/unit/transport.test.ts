import { describe, expect, it } from "vitest";
import type { Member } from "@/lib/domain/types";
import { MODE_FACTS, type Leg } from "@/lib/engine/route";
import { bestSwaps, compareModes, travellersOn } from "@/lib/engine/transport";

/** A leg whose straight-line distance is `straight` km, travelled by `mode`. */
function leg(mode: Leg["mode"], straight: number, departAt: number | null = 1000): Leg {
  const km = Math.round(straight * MODE_FACTS[mode].detour);
  return {
    from: { id: "a", name: "Jaipur", lat: 0, lon: 0, departAt },
    to: { id: "b", name: "Udaipur", lat: 0, lon: 0, arriveAt: null },
    mode,
    km,
    minutes: Math.round((km / MODE_FACTS[mode].kmh) * 60),
    co2Kg: 0,
  };
}

const member = (from: number, to: number | null = null): Pick<Member, "intervals"> => ({
  intervals: [{ from, to }],
});

describe("compareModes", () => {
  it("prices a 250 km car trip for four against the train", () => {
    const options = compareModes(leg("car", 200), 4, "INR");
    const car = options.find((o) => o.mode === "car");
    const train = options.find((o) => o.mode === "train");
    // Car: 260 km × ₹13 for one car. Train: 250 km × ₹1.5 × 4 people.
    expect(car).toMatchObject({ km: 260, cost: 338_000, minutes: 284 });
    expect(train).toMatchObject({ km: 250, cost: 150_000, minutes: 280 });
  });

  it("only offers modes that suit the distance", () => {
    const short = compareModes(leg("car", 3), 2, "INR").map((o) => o.mode);
    expect(short).toContain("walk");
    expect(short).not.toContain("flight");
    expect(short).not.toContain("train");
    const long = compareModes(leg("train", 900), 2, "INR").map((o) => o.mode);
    expect(long).toContain("flight");
    expect(long).not.toContain("walk");
    expect(long).not.toContain("metro");
    expect(long).not.toContain("ferry");
    expect(compareModes(leg("ferry", 20), 2, "INR").map((o) => o.mode)).toContain("ferry");
  });

  it("splits a car between up to four people and never invents foreign prices", () => {
    const one = compareModes(leg("car", 100), 1, "INR").find((o) => o.mode === "car");
    const five = compareModes(leg("car", 100), 5, "INR").find((o) => o.mode === "car");
    expect(five?.cost).toBe((one?.cost ?? 0) * 2);
    expect(compareModes(leg("car", 100), 4, "EUR").every((o) => o.cost === null)).toBe(true);
    expect(compareModes({ ...leg("car", 100), km: null }, 4, "INR")).toEqual([]);
  });
});

describe("bestSwaps", () => {
  it("suggests the train instead of a car for a group", () => {
    const { cheaper } = bestSwaps(leg("car", 110), 3, "INR");
    expect(cheaper?.option.mode).toBe("train");
    expect(cheaper?.saves).toBeGreaterThan(100_000);
  });

  it("suggests a flight for a very long bus ride, but no cheaper option for a cheap mode", () => {
    const { cheaper, faster } = bestSwaps(leg("bus", 1200), 2, "INR");
    expect(faster?.option.mode).toBe("flight");
    expect(faster?.savesMinutes).toBeGreaterThan(600);
    expect(bestSwaps(leg("train", 200), 4, "INR").cheaper).toBeNull();
    expect(cheaper === null || (cheaper.saves ?? 0) > 0).toBe(true);
  });

  it("still suggests faster options without prices", () => {
    const swaps = bestSwaps(leg("bus", 1200), 2, "USD");
    expect(swaps.cheaper).toBeNull();
    expect(swaps.faster?.saves).toBeNull();
    expect(bestSwaps({ ...leg("car", 50), km: null }, 2, "INR")).toEqual({ cheaper: null, faster: null });
  });
});

describe("travellersOn", () => {
  it("counts the people on the trip when the leg leaves", () => {
    const members = [member(0), member(0, 500), member(2000)];
    expect(travellersOn(leg("car", 50, 1000), members)).toBe(1);
    expect(travellersOn(leg("car", 50, 100), members)).toBe(2);
    expect(travellersOn(leg("car", 50, null), members)).toBe(2);
    expect(travellersOn(leg("car", 50, 1000), [])).toBe(1);
  });
});
