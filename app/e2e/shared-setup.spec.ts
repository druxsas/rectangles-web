import { expect, test } from "@playwright/test";

test("a shared link hangs its setup on the wall", async ({ page }) => {
  const code = Buffer.from(JSON.stringify(["01-classic-ivory", "08-blue-label", "gold", "red", "Night Rider", "", ""])).toString("base64url");
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto(`/?setup=${code}&debug=1`);
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  const saved = await page.evaluate(() => (window as unknown as { __deck: { getState: () => { saved: Record<string, unknown> } } }).__deck.getState().saved);
  expect(saved["01-classic-ivory"]).toMatchObject({ name: "Night Rider", graphic: "08-blue-label", trucks: "gold", wheels: "red" });
});
