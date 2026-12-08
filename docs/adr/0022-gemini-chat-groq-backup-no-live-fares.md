# ADR-0022: Gemini for the chat, Groq for the rest, and no live fare search

**Status:** Accepted (supersedes the live search in ADR-0018 and the Gemini-only setup in ADR-0020)
**Date:** 2026-12-08

## Context

Live fare search used Gemini with Google Search. On the free plan, the Google Search allowance ran out within a
day, and new keys from the same Google account shared it. We tried Groq's web search (`browser_search` on
GPT-OSS): one fare search read several pages and used about 49,000 tokens, against about 200,000 tokens a day per
model. That is roughly 8 fare searches a day for the whole app, and the test search still found no fares.

## Decision

- **No live fare search.** The price tracker, the cost card and the chat show our own estimates for each booking
  site, the booking links, and fares people on the trip log. The "Scan prices" button, the per-leg live picker,
  the chat's "check live fare" buttons and `/api/ai/prices` are gone. Asking the chat for "live prices" gets our
  estimate per leg and where to book, answered on the device.
- **Gemini answers the trip chat** (`lib/ai/gemini.ts`, `gemini-3.5-flash-lite` first). Only questions about
  today (weather, openings, events, delays: `needsWeb`) use Google Search, on the first model only, because every
  model shares one search allowance per key.
- **Groq backs up the chat and runs everything else** (`lib/ai/groq.ts`): place ideas, expense text and bill
  photos use Qwen 3.8 (fast, few tokens, reads images), with GPT-OSS 20B and 120B as backups. Place ideas don't
  search the web; they are cached for 24 hours.
- **One failover for both providers** (`lib/ai/ask.ts`). Each model on each key is a route with its own health,
  because each model has its own daily allowance. A failed route hands over at once; after a 429 the route rests
  for as long as the provider asks ("try again in 4m55s"), else 2 minutes (60 for search). A live search is never
  raced by a plain backup, so a slow search isn't beaten by an answer without today's facts.
- **No limit messages.** When the search can't run, a question about today opens with "What to expect at this
  time of year:" and gives the usual pattern, so it is never read as today's conditions.

## Consequences

- No AI call can spend tokens on fares, and the tracker never shows a guessed fare as live.
- The chat stays fast: plain questions answer in about 2 seconds, and Groq answers when Gemini is out of quota.
- Live facts in the chat return as soon as the Gemini key's Google Search allowance does (billing on, or a key
  from another Google account).
- Env: `GEMINI_API_KEY` (+ `_2`, `GEMINI_MODEL`) for the chat; `GROQ_API_KEY` (+ `_2`, `GROQ_MODEL`) for the rest.
  Both are server-side only. Without either, every feature falls back to rule-based answers.
