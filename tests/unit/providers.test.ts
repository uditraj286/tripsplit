// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn(function () {
    return { models: { generateContent } };
  }),
  ThinkingLevel: { MINIMAL: "MINIMAL" },
}));

const fetchMock = vi.fn();
beforeEach(() => {
  vi.resetModules();
  generateContent.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const key = { apiKey: "test-key", name: "key 1" };
const signal = new AbortController().signal;

describe("Groq client", () => {
  it("reads keys once, dedupes them and never in mock mode", async () => {
    vi.stubEnv("GROQ_API_KEY", " a ");
    vi.stubEnv("GROQ_API_KEY_2", "a");
    const groq = await import("@/lib/ai/groq");
    expect(groq.groqKeys()).toEqual([{ apiKey: "a", name: "key 1" }]);
    expect(groq.groqKeys()).toBe(groq.groqKeys());

    vi.resetModules();
    vi.stubEnv("TRIPSPLIT_MOCK_AI", "1");
    expect((await import("@/lib/ai/groq")).groqKeys()).toEqual([]);
  });

  it("puts GROQ_MODEL first and keeps the backups", async () => {
    vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-120b");
    const groq = await import("@/lib/ai/groq");
    expect(groq.textModels()).toEqual(["openai/gpt-oss-120b", groq.TEXT_MODEL, "openai/gpt-oss-20b"]);
    expect(groq.visionModels()).toEqual([groq.TEXT_MODEL]);
  });

  it("sends text as a string, photos as image parts, and gives GPT-OSS room to think", async () => {
    const groq = await import("@/lib/ai/groq");
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] })));
    const reply = await groq.groqChat(
      key,
      {
        model: "openai/gpt-oss-20b",
        system: "s",
        parts: [{ text: "a" }, { text: "b" }],
        temperature: 0,
        maxTokens: 100,
      },
      signal,
    );
    expect(reply).toEqual({ text: "{}" });
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.messages[1].content).toBe("a\nb");
    expect(sent.max_completion_tokens).toBe(600);
    expect(sent.reasoning_effort).toBe("low");
    expect(fetchMock.mock.calls[0]![1].headers.authorization).toBe("Bearer test-key");

    fetchMock.mockResolvedValue(new Response(JSON.stringify({})));
    const photo = await groq.groqChat(
      key,
      {
        model: groq.TEXT_MODEL,
        system: "s",
        parts: [{ inlineData: { mimeType: "image/png", data: "AAA" } }, { text: "read" }],
        temperature: 0,
        maxTokens: 100,
      },
      signal,
    );
    expect(photo.text).toBe("");
    const sent2 = JSON.parse(fetchMock.mock.calls[1]![1].body);
    expect(sent2.messages[1].content[0].image_url.url).toBe("data:image/png;base64,AAA");
    expect(sent2.reasoning_effort).toBe("none");
  });

  it("throws the status and message so the caller can tell a quota from an outage", async () => {
    const groq = await import("@/lib/ai/groq");
    fetchMock.mockResolvedValue(new Response("Rate limit reached", { status: 429 }));
    await expect(
      groq.groqChat(
        key,
        { model: "m", system: "s", parts: [{ text: "x" }], temperature: 0, maxTokens: 1 },
        signal,
      ),
    ).rejects.toThrow("429 Rate limit reached");
    vi.useFakeTimers();
    const wait = groq.backoff(100);
    vi.advanceTimersByTime(100);
    await wait;
    vi.useRealTimers();
  });
});

describe("Gemini client", () => {
  it("reads keys, honours GEMINI_MODEL and mock mode", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g1");
    vi.stubEnv("GEMINI_API_KEY_2", "g2");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.6-flash");
    const g = await import("@/lib/ai/gemini");
    expect(g.geminiKeys().map((k) => k.name)).toEqual(["gemini key 1", "gemini key 2"]);
    expect(g.geminiKeys()).toBe(g.geminiKeys());
    expect(g.geminiModels()).toEqual(["gemini-3.6-flash", "gemini-3.5-flash-lite"]);

    vi.resetModules();
    vi.stubEnv("TRIPSPLIT_MOCK_AI", "1");
    expect((await import("@/lib/ai/gemini")).geminiKeys()).toEqual([]);
  });

  it("asks for JSON with minimal thinking, and reports search only when it really ran", async () => {
    const g = await import("@/lib/ai/gemini");
    generateContent.mockResolvedValue({
      text: '{"a":1}',
      candidates: [{ groundingMetadata: { webSearchQueries: ["weather jaipur"] } }],
    });
    const req = {
      model: "gemini-3.5-flash-lite",
      system: "s",
      parts: [{ text: "hi" }, { inlineData: { mimeType: "image/png", data: "AA" } }],
      temperature: 0.2,
      maxTokens: 50,
      search: true,
    };
    expect(await g.geminiChat(key, req, signal)).toEqual({ text: '{"a":1}', searched: true });
    const call = generateContent.mock.calls[0]![0];
    expect(call.config.responseMimeType).toBe("application/json");
    expect(call.config.tools).toEqual([{ googleSearch: {} }]);
    expect(call.contents[0].parts[1]).toEqual({ inlineData: { mimeType: "image/png", data: "AA" } });

    generateContent.mockResolvedValue({ candidates: [] });
    expect(await g.geminiChat(key, { ...req, search: false }, signal)).toEqual({ text: "", searched: false });
    expect(generateContent.mock.calls[1]![0].config.tools).toBeUndefined();
    // The same key reuses one client.
    const { GoogleGenAI } = await import("@google/genai");
    expect(vi.mocked(GoogleGenAI)).toHaveBeenCalledTimes(1);
  });
});
