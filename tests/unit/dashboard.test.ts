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

  it("labels every day with its calendar date, before and during the trip alike", () => {
    const early = {
      ...b,
      expenses: [
        {
          ...(b.expenses[0] as (typeof b.expenses)[number]),
          occurredAt: Date.parse(`${b.trip.startDate}T06:00:00Z`) - 2 * 86_400_000,
        },
      ],
    };
    const ea = analyse(early);
    expect(ea.byDay[0]?.total).toBeGreaterThan(0);
    expect(ea.byDay.every((d) => /^\d{1,2} [A-Z][a-z]{2}$/.test(d.label))).toBe(true);
    expect(ea.byDay[1]?.name).toBe("Day 1");
    const h = spendHeatmap(early, ea);
    expect(h.dates).toEqual(ea.byDay.slice(0, h.days.length).map((d) => d.date));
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

describe("page tips", () => {
  const midTrip = Date.parse(`${b.trip.startDate}T12:00:00Z`) + 2 * 86_400_000;
  const ids = (page: Parameters<typeof recommend>[5], bundle = b, analysis = a, now = midTrip) =>
    recommend(bundle, analysis, "nobody", now, 10, page).map((r) => r.id);

  it("shows each page only its own tips", () => {
    expect(ids("route")).toContain("cheaper-stop_ajmer");
    expect(ids("route")).not.toContain("pace");
    expect(ids("expenses")).toContain("pace");
    expect(ids("expenses").some((id) => id.startsWith("cheaper"))).toBe(false);
    expect(ids("insights")).toEqual(expect.arrayContaining(["pace", "cheaper-stop_ajmer"]));
  });

  it("suggests the train for Jaipur → Ajmer, priced for the three people on the trip then", () => {
    const tip = recommend(b, a, "nobody", midTrip, 10, "route").find((r) => r.id === "cheaper-stop_ajmer");
    expect(tip?.text).toMatch(/^Jaipur → Ajmer: the train instead of a car saves about ₹[\d,]+ for 3 people/);
    expect(tip?.action).toEqual({ kind: "ask", prompt: "Is the train a good option from Jaipur to Ajmer?" });
  });

  it("projects spending to the end of the trip against the budget", () => {
    const pace = (analysis: typeof a, now = midTrip) =>
      recommend(b, analysis, "nobody", now, 10, "expenses").find((r) => r.id === "pace");
    expect(pace(a)).toMatchObject({ tone: "good" });
    expect(pace(a)?.text).toMatch(/^On pace: about ₹[\d,]+ by the end, within the ₹37,000 budget/);
    // ₹30,000 in 3 of 6 days heads for ₹60,000; ₹7,000 is left for 3 days.
    const heavy = { ...a, total: 3_000_000 };
    expect(pace(heavy)?.text).toBe(
      "At this pace the trip costs about ₹60,000, ₹23,000 over budget. Keep to about ₹2,300 a day for the last 3 days.",
    );
    expect(pace({ ...a, total: 4_000_000 })?.text).toMatch(/^You've spent ₹40,000, ₹3,000 over/);
    const end = Date.parse(`${b.trip.endDate}T12:00:00Z`);
    expect(pace(a, end)?.text).toMatch(/^Last day: ₹[\d,]+ spent, so ₹[\d,]+ of the ₹37,000 budget is left/);
    expect(pace(a, end + 86_400_000)?.text).toMatch(/^The trip came in at/);
    expect(pace(a, Date.parse(`${b.trip.startDate}T00:00:00Z`) - 86_400_000)).toBeUndefined();
    const noBudget = { ...a, byCategory: a.byCategory.map((c) => ({ ...c, budget: null })) };
    expect(pace(noBudget)).toBeUndefined();
  });

  it("flags a pricey everyday category only for rupee trips", () => {
    const food = {
      ...a,
      byCategory: [
        ...a.byCategory.filter((c) => c.category !== "food"),
        { category: "food" as const, total: 1_000_000, budget: null },
      ],
    };
    const tip = recommend(b, food, "nobody", midTrip, 10, "expenses").find((r) => r.id === "pricy");
    expect(tip?.text).toMatch(/^Food is about ₹[\d,]+ per person per day\. Shared thalis/);
    const euro = { ...b, trip: { ...b.trip, currency: "EUR" as const } };
    expect(ids("expenses", euro, food)).not.toContain("pricy");
    expect(ids("expenses", b, a)).not.toContain("pricy");
  });

  it("offers a faster mode only for long legs", () => {
    const far = {
      ...b,
      stops: b.stops.map((s) =>
        s.id === "stop_udaipur" ? { ...s, lat: 12.97, lon: 77.59, name: "Bengaluru" } : s,
      ),
    };
    const tip = recommend(far, a, "nobody", midTrip, 10, "route").find((r) => r.id.startsWith("faster"));
    expect(tip?.text).toMatch(/^Pushkar → Bengaluru takes about .* by bus\. A flight saves/);
    expect(ids("route").some((id) => id.startsWith("faster"))).toBe(false);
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

describe("trip day titles", () => {
  it("names days before and after the trip instead of negative day numbers", async () => {
    const { tripDayTitle } = await import("@/lib/engine/time");
    expect(tripDayTitle("2026-12-18", "2026-12-28", "2026-12-08")).toBe("Before the trip");
    expect(tripDayTitle("2026-12-18", "2026-12-28", "2026-12-20")).toBe("Day 3");
    expect(tripDayTitle("2026-12-18", "2026-12-28", "2026-12-29")).toBe("After the trip");
  });
});

describe("settled trip insight", () => {
  it("says nothing is owed instead of comparing payment counts", async () => {
    const { buildInsights } = await import("@/lib/insights");
    const settled = { ...a, settlement: [] };
    const first = buildInsights(b, settled).find((i) => i.id === "settle");
    expect(first?.big).toBe("₹0");
    expect(first?.body).not.toMatch(/fewer transfers/);
  });
});
