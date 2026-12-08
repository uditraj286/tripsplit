# Accessibility

TripSplit targets **WCAG 2.2 level AA** on every screen, in light and dark themes, from phone to desktop.

## How it is enforced

- **axe-core in CI:** the Playwright journeys run axe (WCAG 2.0/2.1/2.2 A and AA rules) on home, sign-in, every trip
  page, the assistant, the route tools and the family page, in both themes. Any violation fails the build
  ([`tests/e2e/pages.spec.ts`](tests/e2e/pages.spec.ts), [`tests/e2e/journeys.spec.ts`](tests/e2e/journeys.spec.ts)).
- **Whole-page scans:** people, assistant and join pages are scanned as full pages, including the header, navigation
  and dialogs, not only `main` ([`journeys.spec.ts`](tests/e2e/journeys.spec.ts)).
- **Reflow (WCAG 1.4.10):** at 320 px wide, the overview, expenses, balances, settle and people pages have no sideways
  scrolling ([`journeys.spec.ts`](tests/e2e/journeys.spec.ts)).
- **Keyboard-only journey:** a test opens the demo, adds an expense and sees the balance change using only Tab, typing
  and Enter ([`journeys.spec.ts`](tests/e2e/journeys.spec.ts)).
- **Component tests** check roles and names: segmented controls move with arrow keys, dialogs pass Escape to their owner, errors are
  announced as alerts and toasts as status messages ([`tests/unit/components.test.tsx`](tests/unit/components.test.tsx)).

## What is built in

- A **skip link** to the main content, one `h1` per page and landmark regions.
- Real buttons, links, labels and fieldsets; segmented controls are `radiogroup`s; visible focus rings.
- **Colour never carries meaning alone:** balances say "owes" or "is owed", charts have text captions, legends and
  accessible names.
- **Reduced motion** is respected: animations stop and counters jump to their final value.
- Error messages say what to do in plain words ("The join code has 6 letters and numbers, like K7QF3M.").
- Touch targets are at least 44 px; layouts reflow from 320 px wide; text scales with the browser.
- Native `<dialog>` for sheets, so focus is trapped and returned by the browser.

## Known limits

- The 3D route map is visual; the same route is always listed as text (stops, modes, distances and times) beside it.
- Receipt scanning needs a camera or a photo; every expense can also be typed.

Found a barrier? Please open an issue with the page and what you were trying to do.
