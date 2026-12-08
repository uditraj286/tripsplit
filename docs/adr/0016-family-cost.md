# ADR-0016: Family link and trip cost estimate

**Status:** Accepted
**Date:** 2026-12-08

## Context

Group travellers in India want parents to follow the trip, and want a rough budget
before booking. We have a few hours before submission, so each feature must reuse the existing engine and work in both
storage modes (Firestore and local).

## Decision

- **Family link as a capability URL.** `trip.familyToken` is 24 random URL-safe characters (about 143 bits). The
  public doc `tripsplit_family/{token}` holds only the route, stop times, dates and first names. Rules allow `get`
  for anyone (never `list`), and allow writes only from members of that trip while its `familyToken` matches. Every
  member's browser rewrites the doc only when its fingerprint differs, so an unchanged trip causes no writes.
  Turning the link off deletes the doc.
- **Cost estimate is code; live prices are opt-in.** `engine/estimate.ts` adds the fare table for each leg, rooms
  for two, food and local spending from cited typical prices, for INR trips only. "Check live prices" opens the
  assistant with a question that always goes to the Google-Search-grounded answer. Its wording is never used as
  a number in the app.
- **Booking links, not scraped prices.** IRCTC, redBus and airline fares need paid partner APIs, so each leg links
  to the right site with the route filled in. Only place names and a date go into the link.

## Consequences

- `firestore.rules`: the TripSplit block allows `familyToken` on trip updates, and adds the
  `tripsplit_family` match. These rules must be deployed before the family link works in cloud mode.
- Anyone holding a family link can read that trip's route until an admin turns it off. This is the intended
  trade-off: parents need no account.
