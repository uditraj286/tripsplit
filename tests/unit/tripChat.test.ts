import { beforeEach, expect, it, vi } from "vitest";
import type * as GeminiModule from "@/lib/ai/gemini";

const generateContent = vi.fn();
let hasGemini = true;
vi.mock("@/lib/ai/gemini", async (orig) => ({
  ...(await orig<typeof GeminiModule>()),
  getGemini: () => (hasGemini ? { models: { generateContent } } : null),
  geminiModels: () => ["m1", "m2"],
  backoff: () => Promise.resolve(),
}));

const { answerTripQuestion } = await import("@/lib/ai/tripChat");
const { POST } = await import("@/app/api/ai/chat/route");
const { CHAT_FALLBACK } = await import("@/lib/ai/chat");

const body = { question: "Is it cold at night?", facts: "Trip: Rajasthan.", history: [] };
const post = (data: unknown) =>
  POST(
    new Request("http://localhost/api/ai/chat", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" },
      body: JSON.stringify(data),
    }),
  );

beforeEach(() => {
  generateContent.mockReset();
  hasGemini = true;
});

it("answers with live search and plain text, grounded in the facts", async () => {
  generateContent.mockResolvedValueOnce({ text: '{"answer":"**Cool** nights, pack a jacket.","link":null}' });
  const res = await answerTripQuestion(body);
  expect(res).toEqual({ answer: "Cool nights, pack a jacket.", link: null, source: "ai" });
  const call = generateContent.mock.calls[0]?.[0];
  expect(call.config.tools).toEqual([{ googleSearch: {} }]);
  expect(call.contents[0].parts[0].text).toContain("<trip_facts>\nTrip: Rajasthan.");
});

it("falls back to a helpful reply without Gemini", async () => {
  hasGemini = false;
  expect(await answerTripQuestion(body)).toEqual({ answer: CHAT_FALLBACK, source: "assistant" });
});

it("rejects a bad body and answers a good one", async () => {
  expect((await post({ question: "", facts: "" })).status).toBe(400);
  hasGemini = false;
  const res = await post(body);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ source: "assistant" });
});
