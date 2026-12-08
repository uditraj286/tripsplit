import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type * as GroqModule from "@/lib/ai/groq";
import type * as GeminiModule from "@/lib/ai/gemini";

const geminiChat = vi.fn();
let hasGemini = false;
vi.mock("@/lib/ai/gemini", async (orig) => ({
  ...(await orig<typeof GeminiModule>()),
  geminiKeys: () => (hasGemini ? [{ apiKey: "g", name: "gemini key 1" }] : []),
  geminiModels: () => ["g1"],
  geminiChat,
}));

const groqChat = vi.fn();
vi.mock("@/lib/ai/groq", async (orig) => ({
  ...(await orig<typeof GroqModule>()),
  groqKeys: () => [{ apiKey: "k", name: "key 1" }],
  textModels: () => ["m1", "m2"],
  visionModels: () => ["v1"],
  groqChat,
}));

const { askJson, extractJson, todayLine } = await import("@/lib/ai/ask");
const { suggestFor, clearSuggestCache } = await import("@/lib/ai/suggest");

const schema = z.object({ answer: z.string() });
const reqOf = (call: number) => groqChat.mock.calls[call]?.[1];

beforeEach(() => {
  groqChat.mockReset();
  geminiChat.mockReset();
  hasGemini = false;
  clearSuggestCache();
});

describe("askJson", () => {
  it("pulls JSON out of fenced or wrapped replies", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson("no json")).toThrow();
  });

  it("asks Gemini first for the chat, and moves to Groq at once when Gemini fails", async () => {
    hasGemini = true;
    geminiChat.mockRejectedValueOnce(new Error("429 RESOURCE_EXHAUSTED"));
    groqChat.mockResolvedValueOnce({ text: '{"answer":"from groq"}' });
    const res = await askJson(schema, { system: "s", parts: [{ text: "q" }], gemini: true });
    expect(res).toMatchObject({ model: "m1", data: { answer: "from groq" } });
    expect(geminiChat.mock.calls[0]?.[1]).toMatchObject({ model: "g1" });
  });

  it("answers from Gemini when it works", async () => {
    hasGemini = true;
    geminiChat.mockResolvedValueOnce({ text: '{"answer":"from gemini"}' });
    const res = await askJson(schema, { system: "s", parts: [{ text: "q" }], gemini: true });
    expect(res).toMatchObject({ model: "g1", data: { answer: "from gemini" } });
    expect(groqChat).not.toHaveBeenCalled();
  });

  it("uses only Groq unless the caller asks for Gemini", async () => {
    hasGemini = true;
    groqChat.mockResolvedValueOnce({ text: '{"answer":"x"}' });
    await askJson(schema, { system: "s", parts: [{ text: "q" }] });
    expect(geminiChat).not.toHaveBeenCalled();
  });

  it("spells out the JSON shape for the model", async () => {
    groqChat.mockResolvedValueOnce({ text: '{"answer":"x"}' });
    await askJson(schema, { system: "s", parts: [{ text: "q" }] });
    expect(reqOf(0)).toMatchObject({ model: "m1" });
    expect(reqOf(0).system).toContain("JSON Schema");
  });

  it("sends photos only to a model that can read them", async () => {
    groqChat.mockResolvedValueOnce({ text: '{"answer":"bill"}' });
    const parts = [{ text: "q" }, { inlineData: { mimeType: "image/png", data: "AAAA" } }];
    await askJson(schema, { system: "s", parts });
    expect(reqOf(0)).toMatchObject({ model: "v1" });
  });

  it("moves to the next model when one fails", async () => {
    groqChat
      .mockRejectedValueOnce(new Error("503 over capacity"))
      .mockResolvedValueOnce({ text: '{"answer":"m2"}' });
    expect(await askJson(schema, { system: "s", parts: [{ text: "q" }] })).toMatchObject({ model: "m2" });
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

  it("asks once, then answers the same place from the cache", async () => {
    groqChat.mockResolvedValue({ text: JSON.stringify(ideas) });
    const a = await suggestFor("Jaipur", 2, 1_000);
    const b = await suggestFor(" jaipur ", 2, 2_000);
    expect(a.source).toBe("model");
    expect(b).toEqual(a);
    expect(groqChat).toHaveBeenCalledTimes(1);
    expect(reqOf(0)).toMatchObject({ model: "m1" });
  });

  it("falls back to curated notes and does not cache the failure", async () => {
    groqChat.mockRejectedValue(new Error("down"));
    const res = await suggestFor("Jaipur", 2, 1_000);
    expect(res.source).toBe("curated");
    groqChat.mockReset().mockResolvedValue({ text: JSON.stringify(ideas) });
    expect((await suggestFor("Jaipur", 2, 2_000)).source).toBe("model");
  });
});
