import { z } from "zod";
import { CATEGORIES } from "@/lib/domain/types";

const name = z.string().max(40);

/** Body the browser sends with plain-words input. Names and ids come from the trip; the server maps names → ids. */
export const parseBodySchema = z.object({
  text: z.string().trim().min(1).max(400),
  meUid: z.string().max(64),
  members: z.array(z.object({ uid: z.string().max(64), name })).max(50),
  stops: z.array(z.object({ id: z.string().max(64), name: z.string().max(80) })).max(60),
});
export type ParseBody = z.infer<typeof parseBodySchema>;

export const receiptBodySchema = z.object({
  image: z.string().min(100).max(4_000_000),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/heic"]),
});

export const llmReceiptSchema = z.object({
  title: z.string().max(80).nullable(),
  /** Total exactly as printed, e.g. "2,400.00". Parsed by code. */
  totalText: z.string().max(30).nullable(),
  currency: z.string().max(3).nullable(),
  date: z.string().max(20).nullable(),
  category: z.enum(CATEGORIES).nullable(),
  merchant: z.string().max(80).nullable(),
});

export const suggestBodySchema = z.object({
  place: z.string().trim().min(1).max(80),
  days: z.number().int().min(0).max(30).default(1),
});

export const llmSuggestSchema = z.object({
  see: z.array(z.object({ name: z.string().max(80), why: z.string().max(160) })).max(5),
  eat: z.array(z.object({ name: z.string().max(80), why: z.string().max(160) })).max(5),
  bestTime: z.string().max(200),
  tip: z.string().max(200),
});
export type Suggestions = z.infer<typeof llmSuggestSchema>;

export const travelIdeasSchema = z.object({
  data: llmSuggestSchema,
  /** ai = the model with a live web search; model = the model alone (search allowance busy); curated = our notes. */
  source: z.enum(["ai", "model", "curated"]),
});
export type TravelIdeas = z.infer<typeof travelIdeasSchema>;

export const CHAT_LINKS = ["balances", "expenses", "route", "settle"] as const;

/** Open questions for the trip assistant: the question, a few earlier turns and the browser's facts sheet. */
export const chatBodySchema = z.object({
  question: z.string().trim().min(1).max(400),
  facts: z.string().max(6000),
  history: z
    .array(z.object({ q: z.string().max(400), a: z.string().max(400) }))
    .max(4)
    .default([]),
});
export type ChatBody = z.infer<typeof chatBodySchema>;

export const llmChatSchema = z.object({
  answer: z.string().max(1200),
  link: z.enum(CHAT_LINKS).nullable().optional(),
});

export const chatAnswerSchema = z.object({
  answer: z.string().max(1200),
  link: z.enum(CHAT_LINKS).nullable().optional(),
  source: z.enum(["ai", "model", "assistant"]),
});
export type ChatAnswer = z.infer<typeof chatAnswerSchema>;
