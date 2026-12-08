# ADR-0010: The landing page shows the product, not decoration

**Status:** Superseded by ADR-0011
**Date:** 2026-12-07
**Deciders:** Udit Raj (author)

## Context

The first liquid-glass landing page (ADR-0009) looked machine-made. It had a pill eyebrow, a gradient chip on one word of the headline, a stock skyline with a dashed flight path, a "slide to start" rocket button, and four equal photo-and-icon feature cards. Design write-ups on why pages "look AI generated" name these same patterns. They give three fixes:

- show the real interface instead of hero art;
- write copy that only fits this product (the "cover the logo" test);
- use an uneven bento grid with one clear lead tile instead of equal cards.

Judges spend about a minute on the landing page, so it has to explain TripSplit's edge on sight: fair splits for people who join late or leave early, and the fewest payments at the end.

## Decision

Rebuild `/` around the product itself.

- **Header:** logo, anchor links (How it works, Features, Join a trip), the theme toggle and a compact "Open demo" button.
- **Hero:**
  - Headline and copy specific to TripSplit ("Neha joined on Day 4, so she pays from Day 4").
  - One dark primary button and one secondary button.
  - A row of three checkable facts.
- **Hero preview:** real TripSplit UI pieces (a route ticket, a settle-up card and the member avatars) layered over a destination photo. Built from static demo numbers and labelled as one image for screen readers.
- **How it works:** three numbered steps, text only.
- **Features:** an uneven bento.
  - A wide route tile with the mode photos.
  - A late-joiner day strip.
  - A plain-words expense example.
  - A wide "12 → 3 payments" tile.
- **Join a trip** and **Your trips** keep their behaviour. Your trips appears only when the person has trips.
- **Footer:** what is stored where, the fact that the money maths is done by code, and the hackathon credit.

## Options considered

### A: Polish the existing hero (new colours and copy)

| Dimension       | Assessment                                          |
| --------------- | --------------------------------------------------- |
| Complexity      | Low                                                 |
| Cost            | Under an hour                                       |
| Distinctiveness | Low: the layout is still the generic hero + 4 cards |

### B: Product-led landing (chosen)

| Dimension       | Assessment                                           |
| --------------- | ---------------------------------------------------- |
| Complexity      | Medium: new static preview components                |
| Cost            | A few hours                                          |
| Distinctiveness | High: every tile shows something only TripSplit does |

### C: Animated screen recording in the hero

| Dimension       | Assessment                                                                          |
| --------------- | ----------------------------------------------------------------------------------- |
| Complexity      | Medium                                                                              |
| Cost            | Large video file, which strains the 10 MB repo budget, plus reduced-motion handling |
| Distinctiveness | High, but heavy, and goes stale whenever the UI changes                             |

## Trade-off analysis

Option B gets most of C's clarity for no extra weight: the preview is plain HTML and CSS, so it stays sharp, themes with dark mode, and costs no network requests. The catch is that its numbers are static, so they must match the demo trip. They are taken from the seeded Rajasthan trip.

## Consequences

- The landing page explains the two differentiators without a click.
- The preview cards must be kept in step with the real components' look.
- Revisit this if the demo data changes: the preview numbers are copied from it.
