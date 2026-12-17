import { expect, test, type Page } from "@playwright/test";

/** The nav's "Bag" button: puts the purchase bag out of the view, and brings it back. */

const order = {
  number: "R-123456",
  placedAt: "2026-12-17T12:00:00.000Z",
  name: "",
  lines: [{ key: "sessions-01", title: "Rectangle's Sessions — Vol. 01", collection: "music", qty: 1, price: 25 }],
  items: 1,
  total: 25,
};

/** A browser that remembers a purchase (stores/checkout.ts), unless it already has something saved. */
async function withPurchase(page: Page, pickedUp: boolean) {
  const saved = { state: { orders: [order], order, purchased: true, pickedUp, receiptShownFor: order.number }, version: 1 };
  await page.addInitScript((value) => {
    if (!localStorage.getItem("rectangles:orders")) localStorage.setItem("rectangles:orders", value);
  }, JSON.stringify(saved));
}

const bagButton = (page: Page) => page.getByRole("button", { name: "Bag", exact: true });

test("puts the bag away, brings it back, and remembers it", async ({ page }) => {
  await withPurchase(page, true);
  await page.goto("/");
  await expect(bagButton(page)).toHaveAttribute("aria-pressed", "true");
  await bagButton(page).click();
  await expect(bagButton(page)).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(bagButton(page)).toHaveAttribute("aria-pressed", "false");
  await bagButton(page).click();
  await expect(bagButton(page)).toHaveAttribute("aria-pressed", "true");
});

test("is not there until the bag has been taken", async ({ page }) => {
  await withPurchase(page, false);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Receipt", exact: true })).toBeVisible();
  await expect(bagButton(page)).toHaveCount(0);
});

for (const width of [360, 390, 768, 1024, 1280])
  test(`fits in the nav at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await withPurchase(page, true);
    await page.goto("/");
    await expect(bagButton(page)).toBeVisible();
    // Nothing in the strip overlaps its neighbour or leaves the screen.
    const boxes = await page.locator("nav[aria-label=Primary] > div:first-child > *").evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => [Math.round(r.left), Math.round(r.right)]),
    );
    for (let i = 1; i < boxes.length; i++) expect(boxes[i][0], JSON.stringify(boxes)).toBeGreaterThanOrEqual(boxes[i - 1][1] + 8);
    // The logo keeps its full width.
    expect(boxes[0][1] - boxes[0][0]).toBeGreaterThan(145);
    expect(boxes.at(-1)![1], JSON.stringify(boxes)).toBeLessThanOrEqual(width);
  });
