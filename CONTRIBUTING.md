# Contributing

Thanks for helping. TripSplit is a Next.js 16 + TypeScript app; read [`AGENTS.md`](AGENTS.md) for the full handbook
and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for how the parts fit.

## Setup

```bash
npm install
cp .env.example .env.local   # every key is optional: without them the app runs locally with rule-based AI
npm run dev                  # http://localhost:3000
```

## Before you open a pull request

```bash
npm run check      # lint (ESLint + SonarJS), types, Prettier and unit tests with the coverage gate
npm run test:e2e   # Playwright journeys + axe accessibility checks
```

CI runs the same steps plus a full-history secret scan and a dependency audit.

## Rules of thumb

- **The math decides, the LLM explains.** Amounts, splits, balances and settlements come only from
  [`src/lib/engine`](src/lib/engine), with unit tests. AI output is a draft the person confirms.
- Validate every boundary with zod (API bodies, model output, stored data).
- Storage goes through the `TripRepo` port ([`src/lib/data/repo.ts`](src/lib/data/repo.ts)); add a method to both
  adapters and a test against `LocalRepo`.
- New UI needs accessible names, keyboard support and both themes; add or extend an axe check.
- Tests live in `tests/unit` (Vitest) and `tests/e2e` (Playwright). See [`docs/TESTING.md`](docs/TESTING.md).
- Keep to the enforced limits (see [Code quality standards](README.md#code-quality-standards-enforced-not-aspirational)):
  files under 500 lines, cognitive complexity ≤ 15, cyclomatic complexity ≤ 25, no `eslint-disable` for hook dependencies. When a limit
  bites, split the module rather than suppressing the rule.
- Commit messages: a short imperative subject, then why the change was needed.

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
