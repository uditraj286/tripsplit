import { describe, expect, it } from "vitest";
import { planChat } from "@/lib/ai/chat";
import { commandReply, isFairnessQuestion } from "@/lib/ai/chatActions";
import { analyse } from "@/lib/engine/analysis";
import { NOW, scenario } from "../fixtures";

const b = scenario();
const analysis = analyse(b);
const ctx = { b, analysis, meUid: "aman", now: NOW };
const reply = (q: string) => {
  const plan = planChat(q, b, analysis, "aman", undefined, NOW);
  if (!("reply" in plan)) throw new Error("expected a local reply");
  return plan.reply;
};

describe("managing the trip from the chat", () => {
  it("drafts an expense to confirm, never saving it by itself", () => {
    const r = reply("Riya paid 600 for dinner split between Karan and me");
    expect(r.actions).toEqual([
      {
        kind: "add-expense",
        label: "Add Dinner · ₹600",
        expense: {
          title: "Dinner",
          amount: 60_000,
          paidBy: "guest_riya",
          participants: ["guest_karan", "aman"],
          category: "food",
          stopId: null,
        },
      },
    ]);
    expect(r.text).toMatch(/Split equally: Karan and Aman \(₹300 each\)/);
  });

  it("defaults to me paying and everyone on the trip now", () => {
    const r = reply("add 400 for snacks");
    expect(r.actions?.[0]).toMatchObject({
      expense: { paidBy: "aman", participants: ["aman", "guest_riya", "guest_karan", "guest_neha"] },
    });
  });

  it("records a settle-up payment and settles everyone with the fewest payments", () => {
    expect(reply("Neha paid Aman 300").actions).toEqual([
      {
        kind: "payment",
        label: "Record Neha paying Aman ₹300",
        transfer: { from: "guest_neha", to: "aman", amount: 30_000 },
      },
    ]);
    const all = reply("settle up").actions ?? [];
    expect(all.length).toBe(analysis.settlement.length);
    expect(all.every((a) => a.kind === "payment")).toBe(true);
  });

  it("adds a person, adds people to an expense, and deletes the latest expense", () => {
    expect(reply("add Priya to the trip").actions).toEqual([
      { kind: "add-person", label: "Add Priya to the trip", name: "Priya" },
    ]);
    expect(reply("add Riya to the trip").actions).toBeUndefined();
    expect(reply("include Neha in Dinner in Jaipur").actions?.[0]).toMatchObject({
      kind: "include",
      uids: ["guest_neha"],
    });
    expect(reply("delete the last expense").actions?.[0]?.kind).toBe("delete-expense");
  });

  it("leaves questions alone", () => {
    expect(commandReply("Who paid for dinner?", ctx)).toBeNull();
    expect(commandReply("How much have we spent?", ctx)).toBeNull();
  });
});

describe("fair shares in the chat", () => {
  it("knows a fairness question when it sees one", () => {
    expect(isFairnessQuestion("so why udit share is 59 percent and aman share is 41 percent only")).toBe(
      true,
    );
    expect(isFairnessQuestion("how do we make the split equal?")).toBe(true);
    expect(isFairnessQuestion("Why does Neha owe money?")).toBe(false);
  });

  it("explains paid against share, names the expenses, and offers fixes as buttons", () => {
    const r = reply("Why is Neha's share less than the others?");
    expect(r.text).toMatch(/“Paid” is the money someone put down/);
    expect(r.text).toMatch(/- Neha: paid ₹0 \(0%\), used ₹300 \(\d+%\)/);
    expect(r.text).toMatch(
      /What moves Neha’s share:\n- Jaipur hotel booking: −₹[\d,]+, Neha wasn’t on the trip then/,
    );
    expect(r.text).toMatch(/To even it out:/);
    expect(r.actions?.some((a) => a.kind === "payment")).toBe(true);
  });
});

describe("reading who shares an expense", () => {
  const people = {
    meUid: "u1",
    members: [
      { uid: "u1", name: "Aman" },
      { uid: "u2", name: "Riya" },
      { uid: "u3", name: "Karan" },
    ],
    stops: [],
  };

  it("counts the payer in when they split it with someone", async () => {
    const { localParse } = await import("@/lib/ai/localParse");
    expect(localParse("Riya paid 1200 for dinner split with Karan", people).participants).toEqual([
      "u2",
      "u3",
    ]);
  });

  it("takes the named people as everyone when it says between", async () => {
    const { localParse } = await import("@/lib/ai/localParse");
    expect(localParse("Riya paid 600 for chai between Karan and Aman", people).participants).toEqual([
      "u1",
      "u3",
    ]);
  });
});
