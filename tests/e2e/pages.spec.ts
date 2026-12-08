import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGES = [
  {
    path: "/expenses",
    text: /^\d+ bills · ₹[\d,]+ in total · your part ₹[\d,]+\. Tap a bill to change it\.$/,
  },
  { path: "/balances", text: /still (?:has|have) to pay\./ },
  { path: "/settle", text: "Pay the person shown, by UPI or cash." },
  { path: "/insights", text: /^Most money went on / },
];

test("expenses, balances, settle up and insights read plainly and pass axe in both themes on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
  const trip = page.url();
  for (const { path, text } of PAGES) {
    await page.goto(trip + path);
    await expect(page.getByText(text).first()).toBeVisible();
    // Whole rupees in the summaries: no "27.1K" style numbers.
    await expect(page.locator("main")).not.toContainText(/₹\d+(?:\.\d)?K(?=[\s.,)]|$)/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
    for (const scheme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      const audit = await new AxeBuilder({ page })
        .include("main")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(audit.violations, `${path} ${scheme}`).toEqual([]);
    }
  }
});

test("Daily spend updates after saving an expense on the overview without a reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
  const chart = page.getByRole("region", { name: "Daily spend" });
  await expect(chart).toBeVisible();
  await page
    .getByRole("navigation", { name: "Trip sections" })
    .getByRole("button", { name: "Add expense" })
    .click();
  const form = page.getByRole("dialog", { name: "Add expense" });
  await form.getByLabel("Amount", { exact: true }).fill("12345");
  await form.getByLabel("What was it for?").fill("Daily chart regression");
  await form.getByLabel("When", { exact: true }).fill("2035-04-09T12:00");
  await form.getByRole("button", { name: /^Add expense/ }).click();
  await expect(form).toBeHidden();
  const newDay = chart.getByRole("button", { name: "9 Apr: ₹12,345" });
  await expect(newDay).toHaveAttribute("aria-pressed", "true");
  await expect(chart.getByText("₹12,345", { exact: true })).toBeVisible();
  await chart.scrollIntoViewIfNeeded();
  await expect(newDay).toBeInViewport();
  await chart.getByRole("button", { name: "Previous spending day" }).click();
  await expect(newDay).toHaveAttribute("aria-pressed", "false");
  await chart.getByRole("button", { name: "Next spending day" }).click();
  await newDay.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(newDay).toHaveAttribute("aria-pressed", "false");
  await expect(chart.getByRole("button", { pressed: true })).toBeFocused();
  await page.keyboard.press("End");
  await expect(newDay).toBeFocused();
  await expect(newDay).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("the sign-in page works without accounts set up and passes axe", async ({ page }) => {
  await page.goto("/login?next=//evil.example");
  // e2e runs with Firebase off, so the page says so and offers to carry on in this browser.
  await expect(page.getByRole("heading", { name: "Accounts are off on this server" })).toBeVisible();
  const go = page.getByRole("link", { name: "Continue without an account" });
  await expect(go).toHaveAttribute("href", "/");
  for (const scheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const audit = await new AxeBuilder({ page })
      .include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations, scheme).toEqual([]);
  }
  await go.click();
  await expect(page).toHaveURL(/\/$/);
});
