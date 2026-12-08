# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** button (Security tab →
Advisories). Don't open a public issue. You can expect a first reply within 72 hours.

## Threat model

| Threat                                         | Control                                                                                                                                                                                          | Where                                                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Someone reads or edits another group's trip    | Firestore rules: members only; admins alone change roles and settings; every write checked against a field allow-list; money must be a whole number within bounds; deny-all at the end           | [`firestore.rules`](firestore.rules)                                                                               |
| Concurrent edits silently overwrite each other | Every edit carries the revision it was based on; a stale write fails with a conflict instead of overwriting                                                                                      | [`src/lib/data/repo.ts`](src/lib/data/repo.ts), `firestore.rules` (`rev`)                                          |
| Cross-site scripting                           | Per-request nonce Content-Security-Policy with `strict-dynamic`, no `unsafe-inline` scripts; API responses get `default-src 'none'`; React escapes all text; AI output is stripped to plain text | [`src/proxy.ts`](src/proxy.ts), [`src/lib/security/csp.ts`](src/lib/security/csp.ts)                               |
| Clickjacking, downgrade, sniffing              | `X-Frame-Options: DENY`, `frame-ancestors 'none'`, HSTS with preload, `nosniff`, strict referrer and permissions policies                                                                        | [`next.config.ts`](next.config.ts)                                                                                 |
| Abuse of the AI endpoints (cost, spam)         | Firebase ID-token check, same-origin only, JSON content type, body-size caps, zod validation, per-client rate limits, deadlines and rule-based fallbacks                                         | [`src/lib/security`](src/lib/security), [`src/app/api`](src/app/api)                                               |
| Prompt injection from receipts or chat         | Model output is parsed against zod schemas and only ever becomes a draft the person reviews; every amount, split and settlement is computed by the engine, never by the model                    | [`src/lib/ai/schemas.ts`](src/lib/ai/schemas.ts), [`src/lib/engine`](src/lib/engine)                               |
| Leaking secrets                                | Keys live only in the host's environment; only `NEXT_PUBLIC_*` reaches the browser; gitleaks scans the full history on every push                                                                | [`.env.example`](.env.example), [CI](.github/workflows/ci.yml)                                                     |
| Vulnerable dependencies                        | `npm audit --omit=dev --audit-level=high` fails CI; Dependabot opens weekly updates; CodeQL scans the code                                                                                       | [CI](.github/workflows/ci.yml), [`dependabot.yml`](.github/dependabot.yml), [CodeQL](.github/workflows/codeql.yml) |
| Personal data sent to third parties            | Names and emails are never sent to AI or map services; coordinates are rounded; family links show route and first names only, never money                                                        | [`src/lib/engine/family.ts`](src/lib/engine/family.ts)                                                             |

## Tests

Security behaviour is unit-tested in [`tests/unit/security.test.ts`](tests/unit/security.test.ts) (CSP, proxy, rate
limiter, body caps, token check, logging) and [`tests/unit/apiRoutes.test.ts`](tests/unit/apiRoutes.test.ts) (every
AI route answers 400 / 401 / 415 / 429 correctly).

## Supported versions

Only the `main` branch, deployed at https://tripsplit-peach.vercel.app, is supported.
