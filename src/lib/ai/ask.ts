import { z } from "zod";
import { ThinkingLevel } from "@google/genai";
import { backoff, geminiModels, getGemini, withTimeout } from "@/lib/ai/gemini";
import { errorMessage, logWarn } from "@/lib/log";

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

type AskOpts = {
  system: string;
  parts: Part[];
  deadlineMs?: number;
  temperature?: number;
  maxTokens?: number;
  /** Ground the answer in live Google Search results (current openings, weather, events, closures). */
  search?: boolean;
};

/** Pull the JSON object out of a reply. Search-grounded replies can wrap it in a code fence or a sentence. */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in the reply");
  return JSON.parse(text.slice(start, end + 1));
}

/** Today's date as words, so the model knows what "now" means when it searches. */
export const todayLine = (now = new Date()): string =>
  `Today is ${new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" }).format(now)}.`;

/** Per-attempt cap: a live search needs a little longer. */
const SEARCH_MS = { true: 10_000, false: 8_000 } as const;

type Gemini = NonNullable<ReturnType<typeof getGemini>>;

/** One model call. Throws on network, timeout or parse errors; returns null when the JSON has the wrong shape. */
async function attempt<T>(
  ai: Gemini,
  schema: z.ZodType<T>,
  opts: AskOpts,
  model: string,
  search: boolean,
  timeoutMs: number,
): Promise<T | null> {
  const res = await withTimeout(
    ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: opts.parts }],
      config: {
        systemInstruction: opts.system,
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(schema),
        temperature: opts.temperature ?? 0.2,
        maxOutputTokens: opts.maxTokens ?? 800,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        ...(search ? { tools: [{ googleSearch: {} }] } : {}),
      },
    }),
    timeoutMs,
  );
  const parsed = schema.safeParse(extractJson(res.text ?? ""));
  return parsed.success ? parsed.data : null;
}

/**
 * Ask Gemini for JSON that must match `schema`. Tries the model fallback chain within an overall deadline and
 * returns null on any failure, so every caller has a deterministic fallback. The model only ever suggests:
 * nothing it returns is trusted as money or saved without the person confirming it.
 *
 * Speed: minimal thinking, a short pause between retries, and a per-attempt cap. With `search`, the first
 * attempts use live Google Search; the final attempt drops search so a slow or failing search still answers.
 */
export async function askJson<T>(
  schema: z.ZodType<T>,
  opts: AskOpts,
): Promise<{ data: T; model: string } | null> {
  const ai = getGemini();
  if (!ai) return null;
  const deadline = Date.now() + (opts.deadlineMs ?? 15_000);
  const models = geminiModels();
  for (const [i, model] of models.entries()) {
    if (i > 0 && models[i - 1] === model) await backoff(250);
    const remaining = deadline - Date.now();
    if (remaining < 1_500) break;
    // Search on every attempt but the last, so a failing search still leaves one plain answer.
    const search = !!opts.search && i < models.length - 1;
    try {
      const data = await attempt(
        ai,
        schema,
        opts,
        model,
        search,
        Math.min(SEARCH_MS[`${search}`], remaining),
      );
      if (data !== null) return { data, model };
      logWarn("ai", `Model ${model} returned an unexpected shape`);
    } catch (err) {
      logWarn("ai", `Model ${model} failed: ${errorMessage(err)}`);
    }
  }
  return null;
}
