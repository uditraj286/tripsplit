import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type * as GeminiModule from "@/lib/ai/gemini";

const generateContent = vi.fn();
vi.mock("@/lib/ai/gemini", async (orig) => ({
  ...(await orig<typeof GeminiModule>()),
  getGemini: () => ({ models: { generateContent } }),
  geminiModels: () => ["m1", "m1", "m2"],
  backoff: () => Promise.resolve(),
}));

const { askJson, extractJson, todayLine } = await import("@/lib/ai/ask");
const { suggestFor, clearSuggestCache } = await import("@/lib/ai/suggest");

const schema = z.object({ answer: z.string() });
const configOf = (call: number) => generateContent.mock.calls[call]?.[0].config;

beforeEach(() => {
  generateContent.mockReset();
  clearSuggestCache();
});

describe("askJson", () => {
  it("pulls JSON out of fenced or wrapped replies", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson("no json")).toThrow();
  });

  it("uses live Google Search and minimal thinking when asked", async () => {
    generateContent.mockResolvedValueOnce({ text: '{"answer":"open till 6 PM"}' });
    const res = await askJson(schema, { system: "s", parts: [{ text: "q" }], search: true });
    expect(res?.data.answer).toBe("open till 6 PM");
    expect(configOf(0).tools).toEqual([{ googleSearch: {} }]);
    expect(configOf(0).thinkingConfig.thinkingLevel).toBe("MINIMAL");
  });

  it("drops search on the last attempt so a failing search still answers", async () => {
    generateContent
      .mockRejectedValueOnce(new Error("search failed"))
      .mockRejectedValueOnce(new Error("search failed"))
      .mockResolvedValueOnce({ text: '{"answer":"plain"}' });
    const res = await askJson(schema, { system: "s", parts: [{ text: "q" }], search: true });
    expect(res?.model).toBe("m2");
    expect(configOf(2).tools).toBeUndefined();
  });

  it("never searches unless asked", async () => {
    generateContent.mockResolvedValueOnce({ text: '{"answer":"x"}' });
    await askJson(schema, { system: "s", parts: [{ text: "q" }] });
    expect(configOf(0).tools).toBeUndefined();
  });

  it("states today's date for the model", () => {
    expect(todayLine(new Date("2026-12-07T10:00:00Z"))).toContain("7 December 2026");
  });
});

describe("suggestFor", () => {
  const ideas = {
    see: [{ name: "Amber Fort", why: "Open 8 AM to 5:30 PM" }],
    eat: [{ name: "Pyaaz kachori", why: "Breakfast" }],
    bestTime: "Morning",
    tip: "Book the light show",
  };

  it("searches once, then answers the same place from the cache", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(ideas) });
    const a = await suggestFor("Jaipur", 2, 1_000);
    const b = await suggestFor(" jaipur ", 2, 2_000);
    expect(a.source).toBe("ai");
    expect(b).toEqual(a);
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(configOf(0).tools).toEqual([{ googleSearch: {} }]);
  });

  it("falls back to curated notes and does not cache the failure", async () => {
    generateContent.mockRejectedValue(new Error("down"));
    const res = await suggestFor("Jaipur", 2, 1_000);
    expect(res.source).toBe("curated");
    generateContent.mockReset().mockResolvedValue({ text: JSON.stringify(ideas) });
    expect((await suggestFor("Jaipur", 2, 2_000)).source).toBe("ai");
  });
});
