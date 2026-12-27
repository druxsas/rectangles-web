import { expect, test, type Page } from "@playwright/test";

/** The parts panel beside the skate wall and the music panel over the record crate: each piece can be looked at and bought, and the nav's cart keeps count. */

type Debug = {
  __part: { getState: () => { item: string | null; open: (id: string, unit?: number) => void } };
  __deckSpin: { q: { x: number; y: number; z: number } };
  __panelParts: Map<string, unknown>;
};
const open = (page: Page, id: string) => page.evaluate((i) => (window as unknown as Debug).__part.getState().open(i), id);
const item = (page: Page) => page.evaluate(() => (window as unknown as Debug).__part.getState().item);
const view = (page: Page) => page.locator(".part-view");

async function enter(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/?debug=1");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
}

test("every part is looked at, turned and bought, and the cart counts them", async ({ page }) => {
  await enter(page, 1280, 720);
  await expect(page.getByRole("button", { name: "Cart, empty" })).toBeVisible();
  // Three decks to take, one grip, four pairs of trucks, five sets of wheels; on the music panel, two records, a cassette, a slipmat and a stylus.
  expect(await page.evaluate(() => (window as unknown as Debug).__panelParts.size)).toBe(18);
  for (const [id, title] of [["black-frame-deck", "Rectangle's Deck"], ["classic-grip", "Classic Grip Tape"], ["raw-trucks", "Rectangle's Trucks"], ["ivory-wheels", "Rectangle's Wheels"]]) {
    await open(page, id);
    await expect(view(page)).toHaveCSS("opacity", "1");
    await expect(view(page).getByRole("heading", { name: title })).toBeVisible();
    await view(page).getByRole("button", { name: /Add to cart/ }).click();
    await expect(view(page).getByRole("status")).toContainText(`1 × ${title}`);
    await page.keyboard.press("Escape");
    expect(await item(page)).toBeNull();
  }
  await open(page, "raw-trucks");
  await expect(view(page)).toHaveCSS("opacity", "1");
  // Free to turn any way, like a board.
  for (let i = 0; i < 3; i++) await view(page).getByRole("button", { name: "Turn up" }).click();
  expect(await page.evaluate(() => Math.abs((window as unknown as Debug).__deckSpin.q.x))).toBeGreaterThan(0.2);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Cart, 4 items" }).click();
  const store = page.getByRole("heading", { name: "Your cart." }).filter({ visible: true });
  await expect(store).toBeVisible({ timeout: 15_000 });
  for (const title of ["Rectangle's Trucks", "Classic Black Grip Tape"]) await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
});

test("every piece of the music panel is looked at, turned and bought", async ({ page }) => {
  await enter(page, 1280, 720);
  await page.locator("nav ol").first().getByRole("button", { name: /music/i }).click();
  await page.waitForTimeout(3_500);
  // With the mouse, on the record itself.
  const at = await page.evaluate(() => {
    const w = window as unknown as { __panelParts: Map<string, { position: { clone: () => { project: (c: unknown) => { x: number; y: number } } } }>; __r3f: { camera: unknown } };
    const p = w.__panelParts.get("sessions-02:0")!.position.clone().project(w.__r3f.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  });
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => item(page)).toBe("sessions-02");
  await page.keyboard.press("Escape");
  for (const [id, title] of [["sessions-01", "Sessions — Vol. 01"], ["sessions-02", "Sessions — Vol. 02"], ["framed-slipmat", "Framed Mark Slipmat"], ["needle-stylus", "Replacement Stylus"], ["night-shift-ost", "Night Shift OST"]]) {
    await open(page, id);
    await expect(view(page)).toHaveCSS("opacity", "1");
    await expect(view(page).getByRole("heading", { name: title })).toBeVisible();
    // The records and the stylus turn left and right only, however they are dragged; the slipmat any way.
    const free = id === "framed-slipmat";
    await expect(view(page).getByRole("button", { name: "Turn up" })).toHaveCount(free ? 1 : 0);
    await expect(view(page).getByRole("button", { name: "Turn right" })).toBeVisible();
    await page.mouse.move(500, 420);
    await page.mouse.down();
    await page.mouse.move(560, 300, { steps: 6 });
    await page.mouse.up();
    const tilt = await page.evaluate(() => { const { x, z } = (window as unknown as Debug).__deckSpin.q; return Math.hypot(x, z); });
    if (free) expect(tilt).toBeGreaterThan(0.1);
    else expect(tilt).toBeLessThan(1e-6);
    await view(page).getByRole("button", { name: /Add to cart/ }).click();
    await expect(view(page).getByRole("status")).toContainText(`1 × ${title}`);
    await page.keyboard.press("Escape");
    expect(await item(page)).toBeNull();
  }
  await expect(page.getByRole("button", { name: "Cart, 5 items" })).toBeVisible();
});

test("a record opens in its sleeve and comes out when asked", async ({ page }) => {
  await enter(page, 1280, 720);
  const out = () => page.evaluate(() => (window as unknown as { __part: { getState: () => { out: boolean } } }).__part.getState().out);
  await open(page, "sessions-01");
  await expect(view(page)).toHaveCSS("opacity", "1");
  await expect(view(page).getByRole("radio", { name: "Sleeve" })).toHaveAttribute("aria-checked", "true");
  await view(page).getByRole("radio", { name: "Record" }).click();
  expect(await out()).toBe(true);
  // The next one starts in its sleeve again; what has none offers no such view.
  await page.keyboard.press("Escape");
  await open(page, "sessions-02");
  expect(await out()).toBe(false);
  await open(page, "framed-slipmat");
  await expect(view(page).getByRole("radio", { name: "Record" })).toHaveCount(0);
  // The cassette's case opens instead.
  await page.keyboard.press("Escape");
  await open(page, "night-shift-ost");
  await expect(view(page).getByRole("radio", { name: "Case", exact: true })).toHaveAttribute("aria-checked", "true");
  await view(page).getByRole("radio", { name: "Cassette" }).click();
  expect(await out()).toBe(true);
  // And the stylus' box.
  await page.keyboard.press("Escape");
  await open(page, "needle-stylus");
  await expect(view(page).getByRole("radio", { name: "Box", exact: true })).toHaveAttribute("aria-checked", "true");
  await view(page).getByRole("radio", { name: "Stylus" }).click();
  expect(await out()).toBe(true);
});

test("trucks and wheels come in the setups' colours, in the shop and in the online store", async ({ page }) => {
  await enter(page, 1280, 720);
  await page.evaluate(() => (window as unknown as Debug).__part.getState().open("raw-trucks", 2));
  await expect(view(page)).toHaveCSS("opacity", "1");
  const colours = view(page).getByRole("radiogroup", { name: "Colour" });
  await expect(colours.getByRole("radio")).toHaveCount(5);
  // The pair picked up is the red one.
  await expect(colours.getByRole("radio", { name: "Red" })).toHaveAttribute("aria-checked", "true");
  await colours.getByRole("radio", { name: "Gold" }).click();
  await view(page).getByRole("button", { name: /Add to cart/ }).click();
  await expect(view(page).getByRole("status")).toContainText("Gold");
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const store = (window as unknown as { __checkout: { getState: () => { select: (id: string) => void; open: () => void } } }).__checkout.getState();
    store.select("raw-trucks");
    store.open();
  });
  const chip = page.getByRole("button", { name: "Gold" }).filter({ visible: true });
  await expect(chip).toBeVisible({ timeout: 15_000 });
  await chip.click();
  await expect(page.getByRole("button", { name: /In cart \(1\)/ })).toBeVisible();
  // The photo in view, of the carousel's.
  const photo5 = page.getByRole("img", { name: "Rectangle's Trucks, photo 5", exact: true });
  await expect(photo5).toHaveAttribute("src", /raw-trucks-main-5/);
  await expect(photo5).toBeInViewport({ ratio: 0.9 });
});

test("a deck comes in every graphic, in the shop and in the online store", async ({ page }) => {
  await enter(page, 1280, 720);
  await page.evaluate(() => (window as unknown as Debug).__part.getState().open("black-frame-deck", 1));
  await expect(view(page)).toHaveCSS("opacity", "1");
  // The deck at the front of the second rest.
  await expect(view(page)).toContainText("Sticker Composition");
  await expect(view(page)).toContainText("2/13");
  await view(page).getByRole("button", { name: "Next graphic" }).click();
  await view(page).getByRole("button", { name: "Next graphic" }).click();
  await expect(view(page)).toContainText("Editorial Type");
  await view(page).getByRole("button", { name: /Add to cart/ }).click();
  await expect(view(page).getByRole("status")).toContainText("Editorial Type");
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const store = (window as unknown as { __checkout: { getState: () => { select: (id: string) => void; open: () => void } } }).__checkout.getState();
    store.select("black-frame-deck");
    store.open();
  });
  const chip = page.getByRole("button", { name: "Editorial Type" }).filter({ visible: true });
  await expect(chip).toBeVisible({ timeout: 15_000 });
  await chip.click();
  await expect(page.getByRole("button", { name: /In cart \(1\)/ })).toBeVisible();
  // The photo in view, of the carousel's.
  const photo4 = page.getByRole("img", { name: "Rectangle's Deck, photo 4", exact: true });
  await expect(photo4).toHaveAttribute("src", /black-frame-deck-main-4/);
  await expect(photo4).toBeInViewport({ ratio: 0.9 });
});

for (const [held, width, height] of [["upright", 390, 750], ["on its side", 844, 390]] as const)
  test(`on a phone ${held} the camera goes over to the parts and back`, async ({ page }) => {
  await enter(page, width, height);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator("#mobile-menu").getByRole("button", { name: /Skate/ }).click();
  const over = page.getByRole("button", { name: /See the parts/ });
  await expect(over).toBeVisible();
  await page.waitForTimeout(3_500);
  const z = () => page.evaluate(() => (window as unknown as { __r3f: { camera: { position: { z: number } } } }).__r3f.camera.position.z);
  expect(await z()).toBeLessThan(-1.5);
  await over.click();
  await expect.poll(z).toBeGreaterThan(0.3);
  await page.getByRole("button", { name: "Back to the boards" }).click();
  await expect.poll(z).toBeLessThan(-1.5);
});

test("on a phone the camera goes over to the records and back", async ({ page }) => {
  await enter(page, 390, 750);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator("#mobile-menu").getByRole("button", { name: /Music/ }).click();
  await page.waitForTimeout(3_500);
  const z = () => page.evaluate(() => (window as unknown as { __r3f: { camera: { position: { z: number } } } }).__r3f.camera.position.z);
  expect(await z()).toBeGreaterThan(-1.3);
  await page.getByRole("button", { name: /See the records/ }).click();
  await expect.poll(z).toBeLessThan(-2.1);
  await page.getByRole("button", { name: "Back to the turntable" }).click();
  await expect.poll(z).toBeGreaterThan(-1.3);
});

for (const [width, height] of [[375, 640], [430, 830], [1440, 810]])
  test(`the parts' controls stay on screen at ${width} × ${height}`, async ({ page }) => {
    await enter(page, width, height);
    await open(page, "ivory-wheels");
    await expect(view(page)).toHaveCSS("opacity", "1");
    for (const part of [".deck-title", ".deck-pill", ".deck-side", ".deck-close"]) {
      const box = (await view(page).locator(part).boundingBox())!;
      expect(box.x, part).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, part).toBeLessThanOrEqual(width);
      expect(box.y, part).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, part).toBeLessThanOrEqual(height);
    }
  });
