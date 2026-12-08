import { describe, expect, it } from "vitest";
import type { PriceObs } from "@/lib/domain/types";
import {
  bandFor,
  bestNow,
  bookingAdvice,
  changeOf,
  dealVerdict,
  saneObs,
  siteSeries,
  spread,
  targetHit,
  trend,
} from "@/lib/engine/deals";

const H = 3_600_000;
const NOW = Date.parse("2026-12-08T06:00:00Z");
const obs = (over: Partial<PriceObs> = {}): PriceObs => ({
  id: Math.random().toString(36).slice(2),
  legKey: "a>b",
  source: "redBus",
  mode: "bus",
  perPerson: 65_000,
  at: NOW - H,
  by: "seen",
  ...over,
});

describe("price sanity", () => {
  it("drops fares far outside our estimate and counts them", () => {
    const band = bandFor(60_000);
    const { kept, ignored } = saneObs(
      [obs({ perPerson: 50_000 }), obs({ perPerson: 1_000 }), obs({ perPerson: 900_000 })],
      band,
    );
    expect(kept.map((o) => o.perPerson)).toEqual([50_000]);
    expect(ignored).toBe(2);
  });

  it("keeps any positive fare when there is no estimate", () => {
    expect(saneObs([obs({ perPerson: 5 })], null).kept).toHaveLength(1);
  });
});

describe("best deal now", () => {
  it("keeps the cheapest fresh fare per source, cheapest first", () => {
    const best = bestNow(
      [
        obs({ source: "redBus", perPerson: 70_000 }),
        obs({ source: "redbus", perPerson: 64_000 }),
        obs({ source: "AbhiBus", perPerson: 66_000 }),
        obs({ source: "MakeMyTrip", perPerson: 40_000, at: NOW - 49 * H }),
      ],
      NOW,
    );
    expect(best.map((o) => [o.source, o.perPerson])).toEqual([
      ["redbus", 64_000],
      ["AbhiBus", 66_000],
    ]);
  });
});

describe("deal verdict", () => {
  const history = [60_000, 64_000, 70_000, 72_000, 80_000].map((p) => obs({ perPerson: p }));

  it("compares with the group's last 30 days of prices", () => {
    expect(dealVerdict(60_000, history, null, NOW).verdict).toBe("good");
    expect(dealVerdict(70_000, history, null, NOW)).toEqual({ verdict: "fair", usual: 70_000 });
    expect(dealVerdict(80_000, history, null, NOW).verdict).toBe("high");
  });

  it("falls back to the middle of the estimate with few prices", () => {
    const band = bandFor(60_000);
    expect(dealVerdict(50_000, [], band, NOW).verdict).toBe("good");
    expect(dealVerdict(63_000, [], band, NOW).verdict).toBe("fair");
    expect(dealVerdict(90_000, [], band, NOW).verdict).toBe("high");
    expect(dealVerdict(90_000, [], null, NOW)).toEqual({ verdict: "fair", usual: null });
  });
});

describe("trend", () => {
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  it("takes the lowest fare per day and says how it moved", () => {
    const t = trend(
      [
        obs({ perPerson: 70_000, at: Date.parse("2026-12-05T10:00:00Z") }),
        obs({ perPerson: 68_000, at: Date.parse("2026-12-05T12:00:00Z") }),
        obs({ perPerson: 62_560, at: Date.parse("2026-12-07T10:00:00Z") }),
      ],
      day,
      (d) => d,
    );
    expect(t.points).toEqual([
      { day: "2026-12-05", low: 68_000 },
      { day: "2026-12-07", low: 62_560 },
    ]);
    expect(t.summary).toBe("Down 8% since 2026-12-05.");
  });

  it("says so when there is not enough to show", () => {
    expect(trend([obs()], day, (d) => d).summary).toMatch(/Not enough/);
  });
});

describe("when to book", () => {
  it("knows the train, flight, bus and cab rules", () => {
    expect(bookingAdvice("train", "2026-12-08", "2027-03-01")?.act).toBe("wait");
    expect(bookingAdvice("train", "2026-12-08", "2026-12-09")?.text).toMatch(/Tatkal/);
    expect(bookingAdvice("flight", "2026-12-08", "2026-12-15")?.act).toBe("now");
    expect(bookingAdvice("flight", "2026-12-08", "2027-01-30")?.act).toBe("wait");
    // 16 Dec 2026 is a Wednesday, 18 Dec a Friday.
    expect(bookingAdvice("bus", "2026-12-08", "2026-12-16")?.act).toBe("wait");
    expect(bookingAdvice("bus", "2026-12-08", "2026-12-18")?.act).toBe("now");
    expect(bookingAdvice("car", "2026-12-08", "2026-12-18")?.act).toBe("day");
    expect(bookingAdvice("train", "2026-12-08", null)).toBeNull();
    expect(bookingAdvice("train", "2026-12-08", "2026-12-01")).toBeNull();
  });
});

describe("price alert", () => {
  it("fires on the newest fresh fare at or under the target for that leg", () => {
    const target = { id: "t", legKey: "a>b", kind: "target" as const, perPerson: 65_000, at: NOW - 10 * H };
    const list = [
      obs({ perPerson: 64_000, at: NOW - 3 * H }),
      obs({ perPerson: 65_000, at: NOW - H }),
      obs({ perPerson: 50_000, legKey: "x>y" }),
      obs({ perPerson: 70_000 }),
    ];
    expect(targetHit(list, target, NOW)?.perPerson).toBe(65_000);
    expect(targetHit(list, null, NOW)).toBeNull();
  });
});

describe("live tracker maths", () => {
  it("says how the newest fare moved against the one before", () => {
    expect(changeOf([65_000, 60_000])).toEqual({ delta: -5_000, pct: -7.7 });
    expect(changeOf([60_000])).toBeNull();
  });

  it("charts one site's fares inside the range, oldest first", () => {
    const list = [
      obs({ source: "redBus", perPerson: 70_000, at: NOW - 3 * 24 * H }),
      obs({ source: "redbus", perPerson: 66_000, at: NOW - 2 * H }),
      obs({ source: "AbhiBus", perPerson: 50_000, at: NOW - H }),
      obs({ source: "redBus", perPerson: 64_000, at: NOW - H }),
    ];
    expect(siteSeries(list, "redBus", "1d", NOW).map((p) => p.v)).toEqual([66_000, 64_000]);
    expect(siteSeries(list, "redBus", "1w", NOW)).toHaveLength(3);
    expect(spread([3, 1, 2])).toEqual({ low: 1, high: 3, count: 3 });
    expect(spread([])).toBeNull();
  });
});
