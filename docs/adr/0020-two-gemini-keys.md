# ADR-0020: Two Gemini keys with instant failover

**Status:** Accepted
**Date:** 2026-12-08

## Context

One Gemini key ran out of its Google Search quota (429) and was often overloaded (503) or slow, so the chat and
the price tracker fell back to estimates. A second key can answer when the first can't.

## Decision

- `geminiKeys()` reads `GEMINI_API_KEY` and `GEMINI_API_KEY_2` (server-side only; logs name them "key 1" and
  "key 2", never the value).
- Every call goes to the healthiest key first. When a key fails, the **same request moves to the next key at once**,
  with the same model and no pause, before the model fallback chain is tried.
- `keyHealth.ts` remembers failures per key: out of search quota, search is skipped on that key for 60 minutes but
  plain calls still use it; plain quota 2 minutes; overload or timeout 30 seconds; a rejected key 6 hours. A key
  that answers is healthy again at once.
- Fare search (`scanPrices`) only uses keys that are healthy for search, and the 60-minute breaker trips only when
  every key has failed.

We chose failover over racing both keys at once: racing would double token use, which ADR-0018 works to avoid.

## Consequences

- A 429 or 503 on one key costs one fast failed call instead of an estimate.
- Two keys from the same Google Cloud project share one quota, so the second key helps with quota only if it comes
  from a different project. It still helps with overload and slow answers.
- Health is in memory per server instance and resets on deploy.
