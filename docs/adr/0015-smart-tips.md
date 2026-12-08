# ADR-0015: Smart tips for saving money and time

**Status:** Accepted
**Date:** 8 Dec

## Context

People asked for AI help on every page: where to spend, where to save, and which transport saves money and
time. A Gemini call on each page would:

- invent prices;
- use up the AI rate limit (12 requests a minute) and the key's quota;
- slow pages down;
- stop working whenever the key is missing.

## Decision

- **The numbers come from code.**
  - `lib/engine/transport.ts` compares every sensible mode for a leg on typical fares (`MODE_FARE`, rupees per km),
    speed and detour (`MODE_FACTS`), the fixed time for check-in or boarding, and CO₂.
  - It counts the people on the trip when the leg leaves.
  - It shows costs only for rupee trips.
- **`recommend()` takes a page** (overview, route, expenses or insights). New rules: cheaper transport, faster
  transport (legs over 6 hours), budget pace, and pricey categories.
- **`TipStrip`** shows up to three tips on Route, Expenses and Insights. **`LegSwap`** adds a Switch line under each
  leg ticket, which uses the existing rev-checked `updateStop`.
- **"Ask why"** opens the floating assistant with a ready question.
  - Transport questions about a leg are answered on the device, as a verdict plus option cards (`reply.compare`).
  - Other questions go to Gemini as before.

## Consequences

- Tips are instant, tested and work offline or without Gemini.
- Fares are estimates and are labelled as such. Revisit with live fare data if a provider becomes available.
