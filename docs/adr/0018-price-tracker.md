# ADR-0018: Price tracker built from cited searches and fares the group saw

**Status:** Accepted
**Date:** 2026-12-08

## Context

Groups compare fares by opening redBus, IRCTC, MakeMyTrip and others one after another. We want one place per leg
that shows the best deal, says whether it is a good price and when to book, the way price trackers do for shopping.

Those trackers work because they are browser extensions that read the pages you visit, and they have years of scraped
history. Indian booking sites offer no free price APIs. Scraping them breaks their terms, is blocked from cloud IPs
within hours, and would put the app at risk.

## Decision

Build the tracking experience from legal sources, with all judgement in plain, tested code:

1. **Live search.** `POST /api/ai/prices` asks Gemini with Google Search grounding for published fares. A fare is kept
   only if the search actually ran, its page is `https` on an allow-listed booking host, and it sits within a sanity
   band around our rate-card estimate. Results are cached (see "Saving Gemini calls"). Without a key or quota the route says so and
   the app asks people to add a fare instead; it never makes one up.
2. **Fares the group saw.** Coming back from a booking site, the "Booked it?" prompt asks for the price seen. Anyone
   can also log a fare. Fares live in `tripsplit_trips/{tripId}/prices`, shared live with every member.
3. **The rate-card band** (ADR-0017) anchors the verdict when there is little history and throws out typos.

`lib/engine/deals.ts` decides everything: sanity checks, the cheapest fresh fare per site (48 hours), the
good / fair / high verdict (25th and 75th percentiles of the last 30 days, or the band's middle), the trend, booking
advice (IRCTC's 60-day window and Tatkal timings, late flight rises, weekend buses) and the price alert.

### Never empty, never invented

- Until a real fare arrives, every booking site for the leg shows our own rate-card range (the band around the
  ADR-0017 estimate), labelled "Our estimate · not a live fare", with a link to check the live price there. The
  first real fare replaces the estimates.
- When live search gives nothing, the note says why in plain words: no key on the server, the key's Google Search
  allowance is used up for the day (a 429 on every model with search, while plain answers still work), or a
  one-off failure. A plain answer without search is never shown as a fare.

### Live updates, only when asked

- Fares and alerts live in one live subscription per trip, so a fare anyone logs shows up for the whole group at
  once, without a reload.
- A live search runs only when someone taps "Scan prices" on a leg, and only for that leg. Opening the tracker or
  the route page never searches. Before the first tap the tracker says so, and the "Live" badge appears only once
  the leg has a fare a search found.
- A repeat search can return the same cached fares; `newQuotes` drops fares already saved from that search.

### Saving Gemini calls

Google Search grounding has its own small quota, so each search is made to count:

| Rule                                                                                                                                                             | Where                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Search only trains, buses, flights and ferries, dated today or later (or undated). Cabs, bikes, metro and walking use our estimates                              | `scanBlock`, `pricesBodySchema` |
| No automatic search: one tap, one leg                                                                                                                            | `PriceTracker`                  |
| A leg with a searched fare from the last 6 hours (anyone on the trip) isn't searched again; the button shows "Searched 2 h ago"                                  | `scanBlock`, `REUSE_MS`         |
| Exactly one call per search: the configured model with search, no fallback chain, no retry without search                                                        | `searchOnce`                    |
| Small calls: a two-sentence system prompt, at most 5 fares, 350 output tokens (was 900), minimal thinking                                                        | `searchOnce`                    |
| Found fares are cached on the server for 6 hours per route, way and date; empty or failed answers for 10 minutes                                                 | `scanPrices`                    |
| The same search asked twice at once shares one call                                                                                                              | `scanPrices` (in-flight map)    |
| After a 429 no search call at all for 60 minutes, for every route; after a 503 or timeout, 5 minutes                                                             | `scanPrices` (breaker)          |
| The trip cost card has no whole-trip search: "Live fares, one leg at a time" has one button per leg, which opens that leg's tracker and searches only that leg   | `LiveFarePicker`, `legScan`     |
| "Live prices" in the chat is answered on the device with one button per leg (or just the leg the question names); a tap runs the same cached leg search          | `livePriceReply`, `runAction`   |
| Open chat questions use Google Search only when they need today's facts (weather, opening hours, events, fares, delays); tips, plans and packing are plain calls | `needsWeb` in `tripChat.ts`     |
| Place ideas are cached for 24 hours per place (was 6)                                                                                                            | `suggest.ts`                    |

Expected calls for a typical 5-stop trip (4 legs, 3 of them by train, bus or flight): **0** when nobody taps Scan
prices, **1** when someone checks one leg (say Patna → Delhi on a Patna → Jaipur trip), and **at most 3 in any 6
hours** when the group checks every leg, however many people have the trip open. The trip cost card and the chat
used to send one search-grounded prompt for every leg and every hotel at once; they now go through the same
one-leg search, and ordinary chat questions no longer use the search quota at all.
Before this change, opening the tracker searched by itself and again every 15 minutes, and each search could try
four models plus a retry without search, so an open tab could make dozens of calls an hour.

## Options considered

| Option                         | Complexity | Cost                | Risk                       |
| ------------------------------ | ---------- | ------------------- | -------------------------- |
| Scrape booking sites           | High       | Proxies             | Terms, blocking, breakage  |
| Paid fare APIs                 | Medium     | Per call, contracts | Not available in time      |
| Browser extension              | High       | None                | Separate install, review   |
| **Cited search + group fares** | Medium     | Gemini quota        | Coverage depends on search |

## Consequences

- Works today without any partner, and gets better as the group logs fares.
- Live search coverage depends on what search pages publish; the UI says when it found nothing.
- Firestore rules gain a `prices` match: members read and create fares, any member may update the alert document,
  admins delete. Field allow-lists and size caps keep documents small.
- Privacy: only place names, the way of travel, the date and our estimate are sent to Gemini. No names or emails.

## Follow-ups

- Switch to official partner fare APIs if one becomes available.
- Push alerts when the tab is closed.
