import { describe, expect, it } from "vitest";
import {
  bestNow,
  bookingAdvice,
  changeOf,
  dealVerdict,
  spread,
  targetHit,
  trend,
  FRESH_MS,
} from "@/lib/engine/deals";
import { zeroSumGroups, settle } from "@/lib/engine/settle";
import { checkSplit } from "@/lib/engine/split";
import type { PriceObs } from "@/lib/domain/types";

const NOW = Date.parse("2026-12-08T12:00:00Z");
const fare = (over: Partial<PriceObs>): PriceObs => ({
  id: Math.random().toString(36).slice(2),
  legKey: "a>b",
  source: "IRCTC",
  mode: "train",
  perPerson: 100_000,
  at: NOW - 1000,
  by: "seen",
  ...over,
});

describe("fares: edge cases", () => {
  it("keeps the cheapest fresh fare per site, newest on a tie, and drops stale or future ones", () => {
    const old = fare({ source: "irctc", at: NOW - FRESH_MS - 1 });
    const future = fare({ source: "Ixigo", at: NOW + 2 * 3600_000 });
    const a = fare({ source: "IRCTC", perPerson: 90_000, at: NOW - 5000 });
    const b = fare({ source: "irctc", perPerson: 90_000, at: NOW - 100 });
    const c = fare({ source: "irctc", perPerson: 95_000 });
    const d = fare({ source: "Confirmtkt", perPerson: 90_000, at: NOW - 9000 });
    const best = bestNow([old, future, a, b, c, d], NOW);
    expect(best.map((o) => o.id)).toEqual([b.id, d.id]);
  });

  it("describes the trend: too little data, flat, up and down", () => {
    const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    const label = (d: string) => d;
    expect(trend([], day, label).summary).toBe("Not enough prices yet to show a trend.");
    const d1 = Date.parse("2026-12-01T10:00:00Z");
    const d2 = Date.parse("2026-12-05T10:00:00Z");
    expect(trend([fare({ at: d1 }), fare({ at: d2 })], day, label).summary).toBe(
      "About the same since 2026-12-01.",
    );
    expect(trend([fare({ at: d1 }), fare({ at: d2, perPerson: 120_000 })], day, label).summary).toBe(
      "Up 20% since 2026-12-01.",
    );
    expect(
      trend(
        [fare({ at: d1 }), fare({ at: d1, perPerson: 50_000 }), fare({ at: d2, perPerson: 40_000 })],
        day,
        label,
      ).summary,
    ).toBe("Down 20% since 2026-12-01.");
  });

  it("gives no advice for past dates or ways of travel with nothing to book", () => {
    expect(bookingAdvice("train", "2026-12-08", "2026-12-01")).toBeNull();
    expect(bookingAdvice("walk", "2026-12-08", "2026-12-10")).toBeNull();
    expect(bookingAdvice("bus", "2026-12-08", "2026-12-09")?.act).toBe("now");
    expect(bookingAdvice("train", "2026-12-08", "2026-12-20")?.act).toBe("now");
    expect(bookingAdvice("bike", "2026-12-08", "2026-12-20")?.act).toBe("day");
  });

  it("finds only fresh fares under the alert for that leg", () => {
    const target = { id: "t", legKey: "a>b", kind: "target" as const, perPerson: 80_000, at: NOW };
    expect(targetHit([fare({ perPerson: 70_000 })], null, NOW)).toBeNull();
    expect(
      targetHit([fare({ perPerson: 90_000 }), fare({ legKey: "x>y", perPerson: 1 })], target, NOW),
    ).toBeNull();
    const newer = fare({ perPerson: 79_000, at: NOW - 10 });
    expect(targetHit([fare({ perPerson: 70_000, at: NOW - 999 }), newer], target, NOW)?.id).toBe(newer.id);
  });

  it("handles empty series", () => {
    expect(changeOf([])).toBeNull();
    expect(spread([])).toBeNull();
    expect(dealVerdict(100, [], null, NOW)).toBeDefined();
  });
});

describe("settle and split: edge cases", () => {
  it("returns no transfers when everyone is square", () => {
    expect(
      settle(
        new Map([
          ["a", 0],
          ["b", 0],
        ]),
      ),
    ).toEqual([]);
  });

  it("splits balances into the most independent groups", () => {
    expect(zeroSumGroups([100, -100, 50, -50])).toHaveLength(2);
    expect(zeroSumGroups([30, -10, -20])).toHaveLength(1);
  });

  it("treats missing exact amounts or weights as zero", () => {
    expect(checkSplit({ type: "exact", participants: ["a", "b"], amounts: { a: 100 } }, 100).ok).toBe(true);
    expect(checkSplit({ type: "shares", participants: ["a", "b"], weights: { a: 1 } }, 100).ok).toBe(true);
  });
});
