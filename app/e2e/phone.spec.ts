import { devices, expect, test, type Page } from "@playwright/test";

// Renders the 3D store, so it needs a graphics card: not among the ones CI runs.
const phone = devices["iPhone 14"];
test.use({ viewport: phone.viewport, userAgent: phone.userAgent, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

const enter = async (page: Page, path: string) => {
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto(path);
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
};
type R3f = { __r3f: { gl: { info: { render: { frame: number } } }; internal: { active: boolean } } };
const frame = (page: Page) => page.evaluate(() => (window as unknown as R3f).__r3f.gl.info.render.frame);

test("phones get their own, smaller pictures and models", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(new URL(r.url()).pathname));
  await enter(page, "/");
  expect(asked).toContain("/textures/phone/skate-wall.webp");
  expect(asked).not.toContain("/textures/skate-wall.webp");
  expect(asked).toContain("/models/phone/william.glb");
  expect(asked).not.toContain("/models/opt/william.glb");
});

test("the address says where the visitor is going before they get there", async ({ page }) => {
  await enter(page, "/");
  await page.getByRole("button", { name: /open menu/i }).tap();
  await page.locator("#mobile-menu button", { hasText: "Music" }).tap();
  await expect.poll(() => page.evaluate(() => location.hash), { timeout: 700, intervals: [50] }).toBe("#music");
});

test("the shop is not drawn behind the open store, and is again on the way back", async ({ page }) => {
  await enter(page, "/?debug=1#shop");
  const store = page.locator(".mobile-store");
  await expect(store).toBeAttached({ timeout: 10_000 });
  await page.waitForTimeout(500);
  await page.touchscreen.tap(195, 330);
  await expect(store).not.toHaveAttribute("inert", { timeout: 10_000 });
  await page.waitForTimeout(1500);
  // Every card's button sits at its foot, beside a name of one line or two.
  const gaps = await store.locator("li", { hasText: "View product" }).evaluateAll((cards) =>
    cards.map((card) => Math.round(card.getBoundingClientRect().bottom - [...card.querySelectorAll("button")].at(-1)!.getBoundingClientRect().bottom)),
  );
  expect(gaps.length).toBeGreaterThan(4);
  expect(new Set(gaps).size).toBe(1);
  const stopped = await frame(page);
  await page.waitForTimeout(500);
  expect(await frame(page)).toBe(stopped);
  await store.getByRole("button", { name: /back to the space/i }).tap();
  await expect.poll(() => frame(page), { timeout: 5_000 }).toBeGreaterThan(stopped + 5);
  await expect(store).toHaveAttribute("inert", "");
  // All the way out: nothing of the page left on top.
  await expect.poll(() => store.evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 5_000 }).toBeLessThan(0.01);
});
