import { expect, test, type Page } from "@playwright/test";

/** From a product's page to the same thing in the 3D shop, and back to its page. */

async function openStore(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto("/?debug=1&quality=low#shop");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => (window as unknown as { __checkout: { getState: () => { open: () => void } } }).__checkout.getState().open());
  const store = page.locator("[data-store-root]");
  await expect(store.getByRole("button", { name: "Back to the space" })).toBeInViewport({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  return store;
}
/** Pressed where it is: on the iMac the page is laid in 3D. */
const press = (page: Page, name: string | RegExp) => page.locator("[data-store-root]").getByRole("button", { name }).first().evaluate((el) => (el as HTMLElement).click());

for (const [device, width, height] of [["a computer", 1280, 720], ["a phone", 390, 844]] as const)
  test(`a garment goes to its 3D view and back as it was chosen, on ${device}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const store = await openStore(page);
    await press(page, "View Vinyl Culture Hoodie");
    await expect(store.getByRole("heading", { level: 1, name: "Vinyl Culture Hoodie" })).toBeVisible();
    await press(page, "Black");
    await press(page, /^L$/);
    await press(page, "View in 3D");
    const view = page.getByRole("dialog", { name: "Vinyl Culture Hoodie" });
    await expect(view).toBeVisible({ timeout: 20_000 });
    await expect(view.getByRole("radio", { name: "Black" })).toBeChecked();
    await expect(view.getByRole("radio", { name: "L", exact: true })).toBeChecked();
    // The way back clears the title and the close button.
    const back = view.getByRole("button", { name: "Back to shop" });
    const [a, b] = [(await back.boundingBox())!, (await view.getByRole("heading").boundingBox())!];
    expect(a.x + a.width <= b.x || a.y + a.height <= b.y).toBe(true);
    // Something else chosen in 3D comes back too.
    await view.getByRole("radio", { name: "XL", exact: true }).click();
    await back.click();
    await expect(view).toBeHidden();
    await expect(store.getByRole("heading", { level: 1, name: "Vinyl Culture Hoodie" })).toBeInViewport({ timeout: 20_000 });
    await expect(store.getByRole("button", { name: "XL", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(store.getByRole("group", { name: "3 of 4" })).toBeInViewport();
  });

test("a custom setup goes to its 3D view and back without asking to save it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const store = await openStore(page);
  await press(page, "View Rectangle's Complete");
  await expect(store.getByRole("heading", { level: 1, name: "Build your setup." })).toBeVisible();
  await store.getByRole("radiogroup", { name: "Deck graphic" }).getByRole("radio").nth(3).evaluate((el) => (el as HTMLElement).click());
  const graphic = await store.getByText(/^Deck graphic: /).textContent();
  await press(page, "View in 3D");
  const back = page.getByRole("button", { name: "Back to shop" });
  await expect(back).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".deck-custom .deck-title")).toHaveText(graphic!.replace("Deck graphic: ", ""));
  await back.click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(store.getByRole("heading", { level: 1, name: "Build your setup." })).toBeInViewport({ timeout: 20_000 });
  await expect(store.getByText(graphic!)).toBeVisible();
});

test("a piece picked in the shop itself has no way back to a page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const store = await openStore(page);
  await press(page, "View Night Shift — Physical Edition");
  await expect(store.getByRole("heading", { level: 1, name: "Night Shift — Physical Edition" })).toBeVisible();
  // Not on the shop's floor yet.
  await expect(store.getByRole("button", { name: "View in 3D" })).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { __garment: { getState: () => { open: (id: string) => void } } }).__garment.getState().open("tee-1"));
  await expect(page.getByRole("dialog", { name: "Desktop Culture Tee" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to shop" })).toHaveCount(0);
});
