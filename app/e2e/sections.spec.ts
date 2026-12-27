import { expect, test } from "@playwright/test";

// Walks the 3D store, so it needs a graphics card: not among the ones CI runs.
test("each section has its own address, which opens there and follows the walk", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/?debug=1#games");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  const nav = page.getByRole("navigation", { name: "Primary" }).locator("ol").first();
  const here = (name: string) => expect(nav.getByRole("button", { name })).toHaveAttribute("aria-current", "step");
  const hash = () => page.evaluate(() => location.hash);
  await here("games");
  expect(await hash()).toBe("#games");
  await nav.getByRole("button", { name: "music" }).click();
  await expect.poll(hash, { timeout: 10_000 }).toBe("#music");
  // Typed over in the address bar.
  await page.evaluate(() => void (location.hash = "#skate"));
  await here("skate");
  await expect.poll(() => page.evaluate(() => Math.round((scrollY / innerHeight) * 100) / 100), { timeout: 10_000 }).toBe(3);
  await nav.getByRole("button", { name: "facade" }).click();
  await expect.poll(hash, { timeout: 10_000 }).toBe("");
  expect(await page.evaluate(() => location.search)).toBe("?debug=1");
});
