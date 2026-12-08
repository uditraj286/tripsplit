# Architecture

TripSplit is one Next.js 16 app (React 19, strict TypeScript). Its design follows one principle:
**the math decides, the LLM explains.** Every amount, split, balance and settlement comes from a pure, tested engine.
AI only turns text or photos into drafts that people confirm, and answers questions using the engine's numbers.

## System overview

```mermaid
flowchart LR
  subgraph Browser
    UI["Screens and components<br/>src/app, src/components"]
    Hooks["Hooks<br/>src/lib/data/hooks.ts"]
    Actions["Trip actions<br/>src/lib/data/actions.ts"]
    Engine["Money engine (pure)<br/>src/lib/engine"]
    Port{{"TripRepo port<br/>src/lib/data/repo.ts"}}
    Local["LocalRepo<br/>localStorage + BroadcastChannel"]
    Cloud["FirestoreRepo<br/>live snapshots"]
  end
  subgraph Server["Next.js server (Vercel / Cloud Run)"]
    Proxy["proxy.ts<br/>nonce CSP per request"]
    API["API routes<br/>/api/ai/*, /api/fx, /api/geocode, /api/sights"]
    Sec["lib/security<br/>rate limit · body cap · same-origin · ID token"]
    AI["AI clients<br/>Gemini chat · Groq parse/receipt/suggest"]
    Rules["Rule-based fallbacks<br/>localParse, curated tips"]
  end
  FS[("Cloud Firestore<br/>firestore.rules")]

  UI --> Hooks --> Actions --> Port
  UI --> Engine
  Actions --> Engine
  Port --> Local
  Port --> Cloud --> FS
  UI -- "fetch (same origin)" --> Proxy --> API --> Sec --> AI
  AI -. "timeout / quota / bad JSON" .-> Rules
  API --> Engine
```

## Layers

| Layer        | Responsibility                                                                                    | Key files                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Screens      | One route per trip view: overview, route, expenses, balances, settle, people, insights, assistant | `src/app/t/[tripId]/*`, `src/components/*`                                |
| Trip actions | Every change a person can make, with permission checks and activity log                           | `src/lib/data/actions.ts`                                                 |
| Storage port | One interface, two adapters; every edit carries a revision so conflicts fail instead of overwrite | `src/lib/data/repo.ts`, `localRepo.ts`, `firestoreRepo.ts`                |
| Money engine | Splits, exact rounding, eligibility windows, balances, fewest-payment settlement, FX, analysis    | `src/lib/engine/*`                                                        |
| Domain types | zod schemas for every stored and transmitted object                                               | `src/lib/domain/types.ts`                                                 |
| AI           | Prompts, schemas, failover across keys and models, plain-text output, rule fallbacks              | `src/lib/ai/*`                                                            |
| Security     | CSP, rate limits, body caps, same-origin, token check, logging                                    | `src/proxy.ts`, `src/lib/security/*`, `next.config.ts`, `firestore.rules` |

## Data model (Firestore)

```mermaid
erDiagram
  TRIP ||--o{ MEMBER : has
  TRIP ||--o{ STOP : "route of"
  TRIP ||--o{ EXPENSE : records
  TRIP ||--o{ PAYMENT : "settles with"
  TRIP ||--o{ PRICE : tracks
  TRIP ||--o{ ACTIVITY : logs
  TRIP ||--o| FAMILY_VIEW : "shares (no money)"
  TRIP {
    string id
    string name
    string currency
    string status
    string joinCode
    int rev
  }
  MEMBER {
    string uid
    string name
    string role
    list intervals "joined / left windows"
    string upi
  }
  STOP {
    string name
    string modeIn
    int arriveAt
    int departAt
    int rev
  }
  EXPENSE {
    int amount
    string currency
    float fxRate
    string paidBy
    map split
    string category
    int occurredAt
    int rev
  }
  PAYMENT {
    string from
    string to
    int amount
    string method
  }
```

Collections live under `tripsplit_trips/{tripId}/…`; invites (`tripsplit_invites`) and family views
(`tripsplit_family`) are top-level so a code or secret link can be looked up without listing anything.

## Real-time edits and conflicts

```mermaid
sequenceDiagram
  participant A as Aman
  participant B as Riya
  participant DB as Firestore
  A->>DB: edit expense (rev 3 → 4)
  B->>DB: edit same expense (based on rev 3)
  DB-->>A: ok, snapshot rev 4 to everyone
  DB-->>B: rejected: rev must be 3 + 1 of current (4)
  B->>B: "Someone changed this first" — reload and retry
```

## An AI request

1. The browser posts JSON to `/api/ai/*` with the Firebase ID token.
2. `proxy.ts` has already set the page's nonce CSP; the route checks content type, size, origin, token and rate limit.
3. The body is validated with zod. Traveller names are replaced before anything is sent to a model.
4. The model is called with a deadline; on failure the next key or model is tried, then a rule-based answer.
5. The reply is validated against a zod schema and returned as a draft. Amounts are recomputed by the engine.

## Decisions

Architecture decision records live in [`docs/adr`](adr): the 3D route map, the trip assistant, fair shares, the
price tracker, the Gemini/Groq split and others.
