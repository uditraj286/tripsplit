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
