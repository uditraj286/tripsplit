# ADR-0012: Night-glass dashboard look, orange brand, live recommendations and moving vehicles

**Status:** Accepted
**Date:** 2026-12-07
**Deciders:** Udit (product owner), engineering

## Context

The team chose a dark analytics dashboard as the reference: glass cards on a near-black page, a segmented pill navigation, KPI tiles with a round ↗ button and a change chip, a highlighted "Insights" card, a heatmap, a donut and a segmented gauge. They asked for the same look on every page, the home page included, and on every device. They also asked for:

- the new TripSplit logo, with orange as the brand colour;
- an assistant that recommends next steps from the trip's live data;
- a map that shows the booked vehicle moving along each leg (the map itself is now described in ADR-0013);
- a fix for "Ideas" on the Route page, which always failed.

**Root cause of the Ideas failure.** With `NEXT_PUBLIC_TRIPSPLIT_STORAGE=local` and a Firebase project configured, nobody signs in. `verifyCaller` still requires an ID token, so every AI route answered 401:

- `StopIdeas` showed that error;
- `AskBar` hid it by falling back to the offline parser, so Gemini never answered.

## Decision

1. **AI calls sign in anonymously when needed.** `postAi` waits for `authStateReady()` and signs in anonymously if no one is signed in, so the server's token check stays in place. Curated notes move to `lib/ai/curated.ts` so the browser can fall back to them: Ideas never shows an error.
2. **Night-glass tokens.**
   - Dark is the default.
   - The page is `#0a0a0f` with a fixed orange glow.
   - `.glass*` surfaces are translucent with `backdrop-filter`, a hairline edge and a top highlight.
   - Light mode keeps the same structure as frosted white glass on a warm off-white page.
3. **Brand.**
   - Logo: an orange tile with a white road, a plane and a red horizon, as SVG; also used as `app/icon.svg`.
   - Accent:
     - light mode: `#c2410c`, AA on white;
     - dark mode: `#fb923c`;
     - main buttons: an orange gradient with near-black text (≥ 7:1).
   - Change chips are lime or red, always with an arrow and words.
4. **Layout.**
   - A floating glass app bar with centred pill tabs, and a floating glass tab bar on phones.
   - The Overview follows the reference grid:
     - three KPI tiles;
     - a heatmap of days against categories, with a time-of-day split;
     - a daily-spend area chart;
     - the assistant;
     - the Insights card;
     - "Who paid" (a donut);
     - "Settled so far" (a gauge);
     - "Trip health" (meters).
   - The home page has the same app bar, the headline beside a live preview built from the demo trip's real numbers, the Plan a trip card, and glass carousels.
5. **Recommendations are code, not AI.**
   - `lib/ai/recommend.ts` ranks next steps: whom you owe, who owes you, the next stop's ideas, over-budget categories, who hasn't paid, the top category, spending spikes and untagged expenses.
   - Gemini only answers when a person taps an "ask" item, and only from `tripSummary`.
   - All dashboard numbers come from `lib/dashboard.ts`, which is pure and tested.
6. **Moving vehicles.**
   - "Play route" moves the leg's own mode icon along the line: planes follow the flight arc and turn with `headingAt`; road and rail icons face the direction of travel.
   - Each leg's time comes from `travelMs(km)`.
   - The matching leg ticket is highlighted, and a status chip reads, for example, "Train · Delhi → Jaipur · ~4 h 54 min".
   - Under reduced motion the tour jumps from stop to stop.

## Options considered

| Option                                 | Pros                                                      | Cons                                                                             |
| -------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Keep the flat white style (ADR-0011)   | Cheapest to render                                        | Not the requested look                                                           |
| **Night glass, dark default (chosen)** | Matches the reference; one token set themes the whole app | `backdrop-filter` costs GPU time; contrast must be checked on translucent layers |
| Glass only on the home page            | Less work                                                 | Inconsistent between the home page and the app                                   |

## Consequences

- Changing the glass tokens restyles every page; the class names `.glass*` are unchanged.
- axe cannot always compute contrast on gradients and translucent layers ("incomplete"), so key text pairs were checked by hand against the solid fallbacks.
- **To revisit:** lower the blur on low-end phones if scrolling stutters.
