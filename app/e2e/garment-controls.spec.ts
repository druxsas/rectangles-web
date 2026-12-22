import { expect, test, type Page } from "@playwright/test";

/** A garment on display: large and clear of the controls on phones, and turned by the pad like a deck. */

type Debug = {
  __garment: { getState: () => { open: (id: string) => void } };
  __deckSpin: { q: { x: number; y: number; z: number } };
  __r3f: { camera: { position: { clone: () => { set: (x: number, y: number, z: number) => { project: (c: unknown) => { x: number; y: number } } } } }; size: { width: number; height: number } };
};

async function openGarment(page: Page, width: number, height: number, id: string) {
  await page.setViewportSize({ width, height });
  await page.goto("/?debug=1");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await page.evaluate((g) => (window as unknown as Debug).__garment.getState().open(g), id);
  await expect(page.locator(".garment-view")).toHaveCSS("opacity", "1");
  await page.waitForTimeout(1_400);
}

/** The widest piece, an XL hoodie, where it floats (scenes/store/deckPose.ts): cloth 0.75 m across, 0.87 m with the hook. */
const onScreen = (page: Page) =>
  page.evaluate(() => {
    const { camera, size } = (window as unknown as Debug).__r3f;
    const at = (y: number, z: number) => {
      const p = camera.position.clone().set(4.45, y, z).project(camera);
      return { x: (p.x / 2 + 0.5) * size.width, y: (0.5 - p.y / 2) * size.height };
    };
    return { left: at(1.56, 1.6 - 0.375).x, right: at(1.56, 1.6 + 0.375).x, top: at(1.56 + 0.5, 1.6).y, bottom: at(1.56 - 0.37, 1.6).y };
  });

for (const [width, height] of [[396, 684], [375, 553], [360, 640], [430, 830], [1440, 810], [1280, 640]])
  test(`a garment fills the room it has at ${width} × ${height}`, async ({ page }) => {
    await openGarment(page, width, height, "hoodie-4");
    const head = (await page.locator(".garment-view .deck-head").boundingBox())!;
    const foot = (await page.locator(".garment-view .deck-foot").boundingBox())!;
    const g = await onScreen(page);
    expect(g.left).toBeGreaterThanOrEqual(0);
    expect(g.right).toBeLessThanOrEqual(width);
    expect(g.top).toBeGreaterThan(head.y + head.height);
    expect(g.bottom).toBeLessThan(foot.y);
    // As large as the room allows: across on phones, top to bottom on wide screens.
    if (width < height) expect(g.right - g.left).toBeGreaterThan(width * 0.65);
    else expect(g.bottom - g.top).toBeGreaterThan((foot.y - head.y - head.height) * 0.8);
  });

test("a garment turns left and right only, and faces forward again", async ({ page }) => {
  await openGarment(page, 396, 684, "tee-1");
  const turn = () => page.evaluate(() => { const { x, y, z } = (window as unknown as Debug).__deckSpin.q; return { tilt: Math.hypot(x, z), yaw: Math.abs(2 * Math.asin(y)) }; });
  const pad = page.getByRole("group", { name: "Turn the garment" });
  await expect(pad.getByRole("button")).toHaveCount(3);
  for (let i = 0; i < 4; i++) await pad.getByRole("button", { name: "Turn right" }).click();
  expect((await turn()).yaw).toBeGreaterThan(0.9);
  // Dragged up and across: only the across counts.
  const before = (await turn()).yaw;
  await page.mouse.move(150, 300);
  await page.mouse.down();
  await page.mouse.move(210, 180, { steps: 6 });
  await page.mouse.up();
  const after = await turn();
  expect(after.tilt).toBeLessThan(1e-6);
  expect(Math.abs(after.yaw - before)).toBeGreaterThan(0.1);
  await pad.getByRole("button", { name: "Face the garment forward" }).click();
  await expect.poll(async () => (await turn()).yaw).toBeLessThan(0.05);
});
