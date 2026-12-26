import { expect, test } from "@playwright/test";

test("a shared link hangs its setup on the wall", async ({ page }) => {
  const code = Buffer.from(JSON.stringify(["01-classic-ivory", "08-blue-label", "gold", "red", "Night Rider", "", ""])).toString("base64url");
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto(`/?setup=${code}&debug=1`);
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  const saved = await page.evaluate(() => (window as unknown as { __deck: { getState: () => { saved: Record<string, unknown> } } }).__deck.getState().saved);
  expect(saved["01-classic-ivory"]).toMatchObject({ name: "Night Rider", graphic: "08-blue-label", trucks: "gold", wheels: "red" });

  // And the online store shows that board as the visitor's.
  await page.evaluate(() => (window as unknown as { __checkout: { getState: () => { open: () => void } } }).__checkout.getState().open());
  await expect(page.getByText("Your setup", { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Build your setup" }).click();
  await expect(page.getByRole("button", { name: "Night Rider" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: /Graphic view: "Night Rider" · Blue Label · Gold trucks · Red wheels/ })).toBeVisible();
});
