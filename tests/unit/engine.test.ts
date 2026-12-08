import fc from "fast-check";
import { allocate, hash } from "@/lib/engine/allocate";
import { checkSplit, sharesOf } from "@/lib/engine/split";
import { settle, zeroSumGroups, greedy, EXACT_LIMIT } from "@/lib/engine/settle";
import { computeBalances, explainBalance, netMap } from "@/lib/engine/balances";
import {
  defaultParticipants,
  eligibilityIssues,
  isActiveAt,
  isCurrent,
  joinedAt,
  leftAt,
  markLeft,
  markRejoined,
} from "@/lib/engine/eligibility";
import { toBase } from "@/lib/engine/fx";
import { formatCompact, formatMoney, parseAmount, toInput } from "@/lib/engine/money";
import { dateRange, dayKey, dayNumber, daysBetween } from "@/lib/engine/time";
import { expense, member } from "../fixtures";

const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

describe("allocate", () => {
  it("splits ₹100 three ways into 33.34 + 33.33 + 33.33 exactly", () => {
    const out = allocate(10_000, [
      ["a", 1],
      ["b", 1],
      ["c", 1],
    ]);
    expect(sum(out)).toBe(10_000);
    expect([...out.values()].sort()).toEqual([3333, 3333, 3334]);
  });

  it("is exact, fair within one paisa and deterministic for any input", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000 }),
        fc
          .array(fc.integer({ min: 0, max: 1000 }), { minLength: 1, maxLength: 12 })
          .filter((w) => w.some((x) => x > 0)),
        fc.string(),
        (total, ws, seed) => {
          const weights = ws.map((w, i) => [`p${i}`, w] as const);
          const out = allocate(total, weights, seed);
          const W = ws.reduce((a, b) => a + b, 0);
          expect(sum(out)).toBe(total);
          for (const [k, w] of weights) {
            const exact = (total * w) / W;
            expect(Math.abs((out.get(k) ?? 0) - exact)).toBeLessThan(1 + 1e-9);
          }
          expect(allocate(total, weights, seed)).toEqual(out);
        },
      ),
    );
  });

  it("spreads the odd paisa across different people for different expenses", () => {
    const winners = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const out = allocate(
        100,
        [
          ["a", 1],
          ["b", 1],
          ["c", 1],
        ],
        `exp${i}`,
      );
      for (const [k, v] of out) if (v === 34) winners.add(k);
    }
    expect(winners.size).toBe(3);
  });

  it("rejects bad input", () => {
    expect(() => allocate(-1, [["a", 1]])).toThrow();
    expect(() => allocate(1.5, [["a", 1]])).toThrow();
    expect(() => allocate(10, [])).toThrow();
    expect(() => allocate(10, [["a", 0]])).toThrow();
    expect(() =>
      allocate(10, [
        ["a", -1],
        ["b", 2],
      ]),
    ).toThrow();
    expect(() =>
      allocate(10, [
        ["a", 1],
        ["a", 1],
      ]),
    ).toThrow();
    expect(hash("x")).toBe(hash("x"));
  });
});

describe("splits", () => {
  it("equal, exact, shares and percent all add up to the total", () => {
    const base = { id: "e1", baseAmount: 100_001 };
    const parts = ["a", "b", "c"];
    expect(sum(sharesOf({ ...base, split: { type: "equal", participants: parts } }))).toBe(100_001);
    expect(
      sharesOf({
        ...base,
        split: { type: "exact", participants: parts, amounts: { a: 50_000, b: 50_001, c: 0 } },
      }),
    ).toEqual(
      new Map([
        ["a", 50_000],
        ["b", 50_001],
      ]),
    );
    expect(
      sum(
        sharesOf({ ...base, split: { type: "shares", participants: parts, weights: { a: 2, b: 1, c: 1 } } }),
      ),
    ).toBe(100_001);
    expect(
      sum(
        sharesOf({
          ...base,
          split: { type: "percent", participants: parts, weights: { a: 5000, b: 2500, c: 2500 } },
        }),
      ),
    ).toBe(100_001);
  });

  it("explains invalid splits in plain words", () => {
    expect(checkSplit({ type: "equal", participants: ["a", "a"] }, 100)).toMatchObject({
      ok: false,
      reason: "Someone is listed twice.",
    });
    expect(checkSplit({ type: "equal", participants: [] }, 100).ok).toBe(false);
    expect(
      checkSplit({ type: "exact", participants: ["a", "b"], amounts: { a: 40, b: 50 } }, 100),
    ).toMatchObject({ ok: false, gap: 10 });
    expect(checkSplit({ type: "exact", participants: ["a"], amounts: { a: 140 } }, 100)).toMatchObject({
      reason: "The amounts add up to more than the total.",
    });
    expect(checkSplit({ type: "percent", participants: ["a"], weights: { a: 9000 } }, 100)).toMatchObject({
      gap: 1000,
    });
    expect(checkSplit({ type: "shares", participants: ["a"], weights: { a: 0 } }, 100).ok).toBe(false);
    expect(checkSplit({ type: "exact", participants: ["a", "b"], amounts: { a: 60, b: 40 } }, 100)).toEqual({
      ok: true,
    });
  });
});

describe("late joiners and early leavers", () => {
  const riya = member("riya", 0);
  const neha = member("neha", 300);
  const karan = member("karan", 0, 500);

  it("knows who was on the trip at any moment", () => {
    expect(isActiveAt(neha, 299)).toBe(false);
    expect(isActiveAt(neha, 300)).toBe(true);
    expect(isActiveAt(karan, 499)).toBe(true);
    expect(isActiveAt(karan, 500)).toBe(false);
    expect(defaultParticipants([riya, neha, karan], 100)).toEqual(["riya", "karan"]);
    expect(defaultParticipants([riya, neha, karan], 600)).toEqual(["riya", "neha"]);
    expect(isCurrent(karan)).toBe(false);
    expect(joinedAt(neha)).toBe(300);
    expect(leftAt(karan)).toBe(500);
  });

  it("leaving and rejoining keep a clean history", () => {
    const left = markLeft([{ from: 0, to: null }], 100);
    expect(left).toEqual([{ from: 0, to: 100 }]);
    const back = markRejoined(left, 200);
    expect(back).toEqual([
      { from: 0, to: 100 },
      { from: 200, to: null },
    ]);
    expect(isActiveAt({ intervals: back }, 150)).toBe(false);
    expect(() => markLeft(left, 300)).toThrow();
    expect(() => markLeft([{ from: 50, to: null }], 10)).toThrow();
    expect(() => markRejoined([{ from: 0, to: null }], 10)).toThrow();
    expect(() => markRejoined(left, 50)).toThrow();
  });

  it("flags people charged outside their time on the trip, unless fixed or admin-included", () => {
    const e = expense({
      id: "e",
      amount: 300,
      paidBy: "riya",
      occurredAt: 100,
      split: { type: "equal", participants: ["riya", "neha", "ghost"] },
    });
    expect(eligibilityIssues(e, [riya, neha])).toEqual([
      { expenseId: "e", uid: "neha", kind: "before-join" },
      { expenseId: "e", uid: "ghost", kind: "not-member" },
    ]);
    const late = expense({
      amount: 300,
      paidBy: "riya",
      occurredAt: 900,
      split: { type: "equal", participants: ["karan"] },
    });
    expect(eligibilityIssues(late, [karan])[0]?.kind).toBe("after-leave");
    expect(eligibilityIssues({ ...e, fixed: true }, [riya, neha])).toEqual([]);
    expect(eligibilityIssues({ ...e, adminIncluded: ["neha", "ghost"] }, [riya, neha])).toEqual([]);
  });
});

describe("balances", () => {
  it("the payer's own share is not owed to themselves, and balances sum to zero", () => {
    const e = expense({ amount: 300, paidBy: "a", split: { type: "equal", participants: ["a", "b", "c"] } });
    const rows = computeBalances([member("a"), member("b"), member("c")], [e]);
    expect(rows.get("a")?.net).toBe(200);
    expect(rows.get("b")?.net).toBe(-100);
    expect(sum(netMap(rows))).toBe(0);
  });

  it("splitting among some people affects only them", () => {
    const e = expense({ amount: 500, paidBy: "a", split: { type: "equal", participants: ["a", "b"] } });
    const rows = computeBalances([member("a"), member("b"), member("c")], [e]);
    expect(rows.get("c")).toMatchObject({ paid: 0, consumed: 0, net: 0 });
  });

  it("payments and the as-of time shift balances", () => {
    const e = expense({
      amount: 300,
      paidBy: "a",
      occurredAt: 10,
      split: { type: "equal", participants: ["a", "b", "c"] },
    });
    const pay = { id: "p", from: "b", to: "a", amount: 100, at: 20, method: "upi" as const, createdBy: "b" };
    const rows = computeBalances([member("a")], [e], [pay]);
    expect(rows.get("b")?.net).toBe(0);
    expect(rows.get("a")?.net).toBe(100);
    expect(computeBalances([], [e], [pay], 15).get("b")?.net).toBe(-100);
    expect(computeBalances([], [e], [pay], 5).size).toBe(0);
    const lines = explainBalance("b", [e], [pay]);
    expect(lines.map((l) => l.delta)).toEqual([-100, 100]);
    expect(explainBalance("a", [e], [pay]).at(-1)?.title).toBe("Settle-up received");
    expect(explainBalance("zz", [e])).toEqual([]);
  });

  it("balances always sum to zero for random expense sets", () => {
    const people = ["a", "b", "c", "d", "e"];
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            amount: fc.integer({ min: 1, max: 5_000_000 }),
            payer: fc.constantFrom(...people),
            parts: fc.subarray(people, { minLength: 1 }),
          }),
          { maxLength: 25 },
        ),
        (rows) => {
          const exps = rows.map((r, i) =>
            expense({
              id: `e${i}`,
              amount: r.amount,
              paidBy: r.payer,
              split: { type: "equal", participants: r.parts },
            }),
          );
          const net = netMap(
            computeBalances(
              people.map((p) => member(p)),
              exps,
            ),
          );
          expect(sum(net)).toBe(0);
          const transfers = settle(net);
          const after = new Map(net);
          for (const t of transfers) {
            after.set(t.from, (after.get(t.from) ?? 0) + t.amount);
            after.set(t.to, (after.get(t.to) ?? 0) - t.amount);
            expect(t.amount).toBeGreaterThan(0);
          }
          for (const v of after.values()) expect(v).toBe(0);
        },
      ),
    );
  });
});

/** Brute force: the most disjoint zero-sum groups over all set partitions. */
function bruteMaxGroups(values: number[]): number {
  let best = 0;
  const assign = (i: number, groups: number[]) => {
    if (i === values.length) {
      if (groups.every((g) => g === 0)) best = Math.max(best, groups.length);
      return;
    }
    for (let g = 0; g < groups.length; g++) {
      groups[g] = (groups[g] ?? 0) + (values[i] ?? 0);
      assign(i + 1, groups);
      groups[g] = (groups[g] ?? 0) - (values[i] ?? 0);
    }
    assign(i + 1, [...groups, values[i] ?? 0]);
  };
  assign(0, []);
  return best;
}

describe("settlement", () => {
  it("cancels circular debts A→B→C→A to nothing", () => {
    expect(
      settle(
        new Map([
          ["a", 0],
          ["b", 0],
          ["c", 0],
        ]),
      ),
    ).toEqual([]);
    const exps = [
      expense({ amount: 100, paidBy: "b", split: { type: "equal", participants: ["a"] } }),
      expense({ amount: 100, paidBy: "c", split: { type: "equal", participants: ["b"] } }),
      expense({ amount: 100, paidBy: "a", split: { type: "equal", participants: ["c"] } }),
    ];
    expect(settle(netMap(computeBalances([], exps)))).toEqual([]);
  });

  it("finds independent sub-groups (2 payments, where greedy alone needs 3)", () => {
    const net = new Map([
      ["a", 500],
      ["b", -500],
      ["c", 300],
      ["d", -700],
      ["e", 400],
    ]);
    // {a,b} settle alone; {c,d,e} need 2 → 3 payments total, the minimum (5 people − 2 groups).
    const out = settle(net);
    expect(out).toHaveLength(3);
    expect(out).toContainEqual({ from: "b", to: "a", amount: 500 });
    const tricky = new Map([
      ["a", 6],
      ["b", 4],
      ["c", -5],
      ["d", -5],
    ]);
    expect(greedy([...tricky.entries()]).length).toBe(3);
    expect(
      settle(
        new Map([
          ["a", 3],
          ["b", 3],
          ["c", -3],
          ["d", -3],
        ]),
      ),
    ).toHaveLength(2);
  });

  it("uses the provably minimum number of payments (checked by brute force)", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -50, max: 50 }), { minLength: 1, maxLength: 7 }), (vals) => {
        const fixed = [...vals, -vals.reduce((a, b) => a + b, 0)];
        const net = new Map(fixed.map((v, i) => [`p${i}`, v]));
        const nonZero = fixed.filter((v) => v !== 0);
        const out = settle(net);
        expect(out.length).toBe(nonZero.length - bruteMaxGroups(nonZero));
        expect(settle(net)).toEqual(out);
      }),
      { numRuns: 300 },
    );
  });

  it("falls back to greedy for very large groups and rejects unbalanced input", () => {
    const big = new Map<string, number>();
    for (let i = 0; i < EXACT_LIMIT + 2; i++) big.set(`p${String(i).padStart(2, "0")}`, i % 2 ? 10 : -10);
    expect(settle(big).length).toBeLessThanOrEqual(EXACT_LIMIT + 1);
    expect(() => settle(new Map([["a", 5]]))).toThrow(/sum to zero/);
    expect(() =>
      settle(
        new Map([
          ["a", 0.5],
          ["b", -0.5],
        ]),
      ),
    ).toThrow(/integers/);
    expect(zeroSumGroups([1, -1, 2, -2])).toHaveLength(2);
  });
});

describe("money, currency and dates", () => {
  it("converts foreign amounts once, without float drift", () => {
    expect(toBase(1000, 83.25)).toBe(83_250);
    expect(toBase(1, 0.5)).toBe(1);
    expect(toBase(333, 1)).toBe(333);
    expect(() => toBase(-1, 1)).toThrow();
    expect(() => toBase(1, 0)).toThrow();
  });

  it("parses and formats amounts", () => {
    expect(parseAmount("2,400")).toBe(240_000);
    expect(parseAmount("₹ 1,200.5")).toBe(120_050);
    expect(parseAmount("0.07")).toBe(7);
    expect(parseAmount("12.345")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(formatMoney(240_000, "INR")).toBe("₹2,400");
    expect(formatMoney(-120_050, "INR")).toBe("−₹1,200.50");
    expect(formatMoney(500, "USD", { sign: true })).toBe("+$5");
    expect(formatCompact(4_154_000, "INR")).toMatch(/41\.5K/i);
    expect(toInput(240_000)).toBe("2400");
    expect(toInput(120_050)).toBe("1200.50");
  });

  it("works out trip days in the trip's time zone", () => {
    expect(dayKey(Date.parse("2026-12-07T20:00:00Z"), "Asia/Kolkata")).toBe("2026-12-08");
    expect(daysBetween("2026-12-01", "2026-12-06")).toBe(5);
    expect(dateRange("2026-12-01", "2026-12-03")).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(dateRange("2026-12-03", "2026-12-01")).toEqual(["2026-12-03"]);
    expect(dayNumber("2026-12-01", "2026-12-03")).toBe(3);
  });
});
