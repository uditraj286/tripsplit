import { describe, expect, it } from "vitest";
import type { TripBundle } from "@/lib/domain/types";
import { analyse } from "@/lib/engine/analysis";
import { explainShares, leftOut, suggestFixes, withPeople } from "@/lib/engine/fairness";
import { expense, member, scenario } from "../fixtures";

function twoPeople(): TripBundle {
  const base = scenario();
  return {
    ...base,
    members: [member("udit", 0), member("aman", 0), member("riya", 5000)],
    payments: [],
    expenses: [
      // Even split, but Aman was left out while on the trip: a likely slip.
      expense({
        id: "cab",
        title: "Cab",
        amount: 60_000,
        paidBy: "udit",
        split: { type: "equal", participants: ["udit"] },
      }),
      // Riya joined later, so she isn't in this one: not a mistake.
      expense({
        id: "hotel",
        title: "Hotel",
        amount: 120_000,
        paidBy: "aman",
        split: { type: "equal", participants: ["udit", "aman"] },
      }),
      // Uneven split by exact amounts.
      expense({
        id: "dinner",
        title: "Dinner",
        amount: 30_000,
        paidBy: "aman",
        occurredAt: 6000,
        split: {
          type: "exact",
          participants: ["udit", "aman", "riya"],
          amounts: { udit: 20_000, aman: 5_000, riya: 5_000 },
        },
      }),
    ],
  };
}

describe("why shares differ", () => {
  const b = twoPeople();
  const a = analyse(b);
  const { equal, people } = explainShares(b, a);
  const udit = people.find((p) => p.uid === "udit");

  it("separates what someone paid from what they used, with percentages", () => {
    expect(equal).toBe(70_000);
    expect(udit).toMatchObject({ paid: 60_000, share: 140_000, paidBp: 2857, shareBp: 6667, gap: 70_000 });
  });

  it("names the expenses behind the gap and why", () => {
    expect(udit?.drivers.map((d) => [d.title, d.reason])).toEqual([
      ["Cab", "fewer-people"],
      ["Hotel", "fewer-people"],
      ["Dinner", "uneven"],
    ]);
    const riya = people.find((p) => p.uid === "riya");
    expect(riya?.drivers.find((d) => d.title === "Hotel")?.reason).toBe("not-there");
    const aman = people.find((p) => p.uid === "aman");
    expect(aman?.drivers.find((d) => d.title === "Cab")?.reason).toBe("left-out");
  });
});

describe("how to even it out", () => {
  const b = twoPeople();
  it("flags even splits that skipped someone who was there, but not late joiners", () => {
    expect(leftOut(b)).toEqual([{ kind: "include", expenseId: "cab", title: "Cab", uids: ["aman"] }]);
  });

  it("puts the left-out fix first, then settle-ups and who should pay next", () => {
    const fixes = suggestFixes(b, analyse(b));
    expect(fixes[0]?.kind).toBe("include");
    expect(fixes.some((f) => f.kind === "settle")).toBe(true);
    expect(fixes.at(-1)).toMatchObject({ kind: "pay-next", uid: "udit", amount: 80_000 });
  });

  it("adds people to an even split and leaves other splits alone", () => {
    const cab = b.expenses[0]!;
    expect(withPeople(cab, ["aman"]).split).toEqual({ type: "equal", participants: ["udit", "aman"] });
    const dinner = b.expenses[2]!;
    expect(withPeople(dinner, ["udit"])).toBe(dinner);
  });
});
