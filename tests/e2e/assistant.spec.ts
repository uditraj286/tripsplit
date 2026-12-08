import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";

function responseGate() {
  let release = () => {};
  const pending = new Promise<void>((done) => {
    release = done;
  });
  return { pending, release };
}

test("the assistant answers from trip data, uses live AI for open questions, and never sends names", async ({
  page,
}) => {
  const ideas: unknown[] = [];
  const chats: string[] = [];
  const slow = responseGate();
  await page.route("**/api/ai/suggest", async (route) => {
    ideas.push(route.request().postDataJSON());
    await slow.pending;
    await route.fulfill({
      json: {
        source: "ai",
        data: {
          see: [{ name: "Ana Sagar Lake", why: "A lakeside walk" }],
          eat: [{ name: "Sohan halwa", why: "A traditional sweet" }],
          bestTime: "Late afternoon",
          tip: "Leave time for the onward journey.",
        },
      },
    });
  });
  await page.route("**/api/ai/chat", async (route) => {
    chats.push(route.request().postData() ?? "");
    await route.fulfill({ json: { answer: "Cool nights: Traveler 1 should pack a jacket.", source: "ai" } });
  });

  try {
    await page.goto("/");
    await page.getByRole("button", { name: "Try the demo" }).click();
    await page.waitForURL(/\/t\/[^/]+$/);
    await page.goto(`${page.url()}/assistant`);
    await expect(page.getByRole("heading", { name: "Ask TripSplit" })).toBeAttached();
    const chat = page.getByRole("region", { name: "Trip assistant chat" });
    const input = chat.getByRole("textbox", { name: "Ask about this trip" });

    await chat.getByRole("button", { name: "How much have we spent?" }).click();
    const conversation = chat.getByRole("log", { name: "Conversation" });
    await expect(conversation.getByText("Your trip data")).toBeVisible();
    expect(ideas).toHaveLength(0);

    await input.fill("Ideas for Ajmer");
    await input.press("Enter");
    const status = chat.getByRole("status");
    await expect(status).toHaveText("Finding ideas for Ajmer");
    await expect.poll(() => ideas).toEqual([{ place: "Ajmer", days: 1 }]);
    slow.release();
    await expect(conversation.getByText(/Ana Sagar Lake/)).toBeVisible();

    await input.fill("Is it cold at night? Ask for Neha");
    await chat.getByRole("button", { name: "Send message" }).click();
    // Earlier answers can carry the same source label: check the newest one.
    await expect(
      conversation.getByText("Live from Google Search · check before you go").last(),
    ).toBeVisible();
    await expect.poll(() => chats.length).toBe(1);
    for (const name of ["Neha", "Aman"]) expect(chats[0]).not.toContain(name);

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()?.width ?? 0,
    );
    const audit = await new AxeBuilder({ page })
      .include('[aria-label="Trip assistant chat"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
    await chat.getByRole("button", { name: "New chat" }).click();
    await expect(conversation).toHaveCount(0);
    await expect(input).toBeFocused();
  } finally {
    slow.release();
  }
});

test("the floating assistant opens on other trip pages and closes with Escape", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
  const launcher = page.getByRole("button", { name: "Ask TripSplit" });
  await launcher.click();
  const panel = page.getByRole("dialog", { name: "Ask TripSplit" });
  await expect(panel.getByRole("textbox", { name: "Ask about this trip" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test("receipt scanning shares the AI status and opens a draft for review", async ({ page }) => {
  const receipt = responseGate();
  await page.route("**/api/ai/receipt", async (route) => {
    await receipt.pending;
    await route.fulfill({
      json: { title: "Cafe lunch", amount: 80000, currency: "INR", occurredAt: null, category: "food" },
    });
  });
  try {
    await page.goto("/");
    await page.getByRole("button", { name: "Try the demo" }).click();
    await page.waitForURL(/\/t\/[^/]+$/);
    await page.goto(`${page.url()}/expenses`);
    const quick = page.getByRole("region", { name: "Quick add" });
    await expect(quick.getByRole("button", { name: "Scan receipt" })).toBeVisible();
    const photo = await sharp({ create: { width: 24, height: 24, channels: 3, background: "white" } })
      .png()
      .toBuffer();
    await quick
      .locator('input[type="file"]')
      .setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: photo });
    await expect(quick.getByRole("status")).toHaveText("Reading the receipt");
    receipt.release();
    const review = page.getByRole("dialog", { name: "Add expense" });
    await expect(review.getByRole("textbox", { name: "What was it for?" })).toHaveValue("Cafe lunch");
  } finally {
    receipt.release();
  }
});

test("smart tips suggest a cheaper leg and Ask why answers with a comparison", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
  await page.goto(`${page.url()}/route`);
  const tips = page.getByRole("region", { name: "Smart tips" });
  await expect(
    tips.getByText(/Jaipur → Ajmer: the train instead of a car saves about ₹[\d,]+ for 3 people/),
  ).toBeVisible();
  await tips.getByRole("button", { name: "Ask why" }).first().click();
  const panel = page.getByRole("dialog", { name: "Ask TripSplit" });
  await expect(
    panel.getByText(/^Yes\. The train costs about ₹[\d,]+ less than the car \/ cab/),
  ).toBeVisible();
  await expect(panel.getByRole("list", { name: "Travel options" }).getByRole("listitem")).not.toHaveCount(0);
  const audit = await new AxeBuilder({ page })
    .include('[aria-label="Smart tips"], #tips-route, [role="dialog"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Switch Jaipur to Ajmer to train" }).click();
  await expect(page.getByRole("combobox", { name: "How to get from Jaipur to Ajmer" })).toHaveValue("train");
});

test("the assistant explains uneven shares and makes trip changes only after a tap", async ({ page }) => {
  await page.route("**/api/ai/**", (route) => route.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
  const trip = page.url();
  await page.goto(`${trip}/assistant`);
  const chat = page.getByRole("region", { name: "Trip assistant chat" });
  const input = chat.getByRole("textbox", { name: "Ask about this trip" });
  const conversation = chat.getByRole("log", { name: "Conversation" });

  // Why shares differ, tied to real expenses, with fixes as buttons.
  await input.fill("why is Neha's share less than the others?");
  await input.press("Enter");
  await expect(conversation.getByText("What moves Neha’s share")).toBeVisible();
  await expect(conversation.getByText(/Neha wasn’t on the trip then/).first()).toBeVisible();
  const changes = conversation.getByRole("list", { name: "Changes you can make" });
  await changes.getByRole("button", { name: /^Riya paid Neha ₹/ }).click();
  await expect(changes.getByText("Payment recorded.")).toBeVisible();

  // A command drafts an expense; nothing is saved until the button is tapped.
  await input.fill("Riya paid 600 for chai split between Karan and me");
  await input.press("Enter");
  await expect(conversation.getByRole("heading", { name: "Ready to add “Chai”" })).toBeVisible();
  await conversation.getByRole("button", { name: "Add Chai · ₹600" }).click();
  await expect(conversation.getByText("Added “Chai”.")).toBeVisible();

  await page.goto(`${trip}/expenses`);
  await expect(page.getByRole("button", { name: /^Food: Chai Riya paid/ })).toBeVisible();

  await page.goto(`${trip}/assistant`);
  const axe = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  expect(axe.violations).toEqual([]);
});
