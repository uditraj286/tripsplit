# ADR-0011: Clean travel-app design system (MakeMyTrip / District patterns)

**Status:** Superseded by ADR-0012 (supersedes ADR-0009 liquid glass and ADR-0010 landing)
**Date:** 2026-12-07
**Deciders:** Udit Raj (author)

## Context

Feedback said the frosted-glass landing still looked machine-made. The consumer travel and going-out apps Indian users trust most share one plain vocabulary:

- **MakeMyTrip:** a deep hero band, a white search widget with mode tabs and big-value fields, and offer carousels.
- **District by Zomato:** white cards on a light page, one violet brand colour, underlined tabs, photo carousels with meta lines and soft chips, and outlined filter chips.

Glass also costs contrast (text over blur) and GPU time on low-end phones.

## Decision

- **Surfaces:** solid white surfaces with 1px borders and small shadows on a `#f6f7fb` page, plus a dark theme.
- **Colour:** one brand violet (`#5b3df5`) for active tabs, chips and the main action. Green is kept for "settled" and money owed to you.
- **Type:** Inter only. Urbanist is dropped.
- **Class names:** the `.glass-*` names are kept and now point to solid styles, so markup did not churn.
- **Home:** the hero band holds a "Plan a trip" widget with mode tabs and FROM / TO / DATES / TRAVELLERS fields. It is followed by carousels (your trips, popular routes) and facts drawn from the demo.
- **Trip chrome:**
  - Desktop has a top bar with a trip switcher and search, plus underlined section tabs.
  - Phones have a labelled bottom tab bar with a central add button.
- **Map:**
  - Esri World Street Map / Dark Gray tiles (no key; Carto's free tiles now need one), branded pins, and cased route lines with leg badges.
  - The map and stop list stay in sync. Phones get a full-screen map.

## Options considered

|                        | Keep glass               | Hybrid (glass in trips) | Clean everywhere (chosen)         |
| ---------------------- | ------------------------ | ----------------------- | --------------------------------- |
| Professional feel      | Low: reads as a template | Mixed                   | High: matches the apps users know |
| Contrast / performance | Weakest                  | Medium                  | Best                              |
| Effort                 | None                     | Medium                  | Medium: mostly token changes      |

## Consequences

- The pages look consistent and familiar. Axe contrast is easier to pass.
- The generated travel photos carry the personality, so they must stay high quality.
- The Esri tile host `server.arcgisonline.com` replaces OpenStreetMap's in the CSP `img-src` (no key, attribution shown).
