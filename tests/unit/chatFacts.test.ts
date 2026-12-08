import { expect, it } from "vitest";
import { planChat } from "@/lib/ai/chat";
import { chatFacts, FACTS_MAX, hideNames, restoreNames } from "@/lib/ai/chatFacts";
import { analyse } from "@/lib/engine/analysis";
import { scenario } from "../fixtures";

const bundle = scenario();
const analysis = analyse(bundle);

it("sends live trip numbers but never a traveler's name", () => {
  const facts = chatFacts(bundle, analysis, "aman");
  for (const member of bundle.members) expect(facts.text).not.toContain(member.name);
  expect(facts.text).toContain("Traveler 1");
  expect(facts.text).toContain("₹12,600");
  expect(facts.text.length).toBeLessThanOrEqual(FACTS_MAX);
  expect(facts.aliases.map(([, name]) => name)).toEqual(bundle.members.map((m) => m.name));
});

it("hides names in questions and puts them back in replies", () => {
  const name = bundle.members[0]?.name ?? "";
  const hidden = hideNames(`${name} asks: is it cold?`, bundle);
  expect(hidden).toBe("Traveler 1 asks: is it cold?");
  const { aliases } = chatFacts(bundle, analysis, "aman");
  expect(restoreNames("Traveler 1 pays Traveler 2", aliases)).toBe(`${name} pays ${bundle.members[1]?.name}`);
});

it("sends open questions to the live assistant and keeps money questions local", () => {
  expect(planChat("What should we pack?", bundle, analysis, "aman")).toEqual({ ask: true });
  expect(planChat("Is Ajmer cold at night?", bundle, analysis, "aman")).toEqual({ ask: true });
  expect(planChat("Who pays whom?", bundle, analysis, "aman")).toMatchObject({ reply: { source: "trip" } });
});
