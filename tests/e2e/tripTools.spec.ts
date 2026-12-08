import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function axe(page: Page, label: string, scope = "main") {
  for (const scheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const audit = await new AxeBuilder({ page })
      .include(scope)
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations, `${label} ${scheme}`).toEqual([]);
  }
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
});

test("family link shows the route without money, and the route shows prices and booking links", async ({
  page,
}) => {
  const trip = page.url();
  await page.goto(`${trip}/route`);
  const cost = page.locator("#trip-cost");
  await expect(cost.getByRole("heading", { name: "What this trip may cost" })).toBeVisible();
  const comfort = await cost
    .locator("p")
    .filter({ hasText: /^₹[\d,]+$/ })
    .first()
    .innerText();
  await cost.getByRole("radio", { name: "Premium" }).click();
  await expect(
    cost
      .locator("p")
      .filter({ hasText: /^₹[\d,]+$/ })
      .first(),
  ).not.toHaveText(comfort);
  await expect(page.getByRole("link", { name: /^redBus: Pushkar to Udaipur/ })).toHaveAttribute(
    "href",
    "https://www.redbus.in/bus-tickets/pushkar-to-udaipur",
  );

  // No live fare search anywhere: the cost card shows our estimates only.
  await expect(cost.getByRole("button", { name: "Check live prices" })).toHaveCount(0);
  await expect(cost.getByRole("list", { name: "Legs you can check live fares for" })).toHaveCount(0);

  await page.goto(`${trip}/people`);
  await page.getByRole("button", { name: "Turn on the family link" }).click();
  const link = page.getByRole("link", { name: "See what family sees" });
  const href = await link.getAttribute("href");
  expect(href).toMatch(/\/family\/[A-Za-z0-9_-]{24}$/);

  await page.goto(href ?? "/");
  await expect(page.getByText("Family view · read only")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The route" })).toBeVisible();
  await expect(page.locator("main")).toContainText("Udaipur");
  await expect(page.locator("main")).not.toContainText("₹");
  await axe(page, "family");

  // Turning the link off makes the old link stop working.
  await page.goto(`${trip}/people`);
  await page.getByRole("button", { name: "Turn off the family link" }).click();
  await expect(page.getByRole("button", { name: "Turn on the family link" })).toBeVisible();
  await page.goto(href ?? "/");
  await expect(page.getByRole("heading", { name: "This family link is not active" })).toBeVisible();
});

test("compare every way to travel a leg, book it, and log the booking as an expense", async ({
  page,
  context,
}) => {
  // Booking sites open in a new tab; keep the test offline by closing those tabs straight away.
  await context.route(/^https:\/\/(?!localhost)/, (r) => r.abort());
  page.on("popup", (p) => void p.close());
  const trip = page.url();
  await page.goto(`${trip}/route`);

  await page.getByRole("button", { name: "Compare all ways" }).last().click();
  const ways = page.getByRole("list", { name: "Ways to travel Pushkar to Udaipur" });
  await expect(ways).toBeVisible();
  await expect(ways.getByText("Planned")).toBeVisible();
  await expect(ways.getByText("Cheapest")).toBeVisible();
  await expect(ways.getByRole("link", { name: /^Book on AbhiBus/ })).toBeVisible();
  await axe(page, "compare", "#stops");

  await ways.getByRole("link", { name: /^Book on redBus: bus Pushkar to Udaipur/ }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const prompt = page.getByRole("dialog", { name: "Booked the bus Pushkar → Udaipur?" });
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Add it as an expense" }).click();
  await expect(page.getByRole("button", { name: /^Add expense · ₹/ })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /What was it for/i })).toHaveValue(
    "Bus Pushkar → Udaipur (redBus)",
  );
});

test("track a leg's price: log fares, see the best deal and get an alert under a target", async ({
  page,
  context,
}) => {
  await context.route(/^https:\/\/(?!localhost)/, (r) => r.abort());
  page.on("popup", (p) => void p.close());
  await page.goto(`${page.url()}/route`);

  await page.getByRole("button", { name: "Compare all ways" }).last().click();
  const tracker = page.getByRole("region", { name: "Price tracker" });
  // Before any real fare, every booking site shows our own range, marked as an estimate, with a link to check it.
  const guesses = tracker.getByRole("list", { name: "Booking sites with our estimate" });
  await expect(guesses.getByRole("listitem")).toHaveCount(2);
  await expect(guesses.getByText("Our estimate · not a live fare")).toHaveCount(2);
  await expect(guesses.getByRole("link", { name: /^Book on AbhiBus: check the live fare/ })).toBeVisible();
  await expect(tracker.getByRole("list", { name: "Price summary" }).getByText("Expected fare")).toBeVisible();
  await expect(tracker.getByText(/^Expected fare each/)).toBeVisible();

  // No live fare search: no Scan button, and the tracker says plainly that these are our estimates.
  await expect(tracker.getByRole("button", { name: "Scan prices" })).toHaveCount(0);
  await expect(
    tracker.getByText(/^Our estimates from usual fares on these sites, not live prices/),
  ).toBeVisible();
  await expect(page.getByRole("list", { name: "Legs you can check live fares for" })).toHaveCount(0);

  // Back from redBus: the prompt asks for the fare and saves it for the group.
  await page
    .getByRole("list", { name: "Ways to travel Pushkar to Udaipur" })
    .getByRole("link", { name: /^Book on redBus/ })
    .click();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const prompt = page.getByRole("dialog", { name: "Booked the bus Pushkar → Udaipur?" });
  await prompt.getByLabel(/What price did you see on redBus/).fill("620");
  await prompt.getByRole("button", { name: "Only save the price" }).click();
  const summary = tracker.getByRole("list", { name: "Price summary" });
  await expect(summary.getByText("Best now")).toBeVisible();
  await expect(guesses).toHaveCount(0);
  await expect(summary.getByText("₹620", { exact: true }).first()).toBeVisible();

  // A second site, then an alert above the best fare.
  await tracker.getByRole("radio", { name: "Log fare" }).click();
  await tracker.getByLabel("Site", { exact: true }).selectOption("AbhiBus");
  await tracker.getByLabel("Log a fare you saw: price for one person").fill("700");
  await tracker.getByRole("button", { name: "Save fare" }).click();
  await expect(
    tracker.getByRole("list", { name: "Fares by site, last 48 hours" }).getByRole("listitem"),
  ).toHaveCount(2);
  await tracker.getByRole("radio", { name: "Alert" }).click();
  await tracker.getByLabel("Price alert: price for one person").fill("650");
  await tracker.getByRole("button", { name: "Set alert" }).click();
  await expect(tracker.getByText(/Price alert: ₹620 on redBus is under your ₹650 target/)).toBeVisible();
  await expect(page.getByText("Under your alert")).toBeVisible();

  // Pick a site to see it in detail: its chart and the overview table.
  await tracker.getByRole("button", { name: /^redBus/ }).click();
  await tracker.getByRole("radio", { name: "Overview" }).click();
  await expect(
    tracker.getByRole("img", { name: /redBus fares this week: ₹620 to ₹620, 1 seen/ }),
  ).toBeVisible();
  await expect(tracker.getByRole("term").filter({ hasText: "For 4 people" })).toBeVisible();

  const shot = process.env.TRACKER_SHOT ?? "test-results/price-tracker";
  // Fits a phone, a tablet and a desktop without sideways scrolling.
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 2400 });
    await tracker.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(
      width,
    );
    await expect(tracker.getByRole("img", { name: /redBus fares this week/ })).toBeVisible();
    if (process.env.TRACKER_SHOT) await tracker.screenshot({ path: `${shot}-${width}.png` });
  }
  await expect(page.getByRole("status").filter({ hasText: /^Saved/ })).toHaveCount(0);

  // The theme is a class on <html> (dark by default), so check both themes by switching it.
  for (const dark of [false, true]) {
    await page.evaluate((on) => document.documentElement.classList.toggle("dark", on), dark);
    await tracker.screenshot({ path: `${shot}-${dark ? "dark" : "light"}.png` });
    await axe(page, `price tracker ${dark ? "dark" : "light"} theme`, "#stops");
  }
});
