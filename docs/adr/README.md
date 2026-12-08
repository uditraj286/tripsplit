# Architecture decision records

Each record states one decision: its context, the options weighed, and the consequences.
Records are never edited after acceptance. A later record supersedes them instead.

| ADR                                                   | Decision                                                    | Status                                    |
| ----------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------- |
| [0010](0010-landing-shows-the-product.md)             | The landing page shows the product, not decoration          | Superseded by 0011                        |
| [0011](0011-clean-travel-design.md)                   | Clean travel-app design system                              | Superseded by 0012                        |
| [0012](0012-night-glass-dashboard.md)                 | Night-glass dashboard, orange brand, live recommendations   | Accepted                                  |
| [0013](0013-3d-route-map.md)                          | 3D route map with nearby sights                             | Accepted                                  |
| [0014](0014-trip-assistant.md)                        | A dedicated trip assistant                                  | Accepted                                  |
| [0015](0015-smart-tips.md)                            | Smart tips for saving money and time                        | Accepted                                  |
| [0016](0016-family-cost.md)                           | Family link and trip cost estimate                          | Accepted                                  |
| [0017](0017-compare-and-book.md)                      | Compare and book with estimates and deep links              | Accepted                                  |
| [0018](0018-price-tracker.md)                         | Price tracker from cited searches and fares the group saw   | Accepted (live search superseded by 0022) |
| [0019](0019-fair-shares-and-chat-actions.md)          | Fair-share explanations and trip changes from the chat      | Accepted                                  |
| [0020](0020-two-gemini-keys.md)                       | Two Gemini keys with instant failover                       | Accepted (Gemini-only superseded by 0022) |
| [0022](0022-gemini-chat-groq-backup-no-live-fares.md) | Gemini for the chat, Groq for the rest, no live fare search | Accepted                                  |

## About the numbering

Numbers are assigned once and never reused.

- Numbering starts at 0010. The earlier records (up to 0009, for example the "liquid glass" style that ADR-0011
  replaces) belonged to the first prototype and are not kept in this repository. Their lasting outcomes are
  described in [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md): the `TripRepo` port, the pure money engine, and
  "the math decides, the LLM explains".
- 0021 was never accepted, so there is no record for it.

## Writing a new record

Copy any accepted record and take the next free number (0023).
Keep the same sections: Context, Decision, Options considered, Consequences.
