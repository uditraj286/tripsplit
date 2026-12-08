import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { AiKey, ChatReply, ChatRequest } from "@/lib/ai/groq";

/**
 * Gemini answers the trip chat (ADR-0022); Groq backs it up and runs the other AI features. Questions about today
 * (weather, openings, events) use Google Search; everything else is a plain call. Keys stay on the server.
 */
export const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash"] as const;

let keys: AiKey[] | undefined;
const clients = new Map<string, GoogleGenAI>();

/** GEMINI_API_KEY, then GEMINI_API_KEY_2. Empty when none is set or in mock mode. */
export function geminiKeys(): AiKey[] {
  if (keys) return keys;
  const raw = [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_2].map((k) => k?.trim() ?? "");
  keys =
    process.env.TRIPSPLIT_MOCK_AI === "1"
      ? []
      : [...new Set(raw.filter(Boolean))].map((apiKey, i) => ({ apiKey, name: `gemini key ${i + 1}` }));
  return keys;
}

/** GEMINI_MODEL first when set, then the defaults. */
export function geminiModels(): string[] {
  const first = process.env.GEMINI_MODEL || GEMINI_MODELS[0];
  return [first, ...GEMINI_MODELS.filter((m) => m !== first)];
}

function client(key: AiKey): GoogleGenAI {
  let ai = clients.get(key.apiKey);
  if (!ai) {
    ai = new GoogleGenAI({ apiKey: key.apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
    clients.set(key.apiKey, ai);
  }
  return ai;
}

/** One Gemini request in the same shape as `groqChat`, so both providers share the failover. Throws on failure. */
export async function geminiChat(key: AiKey, req: ChatRequest, abortSignal: AbortSignal): Promise<ChatReply> {
  const res = await client(key).models.generateContent({
    model: req.model,
    contents: [
      {
        role: "user",
        parts: req.parts.map((p) => ("text" in p ? { text: p.text } : { inlineData: p.inlineData })),
      },
    ],
    config: {
      abortSignal,
      systemInstruction: req.system,
      responseMimeType: "application/json",
      temperature: req.temperature,
      maxOutputTokens: req.maxTokens,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      ...(req.search ? { tools: [{ googleSearch: {} }] } : {}),
    },
  });
  const meta = res.candidates?.[0]?.groundingMetadata;
  const searched = !!req.search && Boolean(meta?.webSearchQueries?.length || meta?.groundingChunks?.length);
  return { text: res.text ?? "", searched };
}
