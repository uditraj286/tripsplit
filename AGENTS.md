# AGENTS.md: TripSplit project handbook

Read this file before touching the code. It is the shared context for every coding agent (Codex, Claude Code,
Cursor…) and new teammates: what TripSplit is, how it is built, the rules, and where the work stands.

---

## 1. What TripSplit is

TripSplit is a group-travel app: **plan a multi-stop trip together and split its costs fairly.** It is built for the
**GDG IIT Patna × Hack2Skill PromptWars hackathon** ("TripSplit" challenge). Deadline: **8 Dec, 18:00 IST**.

Judging criteria the code is designed around: **Code quality, Security, Efficiency, Testing, Accessibility,
Problem-statement alignment.** Submission: a public GitHub repo under 10 MB.

What it does:

- **Trips and people:** create a trip, invite friends with a join code / QR (`/join/[code]`), guest or signed-in.
- **Route:** stops in order (Delhi → Jaipur → Ajmer → Pushkar → Udaipur in the demo), each leg with a travel mode
  (train, metro, bus, ferry, car, flight, bike, walk), times, km and CO₂. A **3D route map** with a satellite look,
  terrain, nearby sights from Wikipedia, and **Play route**: the booked vehicle runs each leg on the ground.
- **Expenses:** add expenses (manual, natural-language "AskBar", or receipt photo via AI), multi-currency with FX,
  split equal / shares / exact / by stop eligibility.
- **Balances and Settle up:** who owes whom, minimal transfers, close the trip.
- **Overview and Insights:** dashboard (total cost, spend by stop, charts) and AI recommendations.

**Core principle: "the LLM explains, the math decides."** The AI (Gemini, Groq) only parses text and writes wording. Every number
(splits, balances, settlements, FX, km, CO₂) comes from deterministic, unit-tested code in `src/lib/engine`.

---

## 2. Tech stack

| Area       | Choice                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------- |
| Framework  | **Next.js 16.5** (App Router, Turbopack), React 19. `src/proxy.ts` (not middleware) sets CSP      |
| Language   | TypeScript strict (`noUncheckedIndexedAccess`), no `any`                                          |
| Styling    | Tailwind 3.4 + CSS tokens in `src/app/globals.css`, lucide-react icons                            |
| Validation | zod 4 on every boundary (API params/bodies, upstream payloads, localStorage)                      |
| AI         | Gemini (`@google/genai`) for the chat, Groq for the rest (ADR-0022), server-side, local fallbacks |
| Data       | Firebase (Auth + Firestore) or local storage (`lib/data/localRepo.ts`), same `repo` interface     |
| Map        | MapLibre GL 5 (globe), Esri World Imagery + AWS terrarium terrain + OpenFreeMap vector            |
| Optional   | Google Photorealistic 3D Tiles via lazy deck.gl `Tile3DLayer` (`route/photoreal.ts`)              |
| Tests      | Vitest (`tests/unit`), Playwright + axe (`tests/e2e`)                                             |
| Lint       | ESLint with SonarJS: cognitive complexity ≤ 15, regex complexity ≤ 20, no nested ternaries        |

---

## 3. Run it

```bash
npm install
cp .env.example .env.local   # fill in keys; never commit .env.local
npm run dev                  # the agent preview runs it on port 3300
```

| Command                                     | What it does                                                        |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `npm run lint`                              | ESLint (must be clean)                                              |
| `npm run typecheck`                         | `tsc --noEmit`                                                      |
| `npm test`                                  | Vitest unit tests                                                   |
| `npm run test:e2e`                          | Playwright + axe                                                    |
| `npm run check`                             | lint + typecheck + format check + coverage. Run before every commit |
| `npm run build`                             | Production build                                                    |
| `npm run images`                            | Re-encode `assets-src/**` PNGs to `public/img/**` WebP              |
| `node scripts/optimize-images.mjs vehicles` | Only the vehicle sprites                                            |

### Environment (`.env.local`, git-ignored)

| Variable                                             | Notes                                                                                                                                                                                                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`, `GROQ_API_KEY` (+ `_2`, `*_MODEL`) | Server-side only. Gemini: chat; Groq: the rest. Without them the local parsers are used                                                                                                              |
| `NEXT_PUBLIC_FIREBASE_*`                             | Web config. Without them everything stays on the device                                                                                                                                              |
| `NEXT_PUBLIC_TRIPSPLIT_STORAGE`                      | `local` forces local storage even with Firebase configured                                                                                                                                           |
| `NEXT_PUBLIC_GOOGLE_MAPS_KEY`                        | Optional. A standard **"AIza…"** Maps Platform key with the **Map Tiles API**, restricted to the site's referrers. Turns on the "3D city" look and widens the CSP. "AQ." keys are rejected by Google |

**Firebase project `stadiumos-ai` is shared with other apps.** In `firestore.rules`, edit **only** the block between
`// ===== BEGIN TripSplit rules =====` and `// ===== END TripSplit rules =====`. Never replace the file, never deploy
rules from an agent.

---

## 4. Project map

```
src/
  app/
    page.tsx                    landing / home (HomeView)
    join/[code]/                join a trip by code
    t/[tripId]/                 trip shell (layout.tsx) with tabs:
      page.tsx                  Overview dashboard
      route/                    stops, leg tickets, 3D RouteMap
      expenses/ balances/ settle/ insights/ people/
    api/ai/{parse,receipt,suggest}  AI routes (rate-limited, ID-token checked)
    api/fx/                     exchange rates
    api/geocode/                place search
    api/sights/                 Wikipedia GeoSearch → nearby sights (cached 24 h, coords rounded)
    globals.css                 tokens, glass styles, all map marker CSS (.ts-*)
  proxy.ts                      per-request nonce CSP (buildCsp)
  components/
    route/RouteMap.tsx          the map: looks, markers, sights, parked vehicles, Play route
    route/convoy.ts             vehicles as chains of flat top-down sprites that follow the line
    route/photoreal.ts          lazy Google 3D tiles layer
    route/map/                  MapChrome (controls, look switch, title, footer), StopCard, SightCard, useSights, kinds
    route/LegTicket.tsx StopForm.tsx StopIdeas.tsx ModeIcon.tsx
    expense/ settle/ overview/ home/ trip/ layout/ ai/ charts/ ui/
  lib/
    engine/                     money, split, allocate, balances, settle, fx, route (legs, km, CO₂), time, analysis
    domain/types.ts             Trip, Stop, Expense, Member, TravelMode…
    data/                       repo interface, localRepo, firestoreRepo, hooks, actions, demoSeed
    ai/                         gemini + groq clients, ask (failover), schemas, parse/receipt/suggest/recommend, local fallbacks
    security/                   csp, http (same-origin, body cap, rate limiters), idToken, rateLimit
    map3d.ts                    looks, statuses, kmLeft, routeFeatures, spendByStop, vehicleSrc
    mapGeometry.ts              legPath (flights arc), pointAlong, bearing, headingAt, travelMs
    places/sights.ts            parse + filter Wikipedia sights (pure, tested)
tests/unit/                     engine, scenario, map3d, mapGeometry, sights, places, ai…
docs/adr/                       0010 landing · 0011 design system · 0012 night-glass dashboard · 0013 3D route map
assets-src/                     source PNGs (git-ignored): vehicles/ (side view), vehicles-top/ (top-down)
public/img/vehicles/            side-view WebP sprites (leg badges); top/ = top-down sprites (map vehicles)
```

---

## 5. The route map (most recent work)

- **Looks:** Satellite (default, free), Map (OpenFreeMap streets + hillshade), 3D city (only with the Google key).
  Switched with `setStyle` + `transformStyle`; terrain from zoom ≥ 5. **Never add MapLibre `fog-ground-blend` / fog:
  it turned the globe black.** Haze is CSS (`.ts-map-haze`).
- **Markers:** glass stop discs (number + expense count), sight bubbles from zoom 10.5 (`.ts-near`), leg badges
  with a small side-view vehicle + km. Place photos were removed at the user's request: no photos on the map.
- **Vehicles (`convoy.ts`):** top-down 3D sprites made with gptimage (ChatGPT images), nose pointing up, laid flat
  on the ground with `rotationAlignment/pitchAlignment: "map"` and `setRotation(heading)`.
  - Train = engine + 4 coaches, metro = engine + 2; each coach sits on the line behind the one in front and turns
    with the track; coaches still "inside" the start station are hidden, so the train pulls out coach by coach.
  - Bike and walk have no top-down sprite and stand upright, mirrored when heading left.
  - **Parked vehicles:** each stop shows the vehicle that leaves it (last stop: the one that arrived), just past the
    disc; hidden when it would not fit in 45% of its leg at the current zoom, and during the tour (`.ts-touring`).
  - **Play route:** for each leg the camera flies to the start, then a **chase camera** (`chaseZoom`, pitch 62,
    bearing = heading) rides behind the vehicle with `jumpTo` every frame. Reduced motion jumps stop to stop.
- **Sizes** are in screen pixels (`CONVOY` table). Converting pixels to distance uses `kmPerPixel` (512-px tiles).

### Trip assistant (`components/ai/chat/`)

- One conversation per trip (`useTripChat`, provider in `TripShell`), shown two ways: the floating orb launcher on
  every trip page (`ChatLauncher`, a panel; a full sheet on phones) and the full-screen Ask TripSplit tab
  (`AssistantView`, card over a blurred photo of the next stop). Look: `.chat-*` in `globals.css`, orb `ChatOrb`.
- Routing (`planChat`): money, balances, route and next stop are answered locally and exactly; stop ideas use
  `/api/ai/suggest`; every other question goes to `/api/ai/chat` (Gemini, Google Search only for today's questions, Groq backup) with a facts sheet from
  `lib/ai/chatFacts.ts`. Names never leave the browser: travelers become "Traveler 1…n" in the facts, the question
  and the history, and `restoreNames` puts them back in the reply. See ADR-0014.

---

## 6. Rules

**Correctness**

- Numbers come from `lib/engine`, never from the LLM. Add logic there with a unit test.
- Money is integer minor units; FX conversions go through `engine/fx.ts`.
- Validate every boundary with zod.
- SonarJS limits: complexity ≤ 15 per function (split into helpers), regexes simple (split long alternations into
  several regexes), no nested ternaries, no nested template literals. No `import()` type annotations.
- React: no setState in effects for derived data; React Compiler lint rules are on. Fire-and-forget promises go
  through `runInBackground` (`lib/async.ts`), never `void promise`.

**Security**

- Keys stay server-side; only `NEXT_PUBLIC_*` reach the browser. Never put keys anywhere but `.env.local`, never
  commit `.env.local`, never echo a key in chat, logs or docs.
- API routes: rate limiters in `lib/security/http.ts`, same-origin checks, body caps, ID-token checks for AI.
- CSP is built per request in `lib/security/csp.ts`; add exact origins only; never `'unsafe-inline'` in script-src.
  Google 3D adds `tile.googleapis.com`, `www.gstatic.com` and `'wasm-unsafe-eval'` only when its key is set.
- Outbound calls from the server use a generic User-Agent and never carry user data; coordinates sent to third
  parties are rounded.
- User emails and names are private: never send them to outside services.

**Accessibility (WCAG 2.2 AA)**

- Real buttons, labels, `role="radiogroup"` for segmented controls, visible focus, colour never carries meaning
  alone, `prefers-reduced-motion` respected (the tour jumps, animations stop). Markers are built with
  `textContent` only, never HTML strings.

**Design**

- Night-glass look, orange brand (`bg-grad`), `.ts-glass` controls, sentence case, no emoji, no exclamation marks.
- Copy design patterns only: no third-party logos, brands or images.
- Check light and dark themes and 390 / 768 / 1440 px widths; no horizontal overflow.

**Process**

- Before finishing: `npm run lint && npm run typecheck && npx prettier --check . && npm test` (and `npm run build`
  for map or dependency changes; deck.gl must stay in its own lazy chunk).
- Commit only when the user asks; end commit messages with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` when Claude writes them.
- Record real decisions as ADRs in `docs/adr/` (next number: 0015).

---

## 7. Status

**Done:** trips, join codes, route with legs, expenses (manual, AI text, receipts), multi-currency, balances,
settle up, overview dashboard, insights, night-glass redesign, 3D route map with sights, ground-level vehicles with
parked vehicles and the chase-camera tour. Demo trip: `/t/ih0wh835fky6mqvvf2kp/route` (Rajasthan, 2–7 Dec).

**Open:**

- Add a valid "AIza…" Google Map Tiles key and verify the 3D city look in the browser (ADR-0013 action 3).
- Playwright e2e folder is empty: add flows (create trip → add expense → settle) with axe in both themes.
- Update ADR-0013 with the convoy vehicles and chase camera.
- Nothing from the map work is committed yet.

---

## 8. Gotchas

- `next dev` re-adds the block below; keep it.
- MapLibre positions markers by setting `transform` on the element: style an inner child, or use a 0×0 holder.
- Ground-aligned markers (`pitchAlignment: "map"`) keep their pixel size at every zoom, so check how they look
  both zoomed out (country) and zoomed in (city).
- gptimage writes relative paths under `/Users/udit/Downloads/PromptWars`; pass absolute `out` paths into
  `tripsplit/assets-src/...`, then run the image script.
- The browser preview may scale a 1440 px viewport down; reset to the desktop preset to read small details.

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
