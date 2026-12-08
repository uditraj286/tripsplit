/**
 * The only AI provider: Groq's OpenAI-compatible API, called with fetch (ADR-0022). Keys stay on the server.
 *
 * Models are chosen for the free plan, where every model has its own allowance (about 1,000 requests and
 * 200,000 tokens a day, 8,000 tokens a minute):
 * - Qwen 3.8 answers chat, place ideas, expense text and bill photos. It is fast, uses few tokens and reads images.
 * - GPT-OSS 20B, then 120B, back up Qwen for text, so one model running out never stops the app.
 * No web search (ADR-0022): Groq's search reads whole pages and used about 49,000 tokens a search on the free plan.
 */
export interface AiKey {
  apiKey: string;
  /** What logs show ("key 1"): never the key itself. */
  name: string;
}

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

export interface ChatRequest {
  model: string;
  system: string;
  parts: Part[];
  temperature: number;
  maxTokens: number;
  /** Gemini only: ground the answer in a live Google Search. */
  search?: boolean;
}

export interface ChatReply {
  text: string;
  /** True only when a live search really ran. */
  searched?: boolean;
}

const URL = "https://api.groq.com/openai/v1/chat/completions";

export const TEXT_MODEL = "qwen/qwen3.8-27b";
export const BACKUP_MODELS = ["openai/gpt-oss-20b", "openai/gpt-oss-120b"] as const;

let keys: AiKey[] | undefined;

/** GROQ_API_KEY, then GROQ_API_KEY_2. Empty when none is set or in mock mode: the app then uses rule-based answers. */
export function groqKeys(): AiKey[] {
  if (keys) return keys;
  const raw = [process.env.GROQ_API_KEY, process.env.GROQ_API_KEY_2].map((k) => k?.trim() ?? "");
  keys =
    process.env.TRIPSPLIT_MOCK_AI === "1"
      ? []
      : [...new Set(raw.filter(Boolean))].map((apiKey, i) => ({ apiKey, name: `key ${i + 1}` }));
  return keys;
}

/** Qwen first (or GROQ_MODEL), then the GPT-OSS models as backups. */
export function textModels(): string[] {
  const first = process.env.GROQ_MODEL || TEXT_MODEL;
  return [first, ...[TEXT_MODEL, ...BACKUP_MODELS].filter((m) => m !== first)];
}

/** Models that can read a photo. */
export const visionModels = (): string[] => [TEXT_MODEL];

const isGptOss = (model: string) => model.startsWith("openai/gpt-oss");

function content(parts: Part[]) {
  if (parts.every((p) => "text" in p)) return parts.map((p) => ("text" in p ? p.text : "")).join("\n");
  return parts.map((p) =>
    "text" in p
      ? { type: "text", text: p.text }
      : {
          type: "image_url",
          image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` },
        },
  );
}

type Completion = { choices?: { message?: { content?: string } }[] };

/** The reply text. */
const readReply = (json: Completion): ChatReply => ({ text: json.choices?.[0]?.message?.content ?? "" });

/**
 * One request. Throws with the status and Groq's message on failure ("429 Rate limit reached…"), so the caller
 * can tell a used-up allowance from a busy server.
 */
export async function groqChat(key: AiKey, req: ChatRequest, signal: AbortSignal): Promise<ChatReply> {
  const body = {
    model: req.model,
    messages: [
      { role: "system", content: req.system },
      { role: "user", content: content(req.parts) },
    ],
    temperature: req.temperature,
    // GPT-OSS thinks before it answers, and that counts toward the reply limit.
    max_completion_tokens: req.maxTokens + (isGptOss(req.model) ? 500 : 0),
    // Keep thinking short: it costs tokens from the daily allowance.
    reasoning_effort: isGptOss(req.model) ? "low" : "none",
    response_format: { type: "json_object" },
  };
  const res = await fetch(URL, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${key.apiKey}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`${res.status} ${detail.slice(0, 300)}`);
  }
  return readReply((await res.json()) as Completion);
}

/** Brief pause before retrying after an overload error. */
export const backoff = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
