import { devices, expect, test, type Page } from "@playwright/test";

/** Playing at the cabinets: with fingers on a phone, with the keyboard on a desktop. */

async function atGames(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto("/");
  await page.waitForSelector(".scene-skeleton", { state: "detached", timeout: 60_000 });
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2));
}
/** The picture, reduced to a number that changes when it does. */
const picture = (page: Page) => page.locator(".play-screen canvas").evaluate((c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data.reduce((h, v) => (h * 31 + v) | 0, 7));

test.describe("on a phone", () => {
  const phone = devices["iPhone 14"];
  test.use({ viewport: phone.viewport, userAgent: phone.userAgent, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  test("a cabinet opens full screen, plays with fingers and closes", async ({ page, context }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await atGames(page);
    await page.getByRole("button", { name: "Play Rooftop Rumble" }).tap();
    const dialog = page.getByRole("dialog", { name: "Playing Rooftop Rumble" });
    await expect(dialog).toHaveCSS("opacity", "1");
    const start = page.locator(".play-start");
    await expect(start).toHaveText("Start");
    await page.waitForTimeout(600);
    await start.tap();
    await page.waitForTimeout(200);
    await start.tap();
    await expect(start).toHaveText("Pause");

    // Two fingers at once: the stick pushed right, and a button
    const box = async (s: string) => (await page.locator(s).boundingBox())!;
    const [stick, kick] = [await box(".play-stick"), await box("[data-act=kick]")];
    const cdp = await context.newCDPSession(page);
    const left = { x: stick.x + stick.width * 0.9, y: stick.y + stick.height / 2, id: 1 };
    const right = { x: kick.x + kick.width / 2, y: kick.y + kick.height / 2, id: 2 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [left] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [left, right] });
    await expect(page.locator("[data-act=kick]")).toHaveAttribute("data-on", "");
    await expect(page.locator(".play-knob")).toHaveAttribute("style", /translate/);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.locator("[data-act=kick]")).not.toHaveAttribute("data-on", "");

    // On hold the picture stands still
    await start.tap();
    await expect(start).toHaveText("Resume");
    await page.waitForTimeout(150);
    const held = await picture(page);
    await page.waitForTimeout(400);
    expect(await picture(page)).toBe(held);

    await page.getByRole("button", { name: /Leave the cabinet/ }).tap();
    await expect(page.locator(".play-root")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Play Night Drive" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const [game, top, gap] of [["Rooftop Rumble", 54, 18], ["Night Drive", 42, 16]] as const)
  test(`${game}: in the menu the stick moves one step at a time and does not slip on its way back`, async ({ page, context }) => {
    await atGames(page);
    await page.getByRole("button", { name: `Play ${game}` }).tap();
    await expect(page.locator(".play-root")).toHaveCSS("opacity", "1");
    await page.waitForTimeout(600);
    await page.locator(".play-start").tap();
    await page.waitForTimeout(250);
    const b = (await page.locator(".play-stick").boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const at = (x: number, y: number) => [{ x: b.x + (b.width * (1 + x)) / 2, y: b.y + (b.height * (1 + y)) / 2, id: 1 }];
    /** A thumb's way over the stick, told as [right, down] shares of its reach. */
    const swipe = async (...way: [number, number][]) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0, 0) });
      for (const [x, y] of way) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x, y) });
        await page.waitForTimeout(50);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(100);
    };
    /** Which row is lit: its blue band, looked for down the left of the picture. */
    const row = () =>
      page.locator(".play-screen canvas").evaluate((c: HTMLCanvasElement, [top, gap]) => {
        const x = c.getContext("2d")!;
        const blue = [0, 1, 2, 3].map((i) => {
          const [r, , b] = x.getImageData(22, top + i * gap + 6, 1, 1).data;
          return b - r;
        });
        return blue.indexOf(Math.max(...blue));
      }, [top, gap]);
    expect(await row()).toBe(0);
    await swipe([0, 0.4], [0.1, 0.8]);
    expect(await row()).toBe(1);
    // Right, rolling down and up on the way out and back: still the same row
    await swipe([0.5, 0.1], [0.8, 0.2], [0.6, 0.6], [0.2, 0.7], [0.5, -0.6]);
    expect(await row()).toBe(1);
    await swipe([-0.8, -0.2], [-0.5, -0.6]);
    expect(await row()).toBe(1);
    await swipe([0.1, -0.8]);
    expect(await row()).toBe(0);
  });

  for (const [name, size] of [["short", { width: 360, height: 600 }], ["small", { width: 320, height: 568 }], ["sideways", { width: 667, height: 375 }]] as const)
    test(`every control is on a ${name} screen, clear of the picture`, async ({ page }) => {
      await page.setViewportSize(size);
      await atGames(page);
      for (const [cabinet, controls] of [["Night Drive", [".play-well", "[data-act=brake]", "[data-act=nitro]"]], ["Rooftop Rumble", [".play-well", "[data-act=block]", "[data-act=special]", "[data-act=punch]", "[data-act=kick]", "[data-act=lowkick]"]]] as const) {
        await page.getByRole("button", { name: `Play ${cabinet}` }).tap();
        await expect(page.locator(".play-root")).toHaveCSS("opacity", "1");
        const screen = (await page.locator(".play-screen").boundingBox())!;
        const start = (await page.locator(".play-start").boundingBox())!;
        for (const s of [...controls, ".play-start", ".play-tool >> nth=0", ".play-tool >> nth=1"]) {
          const b = (await page.locator(s).boundingBox())!;
          expect(b.x, `${cabinet} ${s}`).toBeGreaterThanOrEqual(0);
          expect(b.y, `${cabinet} ${s}`).toBeGreaterThanOrEqual(0);
          expect(b.x + b.width, `${cabinet} ${s}`).toBeLessThanOrEqual(size.width);
          expect(b.y + b.height, `${cabinet} ${s}`).toBeLessThanOrEqual(size.height);
          const over = (o: typeof b) => Math.min(b.x + b.width, o.x + o.width) - Math.max(b.x, o.x) > 1 && Math.min(b.y + b.height, o.y + o.height) - Math.max(b.y, o.y) > 1;
          expect(over(screen), `${cabinet} ${s} over the picture`).toBe(false);
          if (s !== ".play-start") expect(over(start), `${cabinet} ${s} under Start`).toBe(false);
        }
        await page.locator(".play-tool").first().click();
        await expect(page.locator(".play-root")).toHaveCount(0);
      }
    });
});

test("on a desktop the window makes way for the game, and the sound choice is kept", async ({ page }) => {
  await atGames(page);
  await page.getByRole("button", { name: "Play at cabinet 01" }).click({ force: true });
  const panel = page.getByRole("dialog", { name: "Arcade setup" });
  await expect(panel).toHaveCSS("opacity", "1");
  await page.keyboard.press("Enter");
  await expect(panel).toHaveAttribute("data-slim", "true");
  expect((await panel.boundingBox())!.width).toBeLessThan(260);
  await page.keyboard.press("Enter");
  // Asking for the controls holds the game and brings them back
  await panel.getByRole("button", { name: "Controls" }).click();
  await expect(panel.getByText("How to play")).toBeVisible();
  await panel.getByRole("button", { name: "Turn the sound off" }).click();
  expect(await page.evaluate(() => localStorage.getItem("rectangles:arcade-muted"))).toBe("1");
  await page.keyboard.press("Escape");
  await expect(page.locator(".arcade-panel")).toHaveCSS("opacity", "0");
});
