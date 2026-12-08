import { z } from "zod";
import { firstValid } from "@/lib/ai/failover";
import { geminiChat, geminiKeys, geminiModels } from "@/lib/ai/gemini";
import { groqChat, groqKeys, textModels, visionModels, type AiKey, type Part } from "@/lib/ai/groq";
import { inOrder, noteFailure, noteSuccess } from "@/lib/ai/keyHealth";
import { errorMessage, logWarn } from "@/lib/log";

export type { Part } from "@/lib/ai/groq";

type AskOpts = {
  system: string;
  parts: Part[];
  deadlineMs?: number;
  temperature?: number;
  maxTokens?: number;
  /** Ask Gemini first (the trip chat), with Groq as the backup. Default: Groq only. */
  gemini?: boolean;
  /** With `gemini`: try Gemini with live Google Search first (questions about today). */
  search?: boolean;
};

type Provider = "groq" | "gemini";

/** One model on one key. Health is tracked per route, because each model has its own daily allowance. */
export interface Route {
  provider: Provider;
  /** Gemini with Google Search. Tracked under its own name: running out of search leaves plain calls working. */
  search?: boolean;
  key: AiKey;
  model: string;
  name: string;
}

export function routesFor(
  models: readonly string[],
  keys: readonly AiKey[] = groqKeys(),
  provider: Provider = "groq",
): Route[] {
  return models.flatMap((model) =>
    keys.map((key) => ({ provider, key, model, name: `${key.name} · ${model}` })),
  );
}

const CALL = { groq: groqChat, gemini: geminiChat } as const;

/** Pull the JSON object out of a reply, even if a model wraps it in a code fence or a sentence. */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in the reply");
  return JSON.parse(text.slice(start, end + 1));
}

/** Today's date as words, so the model knows what "now" and "this month" mean. */
export const todayLine = (now = new Date()): string =>
  `Today is ${new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" }).format(now)}.`;

/** Per-attempt cap, so a stalled model hands over to the next one. */
const ATTEMPT_MS = 8_000;
const SEARCH_MS = 12_000;

/** The reply must be one JSON object of this shape; the schema is spelled out so any model can follow it. */
export const jsonRule = (schema: z.ZodType): string =>
  `Reply with one JSON object only, no other text, matching this JSON Schema: ${JSON.stringify(z.toJSONSchema(schema))}`;

type Answer<T> = { data: T; model: string; searched: boolean };

/** Try each route in turn (healthy ones first) until one returns JSON of the right shape. */
function tryRoutes<T>(
  routes: readonly Route[],
  schema: z.ZodType<T>,
  opts: AskOpts,
  deadline: number,
): Promise<Answer<T> | null> {
  return firstValid(inOrder(routes, false), {
    deadline,
    // A live search takes longer; and starting a plain backup after 3 s would beat it and lose the live facts.
    attemptMs: opts.search ? SEARCH_MS : ATTEMPT_MS,
    hedge: !opts.search,
    request: async (route, signal) => {
      const reply = await CALL[route.provider](
        route.key,
        {
          model: route.model,
          system: `${opts.system}\n${jsonRule(schema)}`,
          parts: opts.parts,
          temperature: opts.temperature ?? 0.2,
          maxTokens: opts.maxTokens ?? 800,
          search: route.search,
        },
        signal,
      );
      const parsed = schema.safeParse(extractJson(reply.text));
      if (!parsed.success || signal.aborted) return null;
      noteSuccess(route.name, false);
      return { data: parsed.data, model: route.model, searched: !!reply.searched };
    },
    onFailure: (route, err) => {
      const failure = noteFailure(route.name, errorMessage(err), false);
      logWarn("ai", `AI request on ${route.key.name} (${route.model}) failed (${failure})`);
    },
  });
}

/**
 * Ask the model for JSON that must match `schema`, within an overall deadline. Returns null on any failure, so
 * every caller has a deterministic fallback. The model only ever suggests: nothing it returns is trusted as money
 * or saved without the person confirming it. No web search (ADR-0022): answers come from the model's knowledge.
 *
 * With `gemini`, Gemini's models go first and Groq's follow, so a Gemini quota error or outage still gets an
 * answer at once from the next route. With `search` too, Gemini with Google Search goes first of all; `searched`
 * says whether a live search really ran, so the caller can say when it couldn't check today's facts.
 */
export async function askJson<T>(schema: z.ZodType<T>, opts: AskOpts): Promise<Answer<T> | null> {
  const hasImage = opts.parts.some((p) => "inlineData" in p);
  const groq = routesFor(hasImage ? visionModels() : textModels(), groqKeys());
  const gemini = opts.gemini ? routesFor(geminiModels(), geminiKeys(), "gemini") : [];
  // Google Search has one allowance per key, shared by every model: search on the first model only.
  const live = opts.search
    ? gemini
        .filter((r) => r.model === gemini[0]?.model)
        .map((r) => ({ ...r, search: true, name: `${r.name} · search` }))
    : [];
  const routes = [...live, ...gemini, ...groq];
  if (routes.length === 0) return null;
  const deadline = Date.now() + (opts.deadlineMs ?? 15_000);
  return tryRoutes(routes, schema, opts, deadline);
}
