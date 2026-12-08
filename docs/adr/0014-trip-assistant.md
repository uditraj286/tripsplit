# ADR-0014: A dedicated trip assistant

## Context

The overview combined trip questions, expense drafts, and receipt scans in one input. The assistant needs a
conversation of its own, while people still need quick ways to enter expenses.

## Decision

- Add an Ask TripSplit route inside the existing member-gated trip shell. The overview opens that route.
- Answer money and itinerary questions using the current trip data in the browser. Use the existing travel ideas
  service for supported destinations, sending only a public place name and the length of stay. Keep the chat in
  memory while the page is open. Use travel notes when the provider is unavailable.
- Keep quick entry and receipt scans under Expenses. Plain text expense drafts are parsed on the device and
  reviewed in the existing form.
- Share one activity animation across chat, stop ideas, and receipt scanning. Visible labels describe the current
  task and remain readable with reduced motion.

## Update: help card, floating launcher and live answers (8 Dec)

**Status:** Accepted

### Context

Open questions (weather, packing, "is the fort open today", "is our budget OK") only got "I can help with…". The
chat was a wide console with controls people rarely used (stop-context switch, quote-reply, a hidden suggestions
panel). The design target is a floating help card: headline, glowing orb, three suggestion chips, pill composer.

### Decision

- **One conversation, two places.** `TripChatProvider` (in `TripShell`) holds the turns. A floating orb button on
  every trip page opens it as a panel (a full sheet below 640 px; Esc closes and returns focus). The Ask TripSplit
  tab shows it full screen over a blurred photo of the next stop. Text only: no voice.
- **Only useful controls:** trip pill, New chat, Close, suggestion chips (starters and follow-ups), Copy, the page
  link of an answer, and Send/Stop. Removed: stop-context switch, expand, quote-reply, the suggestions panel.
- **Answer routing stays "the math decides".** Money, balances, route and next stop are answered locally from the
  trip analysis. Stop ideas keep `/api/ai/suggest`. Everything else goes to `POST /api/ai/chat`: Gemini with Google
  Search grounding, given a facts sheet built in the browser from the live trip (`lib/ai/chatFacts.ts`), told to
  take every number from it and to treat facts and question as data. Plain text, ≤ 1,200 characters, with an
  optional page link. Without Gemini, or on failure, a local helpful reply.
- **Privacy.** Names, emails and ids never leave the browser: members become "Traveler 1…n" in the facts, the
  question and the last four turns; the reply's aliases are mapped back on the device. The route has the AI rate
  limit, same-origin and body caps, the ID-token check and a zod schema (facts ≤ 6 KB).

### Consequences

- Open questions get grounded, current answers that never invent amounts.
- Answers that mention a person are only as good as the alias mapping; names inside free text are matched as
  whole words.
- Revisit streaming the reply if Gemini answers feel slow (the search-grounded call takes a few seconds).
