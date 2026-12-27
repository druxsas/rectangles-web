import { expect, test } from "@playwright/test";

// Renders the 3D store, so it needs a graphics card: not among the ones CI runs.
test("the shop stays in sight around the iMac on the way into the store and back", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?debug=1#shop");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  // The canvas is emptied whenever its size is set. Inside a frame it is drawn
  // again before anyone sees it; outside, it stays empty until the next one.
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("[data-walkthrough] canvas")!;
    const w = window as unknown as { emptied: number; sized: number };
    w.emptied = w.sized = 0;
    let inFrame = false;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (run) =>
      raf((t) => {
        inFrame = true;
        try {
          run(t);
        } finally {
          inFrame = false;
        }
      });
    const own = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "width")!;
    Object.defineProperty(canvas, "width", {
      get: () => own.get!.call(canvas),
      set: (v: number) => {
        w.sized++;
        if (!inFrame) w.emptied++;
        own.set!.call(canvas, v);
      },
    });
  });
  const counts = () => page.evaluate(() => ({ sized: (window as unknown as { sized: number }).sized, emptied: (window as unknown as { emptied: number }).emptied }));
  await page.mouse.click(640, 300);
  const back = page.getByRole("button", { name: /back to the space/i }).first();
  await expect(back).toBeVisible();
  await page.waitForTimeout(2500);
  expect((await counts()).sized).toBeGreaterThan(0);
  expect((await counts()).emptied).toBe(0);
  await back.click();
  await page.waitForTimeout(2500);
  expect((await counts()).emptied).toBe(0);
});
