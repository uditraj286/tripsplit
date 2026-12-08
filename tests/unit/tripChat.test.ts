import { beforeEach, expect, it, vi } from "vitest";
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
let hasKey = true;
vi.mock("@/lib/ai/groq", async (orig) => ({
  ...(await orig<typeof GroqModule>()),
  groqKeys: () => (hasKey ? [{ apiKey: "k", name: "key 1" }] : []),
  textModels: () => ["m1", "m2"],
  visionModels: () => ["v1"],
  groqChat,
}));

const { answerTripQuestion } = await import("@/lib/ai/tripChat");
const { POST } = await import("@/app/api/ai/chat/route");
const { CHAT_FALLBACK } = await import("@/lib/ai/chat");
const { NO_LIVE } = await import("@/lib/ai/tripChat");

const body = { question: "What should we pack?", facts: "Trip: Rajasthan.", history: [] };
const post = (data: unknown) =>
  POST(
    new Request("http://localhost/api/ai/chat", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" },
      body: JSON.stringify(data),
    }),
  );

beforeEach(() => {
  groqChat.mockReset();
  geminiChat.mockReset();
  hasKey = true;
  hasGemini = true;
});

it("answers from Gemini in plain text, grounded in the facts", async () => {
  geminiChat.mockResolvedValueOnce({ text: '{"answer":"**Cool** nights, pack a jacket.","link":null}' });
  const res = await answerTripQuestion(body);
  expect(res).toEqual({ answer: "Cool nights, pack a jacket.", link: null, source: "model" });
  expect(geminiChat.mock.calls[0]?.[1].parts[0].text).toContain("<trip_facts>\nTrip: Rajasthan.");
  expect(groqChat).not.toHaveBeenCalled();
});

it("answers from Groq when Gemini is out of quota", async () => {
  geminiChat.mockRejectedValueOnce(new Error("429 RESOURCE_EXHAUSTED"));
  groqChat.mockResolvedValueOnce({ text: '{"answer":"Pack a jacket.","link":null}' });
  expect((await answerTripQuestion(body)).answer).toBe("Pack a jacket.");
});

it("searches Google with Gemini for questions about today", async () => {
  geminiChat.mockResolvedValueOnce({
    text: '{"answer":"18 degrees and clear.","link":null}',
    searched: true,
  });
  const res = await answerTripQuestion({ ...body, question: "Is it cold in Jaipur today?" });
  expect(res).toMatchObject({ answer: "18 degrees and clear.", source: "ai" });
  expect(geminiChat.mock.calls[0]?.[1].search).toBe(true);
});

it("never searches for questions that don't need today's facts", async () => {
  geminiChat.mockResolvedValueOnce({ text: '{"answer":"Layers.","link":null}' });
  await answerTripQuestion(body);
  expect(geminiChat.mock.calls[0]?.[1].search).toBeFalsy();
});

it("gives what to expect, without mentioning limits, when the search can't run", async () => {
  geminiChat
    .mockRejectedValueOnce(new Error("429 RESOURCE_EXHAUSTED"))
    .mockResolvedValueOnce({ text: '{"answer":"Nights are usually cool.","link":null}' });
  const res = await answerTripQuestion({ ...body, question: "Is it cold in Jaipur today?" });
  expect(res).toMatchObject({ answer: `${NO_LIVE}\n\nNights are usually cool.`, source: "model" });
  expect(geminiChat.mock.calls[1]?.[1].search).toBeFalsy();
});

it("falls back to a helpful reply without an AI key", async () => {
  hasKey = false;
  hasGemini = false;
  expect(await answerTripQuestion(body)).toEqual({ answer: CHAT_FALLBACK, source: "assistant" });
});

it("rejects a bad body and answers a good one", async () => {
  expect((await post({ question: "", facts: "" })).status).toBe(400);
  hasKey = false;
  hasGemini = false;
  const res = await post(body);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ source: "assistant" });
});
