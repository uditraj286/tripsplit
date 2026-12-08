import { expect, it } from "vitest";
import { planChat, travelReply } from "@/lib/ai/chat";
import { curatedFor } from "@/lib/ai/curated";
import { analyse } from "@/lib/engine/analysis";
import { scenario } from "../fixtures";

const bundle = scenario();
const analysis = analyse(bundle);
const ask = (question: string) => planChat(question, bundle, analysis, "aman");

it("answers money questions from the deterministic trip analysis", () => {
  expect(ask("Who pays whom?")).toMatchObject({
    reply: { source: "trip", link: "settle", text: expect.stringContaining("Neha pays Aman ₹300") },
  });
  expect(ask("Why does Neha owe money?")).toMatchObject({
    reply: { source: "trip", link: "balances", text: expect.stringContaining("Scooter rental") },
  });
  expect(ask("How much have we spent?")).toMatchObject({
    reply: { source: "trip", text: expect.stringContaining("₹12,600") },
  });
  expect(ask("How much did we spend on day 2?")).toMatchObject({
    reply: { source: "trip", text: expect.stringContaining("₹2,400") },
  });
});

it("carries the destination into a follow-up without sending the question to the ideas provider", () => {
  const plan = ask("What can we do in Ajmer?");
  expect(plan).toMatchObject({ stop: { name: "Ajmer" }, topic: "plan" });
  if (!("stop" in plan)) throw new Error("Expected a travel plan");
  const followUp = planChat("What about food?", bundle, analysis, "aman", plan.stop.id);
  expect(followUp).toMatchObject({ stop: { name: "Ajmer" }, topic: "food" });
  expect(travelReply(plan.stop, "food", curatedFor("Ajmer"), "curated")).toMatchObject({
    source: "curated",
    text: expect.stringContaining("Sohan halwa"),
  });
});

it("compares travel modes for a leg of the route from code, with a one-line verdict first", () => {
  const reply = ask("Is the train a good option from Jaipur to Ajmer?");
  if (!("reply" in reply)) throw new Error("expected a local reply");
  const { text, compare, source, link } = reply.reply;
  expect({ source, link }).toEqual({ source: "trip", link: "route" });
  expect(compare?.verdict).toMatch(
    /^Yes\. The train costs about ₹[\d,]+ less than the car \/ cab for 3 people/,
  );
  expect(compare?.title).toBe("Jaipur → Ajmer · 3 people");
  expect(compare?.rows[0]).toMatchObject({ mode: "train", tags: expect.arrayContaining(["Cheapest"]) });
  expect(compare?.rows.find((r) => r.mode === "car")?.tags).toContain("Planned");
  // The plain-text copy carries the same answer as a list.
  expect(text).toMatch(/^- Train \(cheapest.*\): .* ₹[\d,]+, [\d.]+ kg CO₂ each$/m);
  const planned = ask("Is a car a good option from Jaipur to Ajmer?");
  expect("reply" in planned && planned.reply.compare?.verdict).toMatch(
    /^You've planned the car \/ cab\. The train would save/,
  );
  // Not about transport, or not a leg of this route: handled as before.
  expect(ask("Weather from Jaipur to Ajmer?")).toEqual({ ask: true });
  expect(ask("Is the train a good option from Delhi to Udaipur?")).toEqual({ ask: true });
});

it("answers live-price questions with our estimates and where to book, with no AI call", () => {
  // A week before the demo trip, so its legs are still ahead.
  const before = Date.parse("2026-12-01T12:00:00+05:30");
  const early = (q: string) => planChat(q, bundle, analysis, "aman", undefined, before);
  const whole = early("Live prices: what do tickets cost right now for our route?");
  if (!("reply" in whole)) throw new Error("expected a local reply, with no AI call");
  expect(whole.reply.text).toMatch(/^Our estimates for the legs ahead \(not live prices\):/);
  expect(whole.reply.actions ?? []).toEqual([]);

  const one = early("live fares from Pushkar to Udaipur?");
  if (!("reply" in one)) throw new Error("expected a local reply");
  expect(one.reply.text).toMatch(/- Pushkar → Udaipur, bus: about ₹[\d,]+ each\. Check on /);
  expect(one.reply.text.match(/^- /gm)).toHaveLength(1);

  // Once every leg is behind us, it says so.
  const after = ask("live prices?");
  expect("reply" in after && after.reply.text).toMatch(/^Every leg of this trip is behind you/);
});
