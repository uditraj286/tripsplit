# Testing

Every push runs the same pipeline in CI (`.github/workflows/ci.yml`): secret scan (gitleaks, full history) → lint
(ESLint + SonarJS) → type check → formatting → unit tests with a coverage gate → dependency audit → production build
with Playwright end-to-end and axe accessibility tests.

```bash
npm run test:coverage   # 338 unit, component and API tests, with the coverage gate
npm run test:e2e        # 17 browser journeys + axe (WCAG 2.2 AA), light and dark themes
npm run check           # lint + types + formatting + coverage, as CI runs it
```

## What is tested where

| Layer                | What                                                                                                      | Tool                  |
| -------------------- | --------------------------------------------------------------------------------------------------------- | --------------------- |
| Money engine         | split, rounding, allocation, eligibility, balances, fewest-payments settlement, FX, route order, fares    | Vitest                |
| Golden scenario      | the problem statement's Rajasthan trip, exact totals (`scenario.test.ts`)                                 | Vitest                |
| Data layer           | every trip action against the real local store: create, join, members, route, expenses, settle, close     | Vitest                |
| API routes           | each handler called with a real `Request`: 400 / 401 / 403 / 413 / 415 / 429, fallbacks, caching          | Vitest                |
| Security             | nonce CSP (no `unsafe-inline` scripts), proxy, rate limiter, body caps, same-origin, token check, logging | Vitest                |
| AI                   | Gemini and Groq clients, failover, key health, markdown stripping, names never sent to a model            | Vitest + mocks        |
| Components           | every trip screen in the app shell; join, stop, expense, FX, settle, chat, family and home controls       | Vitest + RTL          |
| Screens and journeys | assistant, receipt scan, expenses → balances → settle, route, prices, family link, sign-in, keyboard-only | Playwright            |
| Accessibility        | axe on every tested page, both themes, phone size                                                         | Playwright + axe-core |

## Coverage gate

Unit coverage is measured on the logic (`src/lib/**`, every API route, the CSP proxy) and the React components. Current numbers:

| Scope        | Lines | Statements | Functions | Branches | Gate (CI fails below) |
| ------------ | ----- | ---------- | --------- | -------- | --------------------- |
| All logic    | 97%   | 96%        | 96%       | 87%      | 95 / 94 / 94 / 84     |
| Components   | 71%   | 69%        | 64%       | 61%      | 70 / 68 / 62 / 59     |
| Money engine | 100%  | 99%        | 100%      | 93%      | 99 / 99 / 100 / 92    |
| Security     | 100%  | 100%       | 100%      | 95%+     | 95 / 95 / 100 / 85    |
| API routes   | 95%+  | 95%+       | 100%      | 85%+     | 95 / 95 / 100 / 85    |

Deliberately outside the unit gate, each covered another way:

- **3D route map and SVG charts** (`components/route/map/**`, `RouteMap.tsx`, `components/charts/**`): they need
  WebGL and real browser geometry, so the Playwright journeys and axe cover them instead of jsdom.
- **Firebase adapters** (`lib/firebase/**`, `firestoreRepo.ts`): need a live Firebase project. They implement the
  same `TripRepo` port as the local store, whose behaviour is fully tested.

The route-playback journey checks WebGL animation timing on the 3D map. It runs locally; CI skips it because
GitHub's runners have no GPU and render the map in software, too slowly to measure motion. The other 14
journeys and every axe scan run on CI.

## Bugs the tests found

- Joining with a code that had spaces around it (pasted from a chat) found the trip, then failed with "That join
  code doesn't match". `joinTrip` now cleans the code once and uses it for both steps (`dataLayer.test.ts`).
