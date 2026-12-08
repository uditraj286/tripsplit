import { test, expect, type Page, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { scenario } from "../fixtures";

async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let step = 0; step < 100; step++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

test("keyboard only: demo, expense, balance", async ({ page }) => {
  await page.goto("/");
  await tabTo(page, page.getByRole("button", { name: "Try the demo" }));
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/t\/[^/]+$/);
  const balance = page
    .getByText("Your balance", { exact: true })
    .first()
    .locator("..")
    .locator("..")
    .locator("..");
  await expect(balance).toBeVisible();
  const before = await balance.innerText();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Add expense" });
  await tabTo(page, dialog.getByLabel("Amount", { exact: true }));
  await page.keyboard.type("4000");
  await tabTo(page, dialog.getByLabel("What was it for?"));
  await page.keyboard.type("Keyboard dinner");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Expense added", { exact: true })).toBeVisible();
  await expect(balance).not.toHaveText(before);
  await expect(page.getByText("Keyboard dinner").first()).toBeVisible();
});

test("golden trip shows the exact total and all three transfers", async ({ page }) => {
  const b = scenario();
  await page.goto("/");
  await page.evaluate((bundle) => {
    sessionStorage.setItem("tripsplit.local.me", JSON.stringify({ uid: "aman", name: "Aman" }));
    localStorage.setItem("tripsplit.local.trip." + bundle.trip.id, JSON.stringify(bundle));
  }, b);
  await page.goto("/t/trip1/expenses");
  await expect(page.locator("main")).toContainText("₹12,600");
  await page.goto("/t/trip1/settle");
  for (const [name, amount] of [
    ["Karan", "₹2,900"],
    ["Riya", "₹1,700"],
    ["Neha", "₹300"],
  ] as const) {
    const row = page.getByRole("listitem").filter({ hasText: name }).filter({ hasText: amount });
    // Aman is the signed-in person here, so the app says "you".
    await expect(row.first()).toContainText("you");
  }
});

test("axe on home, overview, route and family in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  async function audit(label: string) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const result = await new AxeBuilder({ page })
        .include("main")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect
        .soft(
          result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          label + colorScheme,
        )
        .toEqual([]);
    }
  }
  const demo = page.getByRole("button", { name: "Try the demo" });
  await expect(demo).toBeVisible();
  await audit("home");
  await demo.click();
  await page.waitForURL(/\/t\/[^/]+$/);
  const trip = page.url();
  await expect(page.getByText("Daily spend").first()).toBeVisible();
  await audit("overview");
  await page.goto(trip + "/route");
  await expect(page.locator("#trip-cost")).toBeVisible();
  await audit("route");
  await page.goto(trip + "/people");
  await page.getByRole("button", { name: "Turn on the family link" }).click();
  const link = page.getByRole("link", { name: "See what family sees" });
  await page.goto((await link.getAttribute("href"))!);
  await expect(page.getByText("Family view · read only")).toBeVisible();
  await audit("family");
});

test("axe on the whole page for people, assistant and join, in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
  const trip = page.url();
  const pages: [string, string, RegExp][] = [
    ["people", trip + "/people", /people|members/i],
    ["assistant", trip + "/assistant", /assistant|ask/i],
    ["join", "/join/ABC234", /join/i],
  ];
  for (const [label, url, heading] of pages) {
    await page.goto(url);
    await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect
        .soft(
          result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          label + colorScheme,
        )
        .toEqual([]);
    }
  }
});

test("content reflows at 320 px wide with no sideways scrolling (WCAG 1.4.10)", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
  const trip = page.url();
  for (const path of ["", "/expenses", "/balances", "/settle", "/people"]) {
    await page.goto(trip + path);
    await expect(page.locator("main")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect.soft(overflow, `sideways scroll on ${path || "/"}`).toBeLessThanOrEqual(1);
  }
});
