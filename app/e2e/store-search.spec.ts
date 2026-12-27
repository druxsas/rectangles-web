import { expect, test } from "@playwright/test";

/** The search on the counter iMac, where the page is laid onto a display in 3D. */

test("searching on the iMac keeps the page on its display", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto("/?debug=1");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await page.evaluate(() => (window as unknown as { __checkout: { getState: () => { open: () => void } } }).__checkout.getState().open());
  const open = page.getByRole("button", { name: "Search the store" });
  await expect(open).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(3_000);

  /** Whatever clips the page above its own scroller must stay where it is. */
  const moved = () =>
    page.locator("[data-store-root]").evaluate((el) => {
      let sum = 0;
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) sum += Math.abs(n.scrollTop) + Math.abs(n.scrollLeft);
      return sum;
    });
  const before = await moved();

  await open.click();
  const field = page.getByRole("combobox", { name: "Search the store" });
  await expect(field).toBeFocused();
  await field.pressSequentially("night shift p");
  await field.press("ArrowRight");
  await expect(field).toHaveValue("night shift poster");
  await field.press("Escape");
  await field.pressSequentially("vin");
  await page.getByRole("option", { name: /Vinyl records/ }).click();
  await expect(page.getByRole("heading", { name: "Vinyl records" })).toBeInViewport();
  expect(await moved()).toBe(before);

  // Esc in the field is the search's; the visitor is still at the iMac.
  await open.click();
  await field.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(open).toBeVisible();

  // The bar stays in reach however far down the page is, and leads back to the shop floor.
  await page.locator("[data-store-root]").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(page.getByRole("button", { name: /^Cart \(\d+\)$/ })).toBeInViewport();
  const back = page.getByRole("button", { name: /Back to the space/ });
  await expect(back).toBeInViewport();
  await back.click();
  await expect(page.locator("[data-store-root]")).toHaveCount(0, { timeout: 10_000 });
});
