import { expect, test, type Page } from "@playwright/test";

/** Phones: the controls of a deck on display stay clear of the deck, and each part is shown as it is changed. */

type Debug = {
  __deck: { getState: () => { open: (art: string) => void; exploded: boolean; gripOff: boolean; wheels: { id: string } } };
  __deckSpin: { q: { x: number; y: number; z: number; w: number }; goal: unknown };
  __r3f: { camera: { position: { clone: () => { set: (x: number, y: number, z: number) => { project: (c: unknown) => { y: number } } } } }; size: { height: number } };
};

async function openDeck(page: Page, width: number, height: number, art = "12-halftone-concrete") {
  await page.setViewportSize({ width, height });
  await page.goto("/?debug=1");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await page.evaluate((a) => (window as unknown as Debug).__deck.getState().open(a), art);
  await expect(page.locator(".deck-custom")).toHaveCSS("opacity", "1");
  await page.waitForTimeout(1_400);
}

/** Top and bottom of the floating deck on screen, px (its place: scenes/store/deckPose.ts; 0.82 m tall). */
const deckOnScreen = (page: Page) =>
  page.evaluate(() => {
    const { camera, size } = (window as unknown as Debug).__r3f;
    const at = (y: number) => (0.5 - camera.position.clone().set(-4.55, y, -2).project(camera).y / 2) * size.height;
    return { top: at(1.6 + 0.41), bottom: at(1.6 - 0.41) };
  });

const tab = (page: Page, name: string) => page.locator(".deck-tabs").getByRole("button", { name });

for (const [width, height] of [[396, 684], [375, 553], [360, 640], [430, 830], [768, 950], [1440, 810], [1280, 640], [1920, 1080]])
  test(`the deck is clear of the title and controls at ${width} × ${height}`, async ({ page }) => {
    await openDeck(page, width, height);
    const head = (await page.locator(".deck-custom .deck-head").boundingBox())!;
    for (const name of ["Graphic", "Top", "Grip"]) {
      await tab(page, name).click();
      await page.waitForTimeout(900);
      const foot = (await page.locator(".deck-custom .deck-foot").boundingBox())!;
      const deck = await deckOnScreen(page);
      expect(deck.top, name).toBeGreaterThan(head.y + head.height);
      expect(deck.bottom, name).toBeLessThan(foot.y);
      // Big enough to see the change.
      expect(deck.bottom - deck.top, name).toBeGreaterThan(height * 0.4);
      expect(foot.y + foot.height).toBeLessThanOrEqual(height);
    }
  });

test("a tab turns the deck to its part, and Top and Grip lift only the grip tape", async ({ page }) => {
  await openDeck(page, 396, 684);
  const spin = () => page.evaluate(() => { const s = (window as unknown as Debug).__deckSpin; return { cos: 1 - 2 * (s.q.x ** 2 + s.q.y ** 2), goal: s.goal }; });
  const apart = () => page.evaluate(() => { const s = (window as unknown as Debug).__deck.getState(); return { all: s.exploded, grip: s.gripOff }; });
  await tab(page, "Grip").click();
  await expect.poll(async () => (await spin()).goal).toBeNull();
  expect((await spin()).cos).toBeLessThan(-0.6); // grip to the camera
  expect(await apart()).toEqual({ all: false, grip: true });
  await expect(page.locator(".deck-custom .deck-mark")).toHaveText(["Plain", "Tail cut", "Nose cut", "Tail logo", "Nose logo"]);
  await tab(page, "Graphic").click();
  await expect.poll(async () => (await spin()).goal).toBeNull();
  expect((await spin()).cos).toBeGreaterThan(0.9); // graphic to the camera
  await tab(page, "Top").click();
  expect(await apart()).toEqual({ all: false, grip: true });
  await tab(page, "Wheels").click();
  expect(await apart()).toEqual({ all: false, grip: false });
  await page.locator(".deck-custom").getByRole("radio", { name: "Cobalt" }).click();
  expect(await page.evaluate(() => (window as unknown as Debug).__deck.getState().wheels.id)).toBe("cobalt");
});

test("saving, under the title, does not move the deck", async ({ page }) => {
  await openDeck(page, 396, 684);
  const before = await deckOnScreen(page);
  await page.locator(".deck-custom .deck-head").getByRole("button", { name: "Save" }).click();
  await page.getByLabel("Name your setup").first().fill("Mine");
  await page.getByRole("button", { name: "Save setup" }).click();
  await expect(page.locator(".deck-custom .deck-head").getByRole("button", { name: "Saved" })).toBeVisible();
  await page.waitForTimeout(400);
  const after = await deckOnScreen(page);
  expect(Math.abs(after.bottom - before.bottom)).toBeLessThan(2);
});

test("desktop: the same tabs, with the pad beside the deck", async ({ page }) => {
  await openDeck(page, 1440, 810);
  await expect(page.locator(".deck-tabs .deck-tab")).toHaveCount(5);
  await expect(page.locator(".deck-custom .deck-swatch:visible")).toHaveCount(0);
  await tab(page, "Wheels").click();
  await expect(page.locator(".deck-custom .deck-swatch:visible")).toHaveCount(5);
  const pad = (await page.locator(".deck-custom .deck-pad").boundingBox())!;
  expect(pad.x).toBeGreaterThan(720 + 120);
  expect(pad.x + pad.width).toBeLessThan(720 + 360);
});

for (const [name, width, height] of [["phone", 396, 684], ["desktop", 1440, 810]] as const)
  test(`the deck can be dragged all the way round, up and down too (${name})`, async ({ page }) => {
    await openDeck(page, width, height);
    /** Where the deck's nose and its graphic point, in the view: up and toward the eye. */
    const pose = () =>
      page.evaluate(() => {
        const { x, y, z } = (window as unknown as Debug).__deckSpin.q;
        return { noseUp: 1 - 2 * (x * x + z * z), faceToEye: 1 - 2 * (x * x + y * y) };
      });
    /** Drags slowly and rests before letting go, so it stays where it is left. 286 px are half a turn. */
    const drag = async (dx: number, dy: number) => {
      const [x, y] = [width * 0.2 - dx / 2, height * 0.45 - dy / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 12 });
      await page.waitForTimeout(150);
      await page.mouse.up();
    };
    await drag(0, 1);
    expect((await pose()).noseUp).toBeGreaterThan(0.95);
    await drag(0, 286);
    expect((await pose()).noseUp).toBeLessThan(-0.95); // upside down
    await drag(0, 286);
    expect((await pose()).noseUp).toBeGreaterThan(0.95); // and round again
  });

for (const [name, width, height] of [["phone", 396, 684], ["desktop", 1440, 810]] as const)
  test(`the turn pad turns the deck and stands it up again (${name})`, async ({ page }) => {
    await openDeck(page, width, height);
    const noseUp = () => page.evaluate(() => { const { x, z } = (window as unknown as Debug).__deckSpin.q; return 1 - 2 * (x * x + z * z); });
    const pad = page.getByRole("group", { name: "Turn the deck" });
    await pad.getByRole("button", { name: "Turn down" }).click();
    expect(await noseUp()).toBeCloseTo(Math.cos(Math.PI / 12), 1); // one step
    // Held, it keeps going; let go, it stops.
    const box = (await pad.getByRole("button", { name: "Turn up" }).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect.poll(noseUp, { intervals: [30] }).toBeLessThan(-0.5);
    await page.mouse.up();
    const left = await noseUp();
    await page.waitForTimeout(400);
    expect(await noseUp()).toBeCloseTo(left, 3);
    await pad.getByRole("button", { name: "Straighten the deck" }).click();
    await expect.poll(noseUp).toBeGreaterThan(0.999);
    // Clear of the close button, the title and the controls.
    const p = (await pad.boundingBox())!;
    const closeBox = (await page.locator(".deck-custom .deck-close").boundingBox())!;
    const foot = (await page.locator(".deck-custom .deck-foot").boundingBox())!;
    expect(p.y).toBeGreaterThan(closeBox.y + closeBox.height - 1);
    expect(p.y + p.height).toBeLessThan(foot.y);
    expect(p.x + p.width).toBeLessThanOrEqual(width);
  });

test("only the grip tape leaves the deck: trucks and bolts stay, and do not show through the wood", async ({ page }) => {
  await openDeck(page, 396, 684);
  await tab(page, "Top").click();
  await page.waitForTimeout(1_500);
  const seen = await page.evaluate(() => {
    type Part = { userData: { part?: string }; position: { length: () => number }; geometry: { index: { array: number[] } | null; attributes: { position: { count: number; getX: (i: number) => number; getY: (i: number) => number; getZ: (i: number) => number } } } };
    const moved = new Set<string>();
    const z = { wood: -9, plate: 9 };
    (window as unknown as { __r3f: { scene: { traverse: (f: (o: Part) => void) => void } } }).__r3f.scene.traverse((o) => {
      const part = o.userData.part;
      if (!part) return;
      if (o.position.length() > 1e-4) moved.add(part);
      if (part !== "Deck_Top" && part !== "TruckBase") return;
      const at = o.geometry.attributes.position;
      for (const i of o.geometry.index?.array ?? Array(at.count).keys()) {
        if (part === "TruckBase") z.plate = Math.min(z.plate, at.getZ(i));
        else if (Math.abs(at.getX(i)) < 0.03 && Math.abs(Math.abs(at.getY(i)) - 0.2) < 0.06) z.wood = Math.max(z.wood, at.getZ(i));
      }
    });
    return { moved: [...moved], covered: z.wood < z.plate };
  });
  expect(seen).toEqual({ moved: ["Grip"], covered: true });
});

test("the Trucks and Wheels tabs come closer, and the others step back", async ({ page }) => {
  await openDeck(page, 396, 684);
  const size = async () => { const d = await deckOnScreen(page); return d.bottom - d.top; };
  const whole = await size();
  for (const name of ["Trucks", "Wheels"]) {
    await tab(page, name).click();
    await expect.poll(size, name).toBeGreaterThan(whole * 2);
  }
  await tab(page, "Graphic").click();
  await expect.poll(async () => Math.abs((await size()) - whole)).toBeLessThan(4);
});

for (const [name, width, height] of [["phone", 396, 684], ["desktop", 1440, 810]] as const)
  test(`the exploded view and zoom sit over the pad (${name})`, async ({ page }) => {
    await openDeck(page, width, height);
    const side = page.locator(".deck-custom .deck-side");
    const size = async () => { const d = await deckOnScreen(page); return d.bottom - d.top; };
    const whole = await size();
    await side.getByRole("button", { name: "Zoom in" }).click();
    await side.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(size).toBeGreaterThan(whole * 1.5);
    await side.getByRole("button", { name: "Reset zoom" }).click();
    await expect.poll(async () => Math.abs((await size()) - whole)).toBeLessThan(4);
    await side.getByRole("radio", { name: "Exploded" }).click();
    expect(await page.evaluate(() => (window as unknown as Debug).__deck.getState().exploded)).toBe(true);
    await side.getByRole("radio", { name: "Built" }).click();
    expect(await page.evaluate(() => (window as unknown as Debug).__deck.getState().exploded)).toBe(false);
    const box = (await side.boundingBox())!;
    const foot = (await page.locator(".deck-custom .deck-foot").boundingBox())!;
    expect(box.y + box.height).toBeLessThan(foot.y);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    // The close button is never under the shading of a close-up.
    await side.getByRole("button", { name: "Zoom in" }).click();
    await page.locator(".deck-custom .deck-close").click();
    await expect(page.locator(".deck-custom")).toHaveCSS("opacity", "0");
  });

test("leaving with changes asks above everything else", async ({ page }) => {
  await openDeck(page, 396, 684);
  await page.getByRole("button", { name: "Next graphic" }).click();
  await page.locator(".deck-custom .deck-close").click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toBeVisible();
  // Nothing of the pad is over it: every button of the question takes a click at its middle.
  for (const name of ["Save", "Discard", "Keep editing"]) await ask.getByRole("button", { name }).click({ trial: true, timeout: 2_000 });
  const pad = (await page.locator(".deck-custom .deck-pad").boundingBox())!;
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".deck-ask"), [pad.x + pad.width / 2, pad.y + pad.height / 2])).toBe(true);
  await ask.getByRole("button", { name: "Keep editing" }).click();
  await expect(ask).toHaveCount(0);
});

test("the specs card is not covered by the pad on phones", async ({ page }) => {
  await openDeck(page, 396, 684);
  const side = page.locator(".deck-custom .deck-side");
  await page.locator(".deck-custom .deck-head").getByRole("button", { name: "Specs" }).click();
  await expect(page.locator(".deck-custom .deck-specs-wrap")).toBeVisible();
  await expect(side).toBeHidden();
  await page.locator(".deck-custom .deck-head").getByRole("button", { name: "Hide specs" }).click();
  await expect(side).toBeVisible();
});

test("a zoom the visitor sets stays from part to part, and built or exploded", async ({ page }) => {
  await openDeck(page, 396, 684);
  const side = page.locator(".deck-custom .deck-side");
  const size = async () => { const d = await deckOnScreen(page); return d.bottom - d.top; };
  const whole = await size();
  await side.getByRole("button", { name: "Zoom in" }).click();
  await page.waitForTimeout(1_200);
  const zoomed = await size();
  expect(zoomed).toBeGreaterThan(whole * 1.15);
  const same = async (what: string) => {
    await page.waitForTimeout(1_800);
    await expect(side.getByRole("button", { name: "Reset zoom" }), what).toHaveText("125%");
    // The aim moves a little from part to part, and with it the perspective.
    expect(Math.abs((await size()) / zoomed - 1), what).toBeLessThan(0.12);
  };
  for (const name of ["Top", "Trucks", "Wheels", "Grip"]) {
    await tab(page, name).click();
    await same(name);
  }
  await side.getByRole("radio", { name: "Exploded" }).click();
  await same("Exploded");
  await side.getByRole("radio", { name: "Built" }).click();
  // Back at 100 % each part has its own framing again.
  await tab(page, "Wheels").click();
  await side.getByRole("button", { name: "Reset zoom" }).click();
  await expect.poll(size).toBeGreaterThan(whole * 2);
});
