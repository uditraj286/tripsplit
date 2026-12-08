# ADR-0017: Compare and book with estimates and deep links

**Status:** Accepted
**Date:** 2026-12-08

## Context

People want to see what each way of travelling a leg costs, from different sites, and book it without leaving the
plan. IRCTC, redBus, Uber, Ola and Rapido have no free public price APIs; partner access is paid and approved case by
case. Scraping their pages breaks their terms and breaks without warning. The Gemini quota can run out.

## Decision

- Prices come from code: the existing fare table (`engine/transport.ts`) for trains, buses and flights, and a new cab
  rate card (`engine/fares.ts`) for Auto, Bike taxi, Mini, Sedan and SUV. Cab prices are ranges (±15%) because surge
  and traffic move them. Rupee trips only; no foreign guesses.
- Each option links to several booking sites with the route filled in where the site supports it. Cab links carry
  only the two map points.
- "Booked it? Log it" remembers the clicked leg in `sessionStorage` and, when the tab is visible again, offers a
  pre-filled expense. Nothing is saved until the person checks and saves it.
- "Check live prices" (Gemini with Google Search) stays the optional live check.

## Consequences

- Works offline, instantly and without keys; every number is unit-tested.
- Prices are estimates, said plainly in the UI. If a partner API becomes available, it can replace the rate cards
  behind `compareAndBook` without UI changes.
