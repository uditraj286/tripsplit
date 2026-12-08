# TripSplit

[![CI](https://github.com/uditraj286/tripsplit/actions/workflows/ci.yml/badge.svg)](https://github.com/uditraj286/tripsplit/actions/workflows/ci.yml)
[![CodeQL](https://github.com/uditraj286/tripsplit/actions/workflows/codeql.yml/badge.svg)](https://github.com/uditraj286/tripsplit/actions/workflows/codeql.yml)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Coverage](https://img.shields.io/badge/logic%20coverage-97%25-2ea44f)
![WCAG 2.2 AA](<https://img.shields.io/badge/WCAG%202.2-AA%20(axe%20in%20CI)-6f42c1>)
[![License](https://img.shields.io/github/license/uditraj286/tripsplit)](LICENSE)

**Plan a multi-stop group trip together, track shared costs as you go, and settle up fairly at the end.**

Built solo for the **GDG IIT Patna × Hack2Skill PromptWars** hackathon (TripSplit problem statement).

- **Live app:** https://tripsplit-peach.vercel.app
- **Code:** https://github.com/uditraj286/tripsplit
- **Built by:** Udit Raj, with Claude (Anthropic) as an AI pair programmer
- **Try it in one tap:** open the live app and press **Try the demo**. It creates a pre-filled Rajasthan trip
  (Delhi → Jaipur → Ajmer → Pushkar → Udaipur) with four travelers, a late joiner, expenses and a settlement plan.

![Trip overview](docs/screenshots/overview.webp)

---

## Contents

- [Overview](#overview)
- [For judges: where to look](#for-judges-where-to-look)
- [Problem statement → feature map](#problem-statement--feature-map)
- [Architecture](#architecture)
- [Deploy](#deploy)
- [Features](#features)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Setup](#setup)
- [Environment variables](#environment-variables)
- [How the money logic works](#how-the-money-logic-works)
- [Edge cases](#edge-cases)
- [Extra features](#extra-features)
- [Security and privacy](#security-and-privacy)
- [🔐 Firestore Security Rules](#-firestore-security-rules)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Open-source libraries and services](#open-source-libraries-and-services)
- Policies: [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md) · [Contributing](CONTRIBUTING.md) ·
  [Code of Conduct](CODE_OF_CONDUCT.md)

---

## Overview

Group trips are planned in chat groups and paid for from everyone's pocket. At the end someone spends hours working
out who owes whom. Real trips also have several stops, different travel modes, and friends who join late or leave
early.

TripSplit puts the route, the people and the money in one shared trip:

1. **Plan:** a route with any number of stops and a travel mode for every leg.
2. **Collaborate:** invite friends by link, join code or QR code. Everyone sees changes live.
3. **Track:** add an expense in a few taps, by typing a sentence, or by scanning a receipt.
4. **Settle:** running balances, then a settlement with the fewest possible payments.

**Core rule: the LLM explains, the math decides.** Every amount, split, balance and settlement comes from
deterministic, unit-tested code in [`src/lib/engine`](src/lib/engine). AI (Gemini for the chat, Groq for the rest)
is used only to read text and receipts into a draft that the person reviews, and to suggest places and answer
travel questions.

---

## For judges: where to look

**Try it in 60 seconds:** open https://tripsplit-peach.vercel.app → **Try the demo** → **Expenses** (add one with
`Ctrl+K`) → **Balances** (drag the time slider) → **Settle up** (fewest payments, UPI links) → **Route** (multi-stop
map, compare ways to travel) → **Ask TripSplit** ("Who owes the most?").

| Criterion                   | Open this                                                                                                                                                 | Proof it works                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Problem statement alignment | [Feature map below](#problem-statement--feature-map), [`src/lib/engine`](src/lib/engine)                                                                  | The brief's Rajasthan trip as a golden test: [`scenario.test.ts`](tests/unit/scenario.test.ts) and in the browser: [`journeys.spec.ts`](tests/e2e/journeys.spec.ts) |
| Code quality                | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`src/lib/data/repo.ts`](src/lib/data/repo.ts), [`docs/adr`](docs/adr)                                    | Strict TypeScript, ESLint + SonarJS, Prettier, all enforced in [CI](.github/workflows/ci.yml)                                                                       |
| Security                    | [`SECURITY.md`](SECURITY.md) (threat model), [`src/proxy.ts`](src/proxy.ts), [`src/lib/security`](src/lib/security), [`firestore.rules`](firestore.rules) | [`security.test.ts`](tests/unit/security.test.ts), [`apiRoutes.test.ts`](tests/unit/apiRoutes.test.ts), gitleaks + audit + CodeQL in CI                             |
| Efficiency                  | [Architecture](#architecture): pure in-memory engine, live snapshots instead of polling, cached API answers, map and charts loaded on demand              | AI calls have deadlines and rule fallbacks: [`keyFailover.test.ts`](tests/unit/keyFailover.test.ts), [`tokenSaving.test.ts`](tests/unit/tokenSaving.test.ts)        |
| Testing                     | [`docs/TESTING.md`](docs/TESTING.md), [Quality at a glance](#quality-at-a-glance)                                                                         | 338 unit/component/API tests + 17 browser journeys; coverage gate fails CI                                                                                          |
| Accessibility               | [`ACCESSIBILITY.md`](ACCESSIBILITY.md)                                                                                                                    | axe in both themes and a keyboard-only journey: [`journeys.spec.ts`](tests/e2e/journeys.spec.ts), [`pages.spec.ts`](tests/e2e/pages.spec.ts)                        |

---

## Problem statement → feature map

Every requirement of the TripSplit brief, how the app meets it, and where the code and its test live.

| Requirement                          | How TripSplit does it                                                                                             | Code                                                                                                                                    | Test                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Create a group trip                  | Name, origin, destination, dates, base currency; the creator becomes admin                                        | [`actions.ts`](src/lib/data/actions.ts) `createTrip`                                                                                    | [`dataLayer.test.ts`](tests/unit/dataLayer.test.ts)                                                                  |
| Invite friends                       | Shareable link, 6-character join code (spaces and lowercase forgiven), QR code; guests for people without the app | [`actions.ts`](src/lib/data/actions.ts) `joinTrip`, `addGuest`; [`JoinGate.tsx`](src/components/trip/JoinGate.tsx)                      | [`dataLayer.test.ts`](tests/unit/dataLayer.test.ts), [`componentsMore.test.tsx`](tests/unit/componentsMore.test.tsx) |
| Multi-stop route                     | Origin, destination and any number of stops; add, edit, reorder, insert between                                   | [`actions.ts`](src/lib/data/actions.ts) `insertStop`, `moveStop`; [`route.ts`](src/lib/engine/route.ts)                                 | [`engine.test.ts`](tests/unit/engine.test.ts), [`tripTools.spec.ts`](tests/e2e/tripTools.spec.ts)                    |
| Travel mode per leg                  | Car/cab, bus, train, flight, bike, walk, metro, ferry; distance, time and CO₂ per leg; compare all ways           | [`transport.ts`](src/lib/engine/transport.ts), [`fares.ts`](src/lib/engine/fares.ts)                                                    | [`transport.test.ts`](tests/unit/transport.test.ts), [`fares.test.ts`](tests/unit/fares.test.ts)                     |
| Stop times and stay length           | Arrival and departure times, stay worked out, departure-before-arrival refused                                    | [`StopForm.tsx`](src/components/route/StopForm.tsx)                                                                                     | [`componentsMore.test.tsx`](tests/unit/componentsMore.test.tsx)                                                      |
| Real-time collaboration              | Live Firestore snapshots for everyone; revisions make concurrent edits fail safely instead of overwriting         | [`repo.ts`](src/lib/data/repo.ts), [`firestoreRepo.ts`](src/lib/data/firestoreRepo.ts)                                                  | [`dataLayer.test.ts`](tests/unit/dataLayer.test.ts) (conflicts)                                                      |
| Add expenses fast                    | Form, `Ctrl+K`, one-line text ("dinner 2400 paid by Riya"), receipt photo; AI drafts, person confirms             | [`ExpenseSheet.tsx`](src/components/expense/ExpenseSheet.tsx), [`parse.ts`](src/lib/ai/parse.ts), [`receipt.ts`](src/lib/ai/receipt.ts) | [`components.test.tsx`](tests/unit/components.test.tsx), [`apiRoutes.test.ts`](tests/unit/apiRoutes.test.ts)         |
| Split rules                          | Equal, exact amounts, shares, percentages; rounding always adds up to the paisa                                   | [`split.ts`](src/lib/engine/split.ts), [`allocate.ts`](src/lib/engine/allocate.ts)                                                      | [`engine.test.ts`](tests/unit/engine.test.ts)                                                                        |
| Late joiners and early leavers       | Each person has joined/left windows; only people present when an expense happened share it; admins can override   | [`eligibility.ts`](src/lib/engine/eligibility.ts)                                                                                       | [`engine.test.ts`](tests/unit/engine.test.ts), [`scenario.test.ts`](tests/unit/scenario.test.ts)                     |
| Multiple currencies                  | Expense currency with a locked rate (today's rate on request) converted to the trip's base currency               | [`fx.ts`](src/lib/engine/fx.ts), [`FxRate.tsx`](src/components/expense/FxRate.tsx), `/api/fx`                                           | [`engine.test.ts`](tests/unit/engine.test.ts), [`componentsMore.test.tsx`](tests/unit/componentsMore.test.tsx)       |
| Running balances                     | Each person's net balance, worded "owes" / "is owed", and a time slider for any day of the trip                   | [`balances.ts`](src/lib/engine/balances.ts)                                                                                             | [`engine.test.ts`](tests/unit/engine.test.ts), [`screens.test.tsx`](tests/unit/screens.test.tsx)                     |
| End-of-trip analysis                 | Totals, per person, by category and by day, paid vs share, budgets                                                | [`analysis.ts`](src/lib/engine/analysis.ts)                                                                                             | [`engine.test.ts`](tests/unit/engine.test.ts), [`screens.test.tsx`](tests/unit/screens.test.tsx)                     |
| Settle up with the fewest payments   | Greedy minimum-transfers plan, "Mark as paid", UPI links and QR only for payees with a UPI id                     | [`settle.ts`](src/lib/engine/settle.ts), [`TransferRow.tsx`](src/components/settle/TransferRow.tsx)                                     | [`scenario.test.ts`](tests/unit/scenario.test.ts), [`journeys.spec.ts`](tests/e2e/journeys.spec.ts)                  |
| Close the trip                       | Admin closes; expenses lock, settle-up payments still allowed; reopen if needed                                   | [`actions.ts`](src/lib/data/actions.ts) `closeTrip`, [`firestore.rules`](firestore.rules)                                               | [`dataLayer.test.ts`](tests/unit/dataLayer.test.ts)                                                                  |
| Keep family informed (extra)         | Read-only family link: route and first names, never money                                                         | [`family.ts`](src/lib/engine/family.ts), [`FamilyPage.tsx`](src/components/family/FamilyPage.tsx)                                       | [`familyView.test.ts`](tests/unit/familyView.test.ts), [`tripTools.spec.ts`](tests/e2e/tripTools.spec.ts)            |
| Ask questions in plain words (extra) | Trip assistant answers from the trip's own numbers; travel tips from AI with fallbacks                            | [`tripChat.ts`](src/lib/ai/tripChat.ts), [`chatFacts.ts`](src/lib/ai/chatFacts.ts)                                                      | [`tripChat.test.ts`](tests/unit/tripChat.test.ts), [`assistant.spec.ts`](tests/e2e/assistant.spec.ts)                |
| Works for everyone                   | WCAG 2.2 AA, keyboard, both themes, phone first; runs without an account in local mode                            | [`ACCESSIBILITY.md`](ACCESSIBILITY.md)                                                                                                  | [`pages.spec.ts`](tests/e2e/pages.spec.ts), [`journeys.spec.ts`](tests/e2e/journeys.spec.ts)                         |

---

## Architecture

```mermaid
flowchart LR
  UI["Screens<br/>src/app · src/components"] --> Actions["Trip actions<br/>lib/data/actions.ts"]
  UI --> Engine["Money engine (pure)<br/>lib/engine"]
  Actions --> Engine
  Actions --> Port{{"TripRepo port"}}
  Port --> Local["LocalRepo<br/>localStorage + tabs"]
  Port --> Cloud["FirestoreRepo<br/>live snapshots"] --> FS[("Firestore<br/>member-only rules")]
  UI -- same-origin fetch --> API["API routes<br/>/api/ai/* · fx · geocode · sights"]
  API --> Sec["Security<br/>CSP · rate limit · caps · token"] --> AI["Gemini / Groq"]
  AI -. on failure .-> Fallback["Rule-based answers"]
```

- **The math decides, the LLM explains.** The engine is pure TypeScript with no I/O: the same functions run in the UI,
  in tests and behind the assistant, so numbers can't drift.
- **One storage port, two adapters.** `LocalRepo` (no account needed, used by tests) and `FirestoreRepo` (real time)
  implement the same interface, so every behaviour is tested once against the local store.
- **Everything at a boundary is validated with zod:** API bodies, model output, stored data.

Full diagrams (data model, conflict handling, the life of an AI request) are in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Deploy

```mermaid
flowchart LR
  Dev["git push main"] --> CI["GitHub Actions<br/>gitleaks · lint · types · format<br/>unit + coverage gate · audit · e2e + axe"]
  Dev --> CodeQL["CodeQL scan"]
  CI -->|green| Vercel["Vercel build<br/>production deploy"]
  Vercel --> App["tripsplit-peach.vercel.app"]
  App --> FB[("Firebase Auth + Firestore")]
```

- **Vercel (live):** every push to `main` deploys to https://tripsplit-peach.vercel.app. Set the variables from
  [`.env.example`](.env.example) in the project settings; only `NEXT_PUBLIC_FIREBASE_*` reaches the browser.
- **Google Cloud Run:** the multi-stage [`Dockerfile`](Dockerfile) builds a small, non-root image.

  ```bash
  gcloud run deploy tripsplit --source . --region asia-south1 --allow-unauthenticated
  ```

- **Firebase:** publish [`firestore.rules`](firestore.rules) (Firestore → Rules → Publish, or
  `firebase deploy --only firestore:rules`) and add the app's domain under Authentication → Settings → Authorized
  domains.
- **No accounts needed to try it:** without Firebase settings the app runs fully in the browser (local mode).

---

## Features

### Trips and people

- Create a trip with a name, origin, destination, dates and base currency.
- Invite by **shareable link**, **6-character join code** or **QR code** (`/join/<code>`).
- **Join any time:** the app records the exact join time.
- **Mark as left** from a given time, and **rejoin** later. Each person has a list of on-trip periods.
- **Roles:** the **Trip admin** manages members, roles, trip settings and closing the trip. **Members** add stops
  and expenses. Roles are enforced in the Firestore security rules, not only in the UI.
- **Live sync:** Firestore listeners push every change to everyone's screen within a second. No refresh is needed.

### Route with multiple stops

- Origin, destination and **any number of stops in between**.
- **Add, edit, remove and reorder stops** at any time, including **"Add a stop here"** between two planned stops.
- A **travel mode for every leg:** car/cab, bus, train, flight, bike/two-wheeler, walking, plus metro and ferry.
  Each leg can use a different mode.
- Each stop has **arrival and departure times**, the **length of stay** (worked out from those times), and
  **notes**.
- Each leg shows its distance, travel time and CO₂ per person.

### Expense tracking

- An expense has a title, amount, category (stay, food, transport, activities, shopping, other), date and time,
  **one payer**, and the people it is split among.
- **Split types:** **equal**, **exact amounts**, plus **shares** (e.g. 2 nights vs 1 night) and **percentages**.
- **Late-joiner and early-leaver rule** (see [below](#late-joiners-and-early-leavers)), with an admin override
  for an earlier expense.
- **Fixed costs known in advance** (hotel, cab, rental, tickets): tick "Booked in advance" and choose who pays.
- **Exact rounding:** the shares always add up to the total, to the paisa.
- **Quick entry:** a floating **+** button, `⌘K` / `Ctrl+K`, sensible defaults (payer = you, split = everyone on
  the trip at that time), a one-line quick add, and receipt scanning.

### Live balances

- Each person's **running net balance**: who is owed and who owes.
- A **time slider** shows balances as they stood on any day of the trip.
- "Mark as paid" records settle-up payments, and balances update for everyone.

### End-of-trip analysis and settlement

When the admin closes the trip, expenses lock and everyone sees:

1. **Total trip cost and per-person spend.**
2. **Category breakdown** with charts and budget bars.
3. **Day-by-day spending trend** (chart) and a spending heatmap by category and day.
4. **Paid vs. share:** what each person paid against what they actually used.
5. **Settlement plan:** exactly who pays whom and how much, with the **minimum number of payments**.

### Frontend and experience

- One design system: tokens for colour, type and spacing; light and dark themes.
- **Mobile first:** bottom tab bar and a floating add button on phones, a top pill navigation on desktop.
- Skeleton loading states, empty states that say what to do next, and plain-language error messages.
- Accessible: real buttons and labels, keyboard navigation, visible focus, colour never the only signal, and
  `prefers-reduced-motion` respected.

---

## Screenshots

| Route planning                                    | Settle up                                  |
| ------------------------------------------------- | ------------------------------------------ |
| ![Route with 3D map](docs/screenshots/route.webp) | ![Settle up](docs/screenshots/settle.webp) |

| Insights (end-of-trip analysis)             | Balances                                    |
| ------------------------------------------- | ------------------------------------------- |
| ![Insights](docs/screenshots/insights.webp) | ![Balances](docs/screenshots/balances.webp) |

| Expenses                                    | People and invites                      |
| ------------------------------------------- | --------------------------------------- |
| ![Expenses](docs/screenshots/expenses.webp) | ![People](docs/screenshots/people.webp) |

| Trip assistant                                | Home                                |
| --------------------------------------------- | ----------------------------------- |
| ![Assistant](docs/screenshots/assistant.webp) | ![Home](docs/screenshots/home.webp) |

**On a phone:**

<p>
  <img src="docs/screenshots/mobile-overview.webp" alt="Overview on a phone" width="240" />
  <img src="docs/screenshots/mobile-expenses.webp" alt="Expenses on a phone" width="240" />
  <img src="docs/screenshots/mobile-settle.webp" alt="Settle up on a phone" width="240" />
</p>

---

## Tech stack

| Area       | Choice                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| Framework  | Next.js 16 (App Router, Turbopack), React 19                                                          |
| Language   | TypeScript, strict mode with `noUncheckedIndexedAccess`                                               |
| Styling    | Tailwind CSS 3.4 with CSS design tokens, lucide-react icons                                           |
| Database   | Firebase Firestore (live listeners, offline cache) and Firebase Auth (guest or Google)                |
| Validation | zod 4 on every boundary: Firestore reads, API bodies, upstream responses, local storage               |
| AI         | Gemini (`@google/genai`) for the chat, Groq for the rest; server-side only, local fallbacks           |
| Map        | MapLibre GL (globe, satellite imagery, 3D terrain); optional Google Photorealistic 3D Tiles           |
| Tests      | Vitest (unit, property-style engine tests), Playwright + axe-core (end-to-end, accessibility)         |
| Quality    | ESLint with SonarJS (cognitive complexity ≤ 15, cyclomatic ≤ 25), Prettier, React Compiler lint rules |
| Deploy     | Vercel (a `Dockerfile` for Cloud Run is included too)                                                 |

---

## Setup

Requirements: Node.js 20 or newer.

```bash
git clone <this repository>
cd tripsplit
npm install
cp .env.example .env.local   # fill in the values you have; all of them are optional
npm run dev                  # http://localhost:3000
```

**No keys at all?** Leave `.env.local` empty. TripSplit runs in **local mode**: trips are stored in this browser,
open tabs sync with each other, and AI features use the built-in local parsers.

**With Firebase** (for real multi-user sync):

1. Create a Firebase project and a web app, and copy its config into the `NEXT_PUBLIC_FIREBASE_*` variables.
2. Enable **Authentication → Anonymous** and **Google** sign-in, and add your domain under
   **Authorized domains**.
3. Create a Firestore database and deploy the rules: `firebase deploy --only firestore:rules`.

| Command             | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Development server                                   |
| `npm run build`     | Production build                                     |
| `npm start`         | Run the production build                             |
| `npm test`          | Unit tests (Vitest)                                  |
| `npm run test:e2e`  | End-to-end and accessibility tests (Playwright, axe) |
| `npm run lint`      | ESLint                                               |
| `npm run typecheck` | TypeScript check                                     |
| `npm run check`     | Lint, types, formatting and tests with coverage      |

---

## Environment variables

All variables are listed in [`.env.example`](.env.example). **No key is committed to this repository.**

| Variable                           | Required? | Purpose                                                                                |
| ---------------------------------- | --------- | -------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`                   | Optional  | Server-side only. Gemini answers the assistant (Google Search for today's questions).  |
| `GEMINI_API_KEY_2`, `GEMINI_MODEL` | Optional  | A second Gemini key, and a different first model.                                      |
| `GROQ_API_KEY`                     | Optional  | Server-side only. Groq runs quick add, receipts and stop ideas, and backs up the chat. |
| `GROQ_API_KEY_2`, `GROQ_MODEL`     | Optional  | A second Groq key, and a different first model.                                        |
| `NEXT_PUBLIC_FIREBASE_*`           | Optional  | Firebase web config (public identifiers; access is enforced by `firestore.rules`).     |
| `NEXT_PUBLIC_TRIPSPLIT_STORAGE`    | Optional  | Set to `local` to keep trips in the browser even when Firebase is configured.          |
| `NEXT_PUBLIC_GOOGLE_MAPS_KEY`      | Optional  | Google Map Tiles key for the photoreal "3D city" map look. Restrict it to your domain. |

Without a variable the matching feature falls back gracefully and the core app keeps working.

---

## How the money logic works

All money is stored as **whole minor units** (paise, cents). There is no floating-point money anywhere.

### Late joiners and early leavers

Code: [`src/lib/engine/eligibility.ts`](src/lib/engine/eligibility.ts)

- Every member has a list of **on-trip periods**. Joining opens a period at the exact join time. Leaving closes it.
  Rejoining opens a new one.
- A person is **on the trip at time _t_** if _t_ falls inside one of their periods: from the start, inclusive, up
  to the end, exclusive.
- When an expense is added, the default split includes **only the people on the trip at the expense's date and
  time**. Someone who joins on Day 4 is not ticked for a Day 2 dinner. Someone who left is not ticked for anything
  after they left.
- The **admin can include someone anyway** for an earlier or later expense. The form marks it as "Included by
  admin", and the expense records that consent.
- **Fixed costs** booked in advance list their payers explicitly, so join dates don't apply to them.
- A check runs before settling: if anyone was charged for a time they weren't on the trip, without the admin's
  consent and outside a fixed cost, the Settle page shows a warning for that expense.

### Splitting and exact rounding

Code: [`src/lib/engine/allocate.ts`](src/lib/engine/allocate.ts), [`split.ts`](src/lib/engine/split.ts)

- Every split type becomes integer weights: equal = 1 each, shares = the weights, percent = basis points, and exact
  = the amounts themselves (checked to add up to the total).
- The **largest-remainder method** gives each person the whole-paisa part of their share. The few leftover paise
  go one by one to the largest remainders, so **the shares always add up exactly to the total**.
- Ties are broken by a rotation seeded from the expense id. The spare paisa doesn't always land on the same person,
  and the result is still repeatable.
- Foreign-currency expenses are converted once, at a rate locked when the expense is entered, and then split in
  the trip currency.

### Balances

Code: [`src/lib/engine/balances.ts`](src/lib/engine/balances.ts)

For each person: **net = paid − share used + payments sent − payments received**.

- A positive net means the group owes them. A negative net means they owe.
- The payer's own share is part of "share used", so it cancels out and is **never counted as owed to themselves**.
- The nets always sum to exactly zero, and the code checks this.

### Settlement with the fewest payments

Code: [`src/lib/engine/settle.ts`](src/lib/engine/settle.ts)

1. Only the net balances matter, so **circular debts (A → B → C → A) cancel out** before any payment is planned.
2. With _k_ people who have a non-zero balance, any settlement needs at least _k − g_ payments. Here _g_ is the
   largest number of separate groups whose balances each add up to zero.
3. TripSplit finds _g_ **exactly** with a dynamic program over subsets, splits people into those groups, and
   settles each group in _size − 1_ payments: the largest debtor pays the largest creditor, and this repeats.
4. The result is the **minimum possible number of payments**. Ties are broken by person id, so everyone sees the
   same plan.
5. Above 16 people with a non-zero balance, the exact search would be too slow. It then falls back to the greedy
   pass, which is still at most _k − 1_ payments.

**The problem statement's sample scenario, as a test** ([`tests/unit/scenario.test.ts`](tests/unit/scenario.test.ts)):

- Aman books the Jaipur hotel (₹9,000) as a fixed cost for three people.
- Riya pays ₹2,400 for dinner on Day 2, split equally.
- Ajmer is inserted between Jaipur and Pushkar.
- Neha joins on Day 4.
- Karan pays ₹1,200 for a scooter, split among all four.

The results:

- Neha pays only ₹300, her quarter of the scooter.
- The total is ₹12,600.
- Instead of 7 pairwise debts, the settlement is **3 payments**: Karan pays Aman ₹2,900, Riya pays Aman ₹1,700, and
  Neha pays Aman ₹300.

---

## Edge cases

| Scenario                                  | How TripSplit handles it                                                                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Person joins mid-trip                     | Only included in expenses on or after their join time, unless the admin includes them.                                                                                                     |
| Person leaves early                       | Not included in expenses after their leaving time.                                                                                                                                         |
| Expense split among only some people      | Only the ticked people get a share; nobody else's balance changes.                                                                                                                         |
| Same person pays and is part of the split | Their own share is counted as used, so it cancels out and is never owed to themselves.                                                                                                     |
| Amounts that don't divide evenly          | Largest-remainder rounding: shares always add up to the exact total.                                                                                                                       |
| Circular debts (A → B → C → A)            | They cancel in the net balances and need no payments.                                                                                                                                      |
| Two people editing at the same time       | New items are separate documents. Edits run in a Firestore transaction that checks a revision number, so a stale edit is refused with "Someone else changed this…" instead of overwriting. |
| New stop added between two existing stops | Stops are ordered by a fractional key, so an insert writes only the new stop. Two people inserting at the same spot never lose a stop.                                                     |
| Travel mode changed between two stops     | The mode is saved on that leg and shown for everyone straight away.                                                                                                                        |

---

## Extra features

Everything below works on the deployed site.

1. **3D route map:** a satellite globe with terrain, every stop and leg drawn on it, and the travel mode and
   distance on each leg.
2. **Play route:** an animated tour where the booked vehicle (a train with coaches, a bus, a car, a plane…) drives
   each leg while the camera follows it.
3. **Nearby sights** on the map from Wikipedia, and **place search** for every stop.
4. **Stop ideas:** places to visit, local food and the best time to go for each stop, from the AI model.
   Curated notes are used when the AI is unavailable.
5. **Ask TripSplit assistant:** a chat that knows the live trip.
   - Money and route questions are answered exactly from the engine.
   - Open questions such as what to pack go to Gemini; questions about today (weather, openings, events) use
     Google Search when it is available.
   - Travelers' names never leave the browser: they are sent as "Traveler 1, 2…".
6. **Natural-language quick add:** type "I paid 800 for dinner, split all" and review the draft.
7. **Receipt scanning:** take a photo of a bill and get a pre-filled expense to review.
8. **Multi-currency:** add an expense in USD, EUR, THB and more, using live exchange rates (Frankfurter). The rate
   is locked per expense.
9. **Shares and percentage splits**, on top of equal and exact.
10. **Category budgets** with progress bars and warnings.
11. **Balances on any day:** a time slider over the running balances.
12. **UPI payments:** each settlement row has a UPI QR code or payment link, plus "Mark as paid".
13. **Share the settlement** on WhatsApp or through the native share sheet.
14. **Export:** expenses as CSV, and a print-friendly report you can save as a PDF.
15. **Insights:** a spending heatmap, spend by stop, a "who used what" matrix, and time-of-day patterns.
16. **CO₂ and distance per leg** and for the whole route.
17. **Activity feed and notifications** of what changed in the trip.
18. **Search** across expenses and stops, and light and dark themes.
19. **Works offline:** Firestore keeps a local cache and syncs when you're back online. A fully local mode needs no
    accounts.
20. **Smart tips for saving money and time** on Route, Expenses and Insights, worked out by code from the live trip:
    - **Cheaper or faster transport** for each leg. Every sensible mode is compared on typical fares, door-to-door
      time and CO₂, for the people actually on the trip at that time. Each leg ticket has a one-tap **Switch**.
    - **Budget pace:** where spending is heading by the last day, and how much is left per day.
    - **Pricey categories:** for example, food per person per day, with a way to cut it.
    - **Ask why** opens the assistant, which answers with a short verdict and a card for each option
      (Cheapest, Fastest, Greenest, Planned).
21. **Family link:** a read-only page for parents at `/family/<secret>`, opened with no sign-in. It shows where the
    group is now (“On the way to Jaipur”, “In Jaipur, leaves 9 am by bus”), the route with each stop ticked off, and
    first names only. It never shows money, UPI ids, phone numbers or bills. Admins turn it on from People, share it
    on WhatsApp, and can turn it off, which stops the old link at once.
22. **What this trip may cost:** on Route, an estimate before you book for Budget, Comfort or Premium travel:
    travel for each leg from the fare table, rooms for two, food, and local travel and tickets. It is compared with
    your budget and with what you've spent so far. All prices are our estimates from usual fares, with
    links to book; nothing is presented as a live price.
23. **Check prices on every leg:** each leg shows our estimated fare for the group and opens the right booking site
    with the route filled in: Google Flights for flights, IRCTC and Google for trains, redBus for buses, and Google
    Maps for road and city travel. Live fares from these sites need paid partner access, so we link out instead of
    copying prices.
24. **Compare all ways and book:** "Compare all ways" under any leg lists every sensible way to travel it (train, bus,
    cab, flight…) with the group price, price each, time and CO₂, marks the planned, cheapest and fastest option, and
    gives several sites to book each one (IRCTC, ConfirmTkt, redBus, AbhiBus, Google Flights, Skyscanner,
    MakeMyTrip). Road legs also show **cab apps**: Auto, Mini, Sedan and SUV fares as ranges from typical rate cards,
    with Uber and Ola opening with pickup and drop already set (only the two map points go in the link). Editors can
    switch the leg to any option in one tap.
25. **Booked it? Log it:** come back from a booking site and TripSplit asks "Booked the bus Pushkar → Udaipur?". One
    tap opens the expense filled in: transport, the estimate, the destination stop and only the people on that leg.
    You change the amount to what you paid and save. Asked once per leg; remembered only in this browser tab.
26. **Price tracker:** one place to see the best deal for each leg, instead of checking redBus, IRCTC and MakeMyTrip
    one by one. Each booking site shows our own expected range, clearly marked as an estimate, with a link to book.
    Fares the group saw are added in one tap when someone comes back from a booking site. TripSplit then shows the
    best fare, a good / fair / high verdict against what the group has seen (or our estimate), the fares by site,
    the price history, when to book (IRCTC's 60-day window and Tatkal, flight and weekend bus rules), and a price
    alert the whole group sees. Fares anyone logs appear for the whole group at once. There is no live fare search:
    asking the chat for "live prices" gets our estimate per leg, answered on the device. See
    [ADR-0018](docs/adr/0018-price-tracker.md) and [ADR-0022](docs/adr/0022-gemini-chat-groq-backup-no-live-fares.md).
27. **Fair shares and trip changes from the chat:** ask "why is my share bigger?" and the assistant separates what
    each person paid from what they used, names the expenses behind the difference (left out of a split, joined
    later, uneven split) and suggests fixes as buttons. Tell it "Riya paid 600 for dinner split between Karan and
    me", "Aman paid Udit 2220", "settle up", "add Priya to the trip" or "delete the last expense": it shows the
    change in words and saves it only when you tap the button, through the same checks as the forms. See
    [ADR-0019](docs/adr/0019-fair-shares-and-chat-actions.md).
28. **Gemini for the chat, Groq for the rest, with instant failover:** the assistant asks Gemini first; place ideas,
    quick add and bill photos use Groq (Qwen, with GPT-OSS backups). Each model on each key is its own route: when
    one is out of quota, overloaded or slow, the same request goes to the next at once. The app never shows a quota
    message; a question about today that can't be searched opens with "What to expect at this time of year:". See
    [ADR-0020](docs/adr/0020-two-gemini-keys.md) and [ADR-0022](docs/adr/0022-gemini-chat-groq-backup-no-live-fares.md).
29. **Sign in:** `/login` has email and password, Google, password reset and "Continue as a guest". Creating an
    account or signing in with Google from a guest session keeps the guest's trips, so they follow the person to
    other devices. Sign in and Sign out are in the home bar and the trip's account menu. Only same-site `next`
    links are followed after sign-in.

---

## Security and privacy

- **No secrets in the repository.** Keys live only in `.env.local` or the hosting provider's environment settings.
  `.env.example` has empty values.
- The **Gemini and Groq keys are server-side only.** AI routes check the caller's Firebase ID token, accept same-origin
  requests only, cap the request body size, validate it with zod, and are rate-limited per client.
- **Family links** are secret 24-character links that show route and first names only, never money or contact
  details. Anyone can read one family doc by its id, but nobody can list them, and an admin can turn a link off at any
  time.
- **Firestore rules** give access to trip members only. Only admins can manage roles and trip settings. Every write
  is checked against an allow-list of fields.
- A **Content Security Policy** with a fresh nonce on every request, and no `unsafe-inline` scripts.
- **Privacy:** names and emails are never sent to AI or third-party services. Coordinates sent to map and place
  services are rounded.

---

## 🔐 Firestore Security Rules

All TripSplit data lives in `tripsplit_*` collections and is guarded by the TripSplit block in
[`firestore.rules`](firestore.rules) (between the `BEGIN TripSplit rules` / `END TripSplit rules` markers; the Firebase
project is shared, so the rest of the file belongs to another app). The model is **deny by default**: a final
`match /{document=**}` rule refuses every read and write that no rule below allows.

| Collection                      | Read                                                                  | Write                                                                                                                                                                                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tripsplit_trips/{tripId}`      | Members only (`get`); `list` only trips whose `memberIds` include you | Create: you become `createdBy`, status `open`, 6-character join code. Update: admins only, field allow-list, `rev` must rise by exactly 1. Joining adds only your own uid, and only with the right join code. Never deleted.                                                         |
| `…/members/{uid}`               | Members                                                               | Creator joins as admin; code-joiners always as `member`; admins add guests. You may edit only your own `name` and `upi`; admins edit roles. Never deleted.                                                                                                                           |
| `…/expenses/{id}`               | Members                                                               | Amounts must be integers (minor units) between 0 and 1,000,000,000; category from a fixed list; title ≤ 80 chars; payer must be a trip member; `createdBy` cannot change; `rev` must rise by 1. Only while the trip is **open**. Only admins may charge someone outside their dates. |
| `…/payments/{id}`               | Members                                                               | Positive integer amount, `createdBy` must be you. Allowed even after the trip is closed (settle-up). Never edited.                                                                                                                                                                   |
| `…/stops/{id}`, `…/prices/{id}` | Members                                                               | Field and size checks; stops change only while the trip is open; fares are add-only, one replaceable price alert per leg.                                                                                                                                                            |
| `…/activity/{id}`               | Members                                                               | Append-only log (≤ 200 chars), written as yourself. Never edited or deleted.                                                                                                                                                                                                         |
| `tripsplit_invites/{code}`      | Single `get` by code, never `list`                                    | Only the trip creator, and only for the trip's own join code.                                                                                                                                                                                                                        |
| `tripsplit_family/{token}`      | Single `get` by its secret 24-character id, never `list`              | Members of that trip only, while the trip's `familyToken` matches; route and first names only (no money or contacts). Admins can delete it.                                                                                                                                          |

**Principles applied:** least privilege (members, then admins), server-checked identity (`request.auth.uid`, never a
client-supplied id), field allow-lists (`keys().hasOnly`, `diff().affectedKeys()`), type and bounds checks on every
money field, optimistic concurrency through `rev`, capability links that can be read one at a time but never listed,
and immutable history (no deletes of trips or members, no edits to payments or the activity log).

Deploy with `firebase deploy --only firestore:rules`. The rules mirror the checks in
[`actions.ts`](src/lib/data/actions.ts), which [`dataLayer.test.ts`](tests/unit/dataLayer.test.ts) tests against the
local adapter; the rules themselves are not yet run against the Firebase emulator in CI.

---

## Testing

```bash
npm test            # 338 unit, component and API tests
npm run test:e2e    # 17 browser journeys + axe accessibility checks
npm run check       # lint + types + formatting + coverage gate, as CI runs it
```

### Quality at a glance

| Measure                       | Now                                                           | CI fails below            |
| ----------------------------- | ------------------------------------------------------------- | ------------------------- |
| Unit, component and API tests | 338 passing                                                   | any failure               |
| Logic coverage                | 97% lines · 96% statements · 96% functions · 87% branches     | 95 / 94 / 94 / 84         |
| Money engine coverage         | 100% lines · 100% functions                                   | 99 / 99 / 100 / 92        |
| React component coverage      | 71% lines (every trip screen rendered in jsdom)               | 70 / 68 / 62 / 59         |
| Browser journeys              | 17 Playwright journeys, incl. keyboard-only and 320 px reflow | any failure               |
| Accessibility                 | axe WCAG 2.2 AA on every tested page, light and dark themes   | any violation             |
| Secrets and dependencies      | gitleaks full-history scan · `npm audit` 0 vulnerabilities    | any leak or high advisory |

### Judging criteria → evidence

| Criterion                   | Where to look                                                                                                                                                                                                                                                                                                                 |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Problem statement alignment | The statement's Rajasthan trip is a golden test with exact totals ([`scenario.test.ts`](tests/unit/scenario.test.ts)) and a browser journey ([`journeys.spec.ts`](tests/e2e/journeys.spec.ts)); late joiners, fewest payments, FX and route order in [`src/lib/engine`](src/lib/engine).                                      |
| Code quality                | [Enforced standards](#code-quality-standards-enforced-not-aspirational): strict TypeScript, zod at every boundary, ESLint + SonarJS with size and complexity limits, Prettier; storage behind one `TripRepo` port with local and Firestore adapters ([`repo.ts`](src/lib/data/repo.ts)); decisions in [`docs/adr`](docs/adr). |
| Security                    | Per-request nonce CSP ([`proxy.ts`](src/proxy.ts)), rate limits, body caps, same-origin and token checks ([`src/lib/security`](src/lib/security)), member-only Firestore rules, keys server-side only; tested in [`security.test.ts`](tests/unit/security.test.ts).                                                           |
| Efficiency                  | Pure engine recomputes in memory; API responses cached and AI calls de-duplicated; map and charts loaded on demand; AI falls back to rules so nothing waits on a model.                                                                                                                                                       |
| Testing                     | Pyramid of engine, data, API, component and browser tests with an enforced coverage gate: [`docs/TESTING.md`](docs/TESTING.md).                                                                                                                                                                                               |
| Accessibility               | Keyboard-only journey, axe on every tested page in both themes, labelled charts, reduced-motion support ([`journeys.spec.ts`](tests/e2e/journeys.spec.ts), [`pages.spec.ts`](tests/e2e/pages.spec.ts)).                                                                                                                       |

Details, exclusions and the bugs the tests found are in [docs/TESTING.md](docs/TESTING.md).

### Code quality standards (enforced, not aspirational)

Each rule below fails `npm run check` and CI, so code that breaks it cannot be merged.

| Standard              | Rule                                                                                                                                      | Enforced in                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Strict TypeScript     | `strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, no `any` | [`tsconfig.json`](tsconfig.json), ESLint |
| Readable functions    | SonarJS cognitive complexity ≤ 15, cyclomatic complexity ≤ 25, nesting depth ≤ 4, ≤ 7 parameters, no nested ternaries                     | [`eslint.config.mjs`](eslint.config.mjs) |
| Focused modules       | ≤ 500 lines of code per file; screens compose small components, logic lives in pure `lib/` functions                                      | [`eslint.config.mjs`](eslint.config.mjs) |
| Safe defaults         | `===` only (`== null` is the one allowed loose check), `prefer-const`, no parameter reassignment, type-only imports                       | [`eslint.config.mjs`](eslint.config.mjs) |
| No hidden exceptions  | No `@ts-ignore` and no hook-dependency suppressions; the only two lint exceptions are documented `data:` image URLs                       | code review, `grep eslint-disable src`   |
| One logger            | `no-console` everywhere except [`src/lib/log.ts`](src/lib/log.ts), which trims messages and never logs bodies or keys                     | [`eslint.config.mjs`](eslint.config.mjs) |
| Consistent formatting | Prettier, `.editorconfig`, LF line endings, Node 22 pinned in `.nvmrc`                                                                    | CI `format:check`                        |
| Decisions on record   | Every architectural choice is an ADR ([index](docs/adr/README.md))                                                                        | [`docs/adr`](docs/adr)                   |

---

## Project structure

```
src/
  app/                    pages (home, join, trip tabs) and API routes (ai, fx, geocode, sights)
  components/             UI by feature: route, expense, settle, overview, ai, charts, layout, ui
  lib/
    engine/               money, split, allocate, eligibility, balances, settle, fx, route, analysis (pure, tested)
    domain/types.ts       zod schemas for Trip, Member, Stop, Expense, Payment
    data/                 Firestore and local repositories behind one interface, actions, demo seed
    ai/                   Gemini and Groq clients, failover, prompts, schemas and local fallbacks
    security/             CSP, rate limits, same-origin and body checks, ID-token verification
tests/unit/               Vitest suites
tests/e2e/                Playwright + axe
docs/adr/                 architecture decision records
firestore.rules           security rules
```

---

## Open-source libraries and services

Declared as the rules require:

- **Libraries:** Next.js, React, Firebase JS SDK, MapLibre GL, deck.gl (optional 3D tiles), zod, Tailwind CSS,
  lucide-react, qrcode, `@google/genai`, Vitest, Playwright, axe-core.
- **Services:**
  - Firebase (Auth, Firestore);
  - Google Gemini (chat) and Groq (other AI);
  - Frankfurter (exchange rates);
  - Open-Meteo geocoding (place search);
  - Wikipedia GeoSearch (sights);
  - Esri World Imagery, AWS Terrain Tiles and OpenFreeMap (map imagery);
  - optional Google Map Tiles.

Vehicle and travel illustrations were generated for this project.

## License

[MIT](LICENSE)
