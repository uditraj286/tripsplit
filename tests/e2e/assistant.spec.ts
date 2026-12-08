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
    await expect(conversation.getByText("Live from Google Search · check before you go")).toBeVisible();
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
