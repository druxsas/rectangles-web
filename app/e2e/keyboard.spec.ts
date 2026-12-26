import { expect, test, type Page } from "@playwright/test";

/** The store without a mouse: the walls can be reached, and panels take the focus and give it back. */

async function stopAt(page: Page, index: number) {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("Content Security Policy")) problems.push(m.text());
  });
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto("/?debug=1");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await page.evaluate((i) => window.scrollTo(0, i * innerHeight), index);
  await page.waitForTimeout(1_800);
  return problems;
}

for (const [wall, index, list, panel] of [
  ["skate", 3, "Boards and parts on the wall", ".deck-custom"],
  ["music", 4, "Records and gear on the wall", ".part-view"],
  ["apparel", 5, "Garments on the wall", ".garment-view"],
] as const)
  test(`the ${wall} wall opens and closes from the keyboard`, async ({ page }) => {
    const problems = await stopAt(page, index);
    const piece = page.getByRole("list", { name: list }).getByRole("button").nth(1);
    await piece.focus();
    await expect(piece).toBeInViewport();
    await page.keyboard.press("Enter");
    const view = page.locator(panel);
    await expect(view).toHaveCSS("opacity", "1");
    await expect(view).toBeFocused();
    // Tab stays with what is on display.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      expect(await view.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(piece).toBeFocused();
    // The security policy lets the whole store through.
    expect(problems).toEqual([]);
  });

test("the street says how to come in", async ({ page }) => {
  await stopAt(page, 0);
  await page.getByRole("button", { name: "Scroll to enter" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY > innerHeight * 0.9)).toBe(true);
});
