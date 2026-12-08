# ADR-0019: Fair-share explanations and trip changes from the chat

**Status:** Accepted
**Date:** 2026-12-08

## Context

People asked the assistant "why is Udit's share 59% and Aman's 41%?" and got two raw lines of numbers. The 59% on
the overview is who _paid_, not who _owes_, and nothing said which expenses made the shares uneven or what to do
about it. People also wanted to run the trip from the chat ("Riya paid 600 for dinner", "settle up") instead of
opening forms.

## Decision

- **Fairness engine (`lib/engine/fairness.ts`, pure and tested).** For each person: paid, share, both as a percentage
  of spending, the gap to an even split, and the expenses behind it, each with one of four reasons: left out of an
  even split while on the trip, not on the trip then, split unevenly, or shared by fewer people.
  `suggestFixes` proposes, in order: add people who were left out of an even split while there (a common slip),
  the settle-up payments with the fewest transfers, or letting whoever owes most pay for the next shared costs.
- **Chat commands (`lib/ai/chatActions.ts`).** Plain rules on the device read payments ("Aman paid Udit 2220"),
  "settle up", new expenses ("add 400 for snacks", "Riya paid 600 for dinner split between Karan and me"), adding a
  person, adding people to an expense and deleting the latest expense. No model decides a change.
- **Confirm first.** A command only drafts the change and shows it in words with a button. Tapping it runs the same
  checked actions as the rest of the app (split checks, join dates, admin rules, conflict-safe edits); the result or
  the reason it failed shows under the button.

## Options considered

| Option                                   | Pros                                                             | Cons                                                      |
| ---------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------- |
| Model turns text into actions            | Understands more phrasing                                        | Needs quota, can misread amounts or names, harder to test |
| **Rules on the device + confirm button** | Deterministic, tested, works offline, nothing leaves the browser | Fixed phrasings                                           |
| Forms only                               | Already exists                                                   | Slower for quick changes                                  |

## Consequences

- Answers about shares now explain themselves and point at fixes; the numbers come from the same balances as
  everywhere else.
- Unusual phrasings fall through to the normal answer, and the forms still work for everything.
- Follow-up: let the live assistant suggest a command in its reply when quota allows, still behind the same button.
