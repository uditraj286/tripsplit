import { describe, expect, it } from "vitest";
import { layoutAnswer, splitItem } from "@/lib/ai/answerLayout";

describe("answer layout", () => {
  it("turns a price answer into a lead, titled sections and a tip", () => {
    const text = [
      "Your trip should cost about ₹8,000 per person.",
      "",
      "Train fares per person:",
      "• Patna → Varanasi: ₹1,500 to ₹2,500 (AC)",
      "• Varanasi → Delhi: ₹1,200",
      "",
      "Hotels per night:",
      "- Budget: ₹1,500",
      "",
      "Tip: Book trains 2 weeks ahead.",
    ].join("\n");
    expect(layoutAnswer(text)).toEqual([
      { kind: "lead", text: "Your trip should cost about ₹8,000 per person." },
      {
        kind: "section",
        title: "Train fares per person",
        items: [
          { label: "Patna → Varanasi", value: "₹1,500 to ₹2,500 (AC)" },
          { label: "Varanasi → Delhi", value: "₹1,200" },
        ],
      },
      { kind: "section", title: "Hotels per night", items: [{ label: "Budget", value: "₹1,500" }] },
      { kind: "tip", text: "Book trains 2 weeks ahead." },
    ]);
  });

  it("groups bullets without a heading and joins wrapped sentences", () => {
    const nodes = layoutAnswer("Here is the plan\nfor today.\n1. Leave early\n2. Eat at noon\nThat is all.");
    expect(nodes).toEqual([
      { kind: "lead", text: "Here is the plan for today." },
      {
        kind: "section",
        title: null,
        items: [
          { label: null, value: "Leave early" },
          { label: null, value: "Eat at noon" },
        ],
      },
      { kind: "para", text: "That is all." },
    ]);
  });

  it("only splits short labels, not sentences with a colon", () => {
    expect(splitItem("Delhi: ₹900")).toEqual({ label: "Delhi", value: "₹900" });
    expect(splitItem("We went there and it was lovely. Then: more")).toEqual({
      label: null,
      value: "We went there and it was lovely. Then: more",
    });
    expect(splitItem("No colon here")).toEqual({ label: null, value: "No colon here" });
  });

  it("drops empty headings that have no items only when untitled", () => {
    expect(layoutAnswer("Plan:")).toEqual([{ kind: "section", title: "Plan", items: [] }]);
    expect(layoutAnswer("")).toEqual([]);
  });
});
