import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

async function elevationTile() {
  const size = 256;
  const pixels = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const metres = 200 + Math.round(170 * Math.sin((x / size) * Math.PI) * Math.sin((y / size) * Math.PI));
      const sample = metres + 32768;
      const offset = (y * size + x) * 3;
      pixels[offset] = sample >> 8;
      pixels[offset + 1] = sample % 256;
    }
  }
  return sharp(pixels, { raw: { width: size, height: size, channels: 3 } })
    .png()
    .toBuffer();
}

function waitForFrames(page: Page) {
  return page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let frames = 0;
        const next = () => {
          if (++frames >= 8) resolve();
          else requestAnimationFrame(next);
        };
        requestAnimationFrame(next);
      }),
  );
}

test("one vehicle plays at a time with a steady camera and a working Stop button", async ({ page }) => {
  // This checks WebGL animation timing (the train moving across the 3D map). CI runners have no GPU, so the map
  // renders in software and frames are too slow to measure. It runs on developer machines (npm run test:e2e).
  test.skip(!!process.env.CI, "WebGL animation timing needs a GPU; CI runners render in software.");
  const terrain = await elevationTile();
  await page.route("https://tiles.openfreemap.org/**", (route) => {
    if (!route.request().url().includes("/styles/")) return route.fulfill({ status: 404 });
    return route.fulfill({
      json: {
        version: 8,
        sources: {
          openmaptiles: { type: "vector", tiles: ["https://tiles.openfreemap.org/{z}/{x}/{y}.pbf"] },
        },
        layers: [],
      },
    });
  });
  await page.route("https://server.arcgisonline.com/**", (route) => route.fulfill({ status: 404 }));
  await page.route("https://s3.amazonaws.com/elevation-tiles-prod/**", (route) =>
    route.fulfill({
      body: terrain,
      contentType: "image/png",
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await page.route("**/api/sights?**", (route) => route.fulfill({ json: { sights: [] } }));

  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/t\/[^/]+$/);
  await page.goto(`${page.url()}/route`);
  await expect(page.getByRole("button", { name: "Show Delhi on the map" })).toBeVisible();
  const openMap = page.getByRole("button", { name: "View on map" });
  if (await openMap.isVisible()) await openMap.click();
  const map = page.locator(".ts-map");
  await expect(map.locator(".ts-stop").first()).toBeVisible();
  await expect(map.locator('img[src*="/vehicles/"]')).toHaveCount(0);

  const play = map.getByRole("button", { name: "Play route" });
  const stop = map.getByRole("button", { name: "Stop", exact: true });
  const front = map.locator('.ts-moving[data-part="front"]');
  const train = front.and(map.locator('[data-mode="train"]'));

  // Stop during the camera approach, then restart immediately.
  await play.click();
  await stop.click();
  await expect(play).toBeVisible();
  await expect(train).toHaveCount(0);

  await play.click();
  await expect(train).toBeVisible();
  await expect
    .poll(() => train.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  // The whole train (engine + carriages) shows while it is on its leg. Checked as soon as it appears: on a slow CI
  // machine the leg can finish before a later check runs.
  await expect(map.locator('.ts-moving[data-mode="train"]:visible')).toHaveCount(5);
  const start = await train.boundingBox();
  const delhi = map.locator(".ts-stop", { hasText: "Delhi" });
  const departure = await delhi.boundingBox();
  expect(departure).not.toBeNull();
  await expect
    .poll(async () => {
      const current = await train.boundingBox();
      return current && start ? start.y - current.y : 0;
    })
    .toBeGreaterThan(18);
  expect(Math.abs(((await delhi.boundingBox())?.y ?? 0) - (departure?.y ?? 0))).toBeGreaterThan(20);
  await expect(front).toHaveCount(1);

  await stop.click();
  await expect(play).toBeVisible();
  await expect(front).toHaveCount(0);
  const stopped = await delhi.boundingBox();
  await waitForFrames(page);
  expect(Math.abs(((await delhi.boundingBox())?.y ?? 0) - (stopped?.y ?? 0))).toBeLessThanOrEqual(2);

  // The short Ajmer → Pushkar leg fits in one view. Its car moves while the landmarks stay still.
  await play.click();
  await expect(map.getByText(/Ajmer → Pushkar/)).toBeVisible({ timeout: 20_000 });
  const car = front.and(map.locator('[data-mode="car"]'));
  await expect(car).toBeVisible();
  const carStart = await car.boundingBox();
  const ajmer = map.locator(".ts-stop", { hasText: "Ajmer" });
  const fixed = await ajmer.boundingBox();
  expect(fixed).not.toBeNull();
  await expect
    .poll(async () => {
      const current = await car.boundingBox();
      return current && carStart ? carStart.y - current.y : 0;
    })
    .toBeGreaterThan(18);
  expect(Math.abs(((await ajmer.boundingBox())?.y ?? 0) - (fixed?.y ?? 0))).toBeLessThanOrEqual(2);
  await expect(front).toHaveCount(1);

  await stop.click();
  await expect(play).toBeVisible();
  await expect(front).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await play.click();
  await expect(train).toBeVisible();
  const arrival = await train.boundingBox();
  expect(arrival).not.toBeNull();
  await waitForFrames(page);
  expect(Math.abs(((await train.boundingBox())?.y ?? 0) - (arrival?.y ?? 0))).toBeLessThanOrEqual(2);
  await stop.click();
  await expect(front).toHaveCount(0);

  const expand = map.getByRole("button", { name: "Open the map full screen" });
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await expand.click();
    const dialog = page.getByRole("dialog", { name: "Route map" });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".ts-stop").first()).toBeVisible();
    await expect(page.locator(".ts-map")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(expand).toBeVisible();
  }
});
