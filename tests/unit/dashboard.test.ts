import { describe, expect, it } from "vitest";
import { analyse } from "@/lib/engine/analysis";
import { budgetUse, lastDayVsAverage, settledPercent, spendByDayPart, spendHeatmap } from "@/lib/dashboard";
import { recommend } from "@/lib/ai/recommend";
import { atIst } from "@/lib/data/demoSeed";
import { orderStops } from "@/lib/engine/route";
import { scenario } from "../fixtures";

const b = scenario();
const a = analyse(b);

describe("dashboard numbers", () => {
  it("splits spending by time of day into percents that add up to 100", () => {
    const p = spendByDayPart(b);
    expect(p.morning + p.afternoon + p.evening).toBe(100);
    expect(spendByDayPart({ ...b, expenses: [] })).toEqual({ morning: 0, afternoon: 0, evening: 0 });
  });

  it("builds a day × category heatmap whose cells add up to the total", () => {
    const h = spendHeatmap(b, a);
    expect(h.days.length).toBeLessThanOrEqual(7);
    expect(h.cells.length).toBe(h.days.length * h.rows.length);
    expect(h.cells.every((c) => (c.total === 0) === (c.level === 0))).toBe(true);
    expect(h.cells.some((c) => c.level === 3)).toBe(true);
    if (a.byDay.length <= 7) expect(h.cells.reduce((s, c) => s + c.total, 0)).toBe(a.total);
  });

  it("reports settled share, budget use and the last day against the average", () => {
    expect(settledPercent(b, a)).toBeGreaterThanOrEqual(0);
    expect(
      settledPercent({ ...b, payments: [], expenses: [] }, analyse({ ...b, payments: [], expenses: [] })),
    ).toBe(100);
    const owed = a.settlement.reduce((s, t) => s + t.amount, 0);
    const paid = [
      { id: "p1", from: "x", to: "y", amount: owed, at: 0, method: "upi" as const, createdBy: "x" },
    ];
    expect(settledPercent({ ...b, payments: paid }, a)).toBe(50);
    expect(budgetUse({ ...a, byCategory: a.byCategory.map((c) => ({ ...c, budget: null })) })).toBeNull();
    expect(
      budgetUse({ ...a, byCategory: [{ category: "food", total: 500, budget: 1000 }], total: 500 }),
    ).toEqual({
      budget: 1000,
      percent: 50,
    });
    const t = lastDayVsAverage(a);
    expect(t === null || Number.isFinite(t.percent)).toBe(true);
    expect(lastDayVsAverage({ ...a, byDay: [] })).toBeNull();
  });
});

describe("recommend", () => {
  const someone = a.settlement[0];

  it("tells a debtor whom to pay and a creditor what they're owed, with links to Settle", () => {
    if (!someone) throw new Error("scenario has debts");
    const forDebtor = recommend(b, a, someone.from, atIst("2026-12-01", "09:00"));
    expect(forDebtor[0]?.id).toBe("pay");
    expect(forDebtor[0]?.action).toEqual({ kind: "link", href: `/t/${b.trip.id}/settle` });
    const forCreditor = recommend(b, a, someone.to, atIst("2026-12-01", "09:00"));
    expect(forCreditor.some((r) => r.id === "collect")).toBe(true);
  });

  it("points to the next stop's ideas before it arrives, and stays within the limit", () => {
    const first = orderStops(b.stops).find((s) => s.arriveAt);
    const recs = recommend(b, a, "nobody", (first?.arriveAt ?? 0) - 1, 10);
    expect(recs.some((r) => r.id === "next-stop")).toBe(true);
    expect(recommend(b, a, "nobody", 0, 2)).toHaveLength(2);
  });

  it("flags an over-budget category and suggests the first expense on an empty trip", () => {
    const over = { ...a, byCategory: [{ category: "food" as const, total: 1500, budget: 1000 }] };
    expect(recommend(b, over, "nobody", Date.now(), 10).find((r) => r.id === "over-budget")?.text).toMatch(
      /Food is 50% over/,
    );
    const empty = { ...b, expenses: [], payments: [] };
    expect(recommend(empty, analyse(empty), "nobody", Date.now(), 10).map((r) => r.id)).toContain("first");
  });
});

describe("live daily spend", () => {
  it("adds days with spending outside the trip dates, without filler days", async () => {
    const { spendDays } = await import("@/lib/engine/analysis");
    expect(spendDays("2026-12-10", "2026-12-12", ["2026-12-07", "2026-12-07"])).toEqual([
      "2026-12-07",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(spendDays("2026-12-01", "2026-12-02", ["2026-12-04"]).at(-1)).toBe("2026-12-04");
    expect(spendDays("2026-12-01", "2026-12-02", [])).toEqual(["2026-12-01", "2026-12-02"]);
  });
});
