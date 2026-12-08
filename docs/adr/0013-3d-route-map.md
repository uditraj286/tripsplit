# ADR-0013: Photoreal-style 3D route map with nearby sights

**Status:** Accepted
**Date:** 2026-12-07
**Deciders:** Udit (product owner), engineering

## Context

The team shared a reference image of a modern map app. It shows:

- a tilted aerial view of a real city, with haze and low cloud;
- frosted round controls;
- a floating white card with chips and "550 m · 5 min";
- photo-stack markers (later replaced by glass discs at the team's request);
- a dashed planned route and a solid travelled one;
- a "134 m left" chip.

They asked for the route map to match it, "like Google and Apple Maps", load fast, and show the places tourists visit. After trying real photo markers, the team asked to take place photos off the map for a cleaner view.

**Constraints:**

- A hackathon build.
- Keys stay out of git.
- A strict nonce-based CSP: no inline scripts.
- The map is one page of a mobile-first app, so the first view must stay light.

## Decision

- **Rendering: one MapLibre GL map with three looks.**
  - **Satellite** is the default and free. It uses Esri World Imagery over AWS open terrain (exaggeration 1.3), with 3D building extrusions from OpenFreeMap and labels from OpenFreeMap's dark style.
  - **Map** is free: OpenFreeMap vector streets with hill shading.
  - **3D city** shows only when `NEXT_PUBLIC_GOOGLE_MAPS_KEY` is set. It draws Google Photorealistic 3D Tiles with a deck.gl `Tile3DLayer` inside the same WebGL context, interleaved so the route and pins stay on top. deck.gl, loaders.gl and the Draco decoder are lazy-loaded only when someone picks this look.
- **Sights: Wikipedia, through our own `/api/sights`.**
  - It uses GeoSearch within 10 km with short descriptions. It's free, needs no key, and the text is CC BY-SA, credited on the card. No place photos are shown.
  - Results are filtered to real sights (forts, palaces, temples, museums, gardens, lakes, markets) and leave out schools, constituencies, stations, hotels and the like. They are ranked by distance.
  - Coordinates are rounded to about 1 km before they leave our server. Answers are cached for a day and rate-limited.
- **Look and feel:**
  - Smoky-glass controls with white icons, so they read on any imagery.
  - A CSS haze and cloud layer.
  - Frosted glass stop discs with the stop number (amber for the next stop) and an amber badge counting that stop's expenses.
  - Small icon bubbles for sights (fort, temple, museum…), shown from zoom 10.5.
  - A floating white card for a stop (status, spend, leg distance and time, Ideas) or for a sight (kind icon, description, walking time, Read more).
  - Travelled legs are solid amber; upcoming legs are dashed white.
  - A "km left" chip.
- **Route playback:** The map shows one active vehicle made from optimized ChatGPT Images artwork. Train and metro
  coaches stay coupled as they follow the engine. Static leg labels give the mode and distance.
  When the leg fits at a readable scale, the camera stays put while the vehicle crosses the view. On longer legs,
  one MapLibre pan follows the vehicle at a steady tilt, bearing and zoom. MapLibre eases the terrain elevation
  during the pan. Stop cancels both animations. With reduced motion, playback shows each arrival in a still frame.
- **Speed:**
  - The map is built only when it scrolls into view.
  - Terrain turns on from zoom 5.
  - `pixelRatio` is at most 2, tile fades are short, and there are no world copies.
  - Looks switch with `setStyle` instead of rebuilding the map.

## Options considered

### A. Google Photorealistic 3D Tiles (Map Tiles API)

| Dimension   | Assessment                                                                                    |
| ----------- | --------------------------------------------------------------------------------------------- |
| Complexity  | Medium: deck.gl overlay, Draco decoder, attribution                                           |
| Cost        | Needs a Maps Platform key with billing; a free monthly credit, then pay per root-tile session |
| Look        | Closest to the reference: true photoreal meshes                                               |
| Familiarity | New to the team                                                                               |

**Pros:** matches the reference.
**Cons:**

- Needs a standard Maps Platform API key ("AIza…") with the Map Tiles API enabled.
- Bound "AQ." credentials are rejected with "API keys are not supported by this API".
- The CSP needs `tile.googleapis.com`, `www.gstatic.com` and `'wasm-unsafe-eval'`, which are added only when the key is set.

### B. Apple MapKit JS

| Dimension   | Assessment                                                         |
| ----------- | ------------------------------------------------------------------ |
| Complexity  | Medium: a JWT token server                                         |
| Cost        | Paid Apple Developer membership                                    |
| Look        | Satellite and flyover are not available as photoreal 3D on the web |
| Familiarity | None                                                               |

**Cons:** can't produce the reference look in a browser. Rejected.

### C. Google Maps JavaScript `gmp-map-3d`

- Native photoreal and simple.
- But it's a second map engine with its own markers, so our pins, route styling and Play route would need rewriting.
- It also needs Google's script origins added to the CSP.
- Rejected in favour of one engine.

### D. MapLibre + Esri imagery + AWS terrain (chosen default)

| Dimension   | Assessment                                                               |
| ----------- | ------------------------------------------------------------------------ |
| Complexity  | Low: existing engine                                                     |
| Cost        | Free, no keys                                                            |
| Look        | Real satellite photos with 3D relief and buildings; not photoreal meshes |
| Familiarity | Already in use                                                           |

## Trade-off analysis

- Only Google's tiles give the photoreal city, but they need billing and a correct key.
- The hybrid gives everyone a fast, free, real-imagery map and turns photoreal on with one environment variable. Nothing else in the code changes.
- Wikipedia is a free, keyless source of named sights with coordinates and descriptions. Google Places would need the same billing key and has stricter caching terms.

## Consequences

- **Easier:**
  - sights at every stop with no setup;
  - photoreal is a configuration switch.
- **Harder:**
  - two rendering paths to test;
  - Wikipedia coverage is uneven for small towns, so the marker falls back to the stop's initial on a tinted tile.
- **Found during build:** MapLibre's ground fog (`fog-ground-blend`) turned the whole globe black. The sky now has only colour and a horizon glow, and the haze is drawn in CSS.

## Action items

1. [x] Satellite, Map and 3D city looks; lazy deck.gl layer; CSP per look.
2. [x] `/api/sights` with filtering, caching and tests; icon markers and cards.
3. [ ] Add a standard Maps Platform key ("AIza…", with the Map Tiles API enabled and restricted to the site's referrers) as `NEXT_PUBLIC_GOOGLE_MAPS_KEY`, then verify the 3D city look in the browser.
