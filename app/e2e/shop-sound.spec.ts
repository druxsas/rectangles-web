import { expect, test, type Page } from "@playwright/test";
import { heardFrom } from "@/components/shop-sound";

/** What is heard while walking the shop, told by the sound engine's own state (nobody is listening here). */

type Sound = { state: string; muted: boolean; song: string | null; far: boolean; room: number; air: number; fx: number };
const sound = (page: Page) => page.evaluate(() => (window as unknown as { __sound: () => Sound }).__sound());
const walkTo = (page: Page, stop: number) => page.evaluate((n) => window.scrollTo(0, window.innerHeight * n), stop);

test("the cabinets are heard only at the games, and the button silences them for good", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto("/?debug=1");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });

  // (That nothing plays before a first press cannot be told from here: the test's own questions to the page count as one.)
  await walkTo(page, 2);
  await page.keyboard.press("Shift");
  await expect.poll(async () => (await sound(page)).room).toBeGreaterThan(0);
  expect(await sound(page)).toMatchObject({ far: true, state: "running" });
  for (const elsewhere of [3, 1, 4, 6]) {
    await walkTo(page, elsewhere);
    await expect.poll(async () => await sound(page)).toMatchObject({ room: 0, song: null });
  }

  // On the street only the door is heard, while it moves.
  await walkTo(page, 0);
  await expect.poll(async () => (await sound(page)).song).toBeNull();
  await expect.poll(async () => (await sound(page)).air).toBe(0);

  await walkTo(page, 2);
  await expect.poll(async () => (await sound(page)).room).toBeGreaterThan(0);
  await page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Turn the sound off" }).first().click();
  await expect.poll(async () => await sound(page)).toMatchObject({ muted: true, room: 0, song: null });
  await page.reload();
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await page.keyboard.press("Shift");
  await page.waitForTimeout(600);
  expect((await sound(page)).room).toBe(0);
  await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Turn the sound on" }).first()).toBeVisible();
});

test("the sound button stops the playlist too, and picks it up again", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  // Spotify's player, played by the test: it says what it is asked to do, a moment later like the real one.
  await page.route("https://open.spotify.com/embed/iframe-api/v1", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.__asked = [];
        window.onSpotifyIframeApiReady({ createController(el, options, done) {
          let tell = () => {};
          const set = (what, isPaused) => { window.__asked.push(what); setTimeout(() => tell({ data: { isPaused, isBuffering: false } }), 150); };
          done({ togglePlay: () => set("play", false), pause: () => set("pause", true), resume: () => set("resume", false), destroy() {}, addListener: (_, fn) => (tell = fn) });
        } });`,
    }),
  );
  const asked = () => page.evaluate(() => (window as unknown as { __asked: string[] }).__asked);
  await page.goto("/?debug=1");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await walkTo(page, 4);
  await page.getByRole("button", { name: "Play the shop playlist" }).first().click({ force: true });
  await page.waitForFunction(() => (window as unknown as { __asked?: string[] }).__asked);
  await page.keyboard.press("Escape");
  const music = page.getByRole("button", { name: /^(Play|Pause) the music$/ });
  await music.click();
  await expect(music).toHaveAccessibleName("Pause the music");

  // Under the playlist: no tune from the cabinets, their effects lower.
  await walkTo(page, 2);
  await expect.poll(async () => (await sound(page)).room).toBeGreaterThan(0);
  await page.waitForTimeout(1_500);
  const under = await sound(page);
  expect(under.song).toBeNull();
  expect(under.room).toBeLessThan(heardFrom(2).level * 0.6);
  await walkTo(page, 4);
  await page.waitForTimeout(1_000);

  const nav = page.getByRole("navigation", { name: "Primary" });
  const off = nav.getByRole("button", { name: "Turn the sound off" }).first();
  const on = nav.getByRole("button", { name: "Turn the sound on" }).first();
  await off.click();
  await expect(on).toBeVisible();
  await page.waitForTimeout(400);
  await expect(music).toHaveAccessibleName("Play the music");
  expect(await asked()).toEqual(["play", "pause"]);
  await on.click();
  await expect(music).toHaveAccessibleName("Pause the music");
  expect(await asked()).toEqual(["play", "pause", "resume"]);

  // Started by hand while silenced: the button says there is sound, and stops it.
  await page.evaluate(() => ((window as unknown as { __asked: string[] }).__asked.length = 0));
  await off.click();
  await music.click();
  await expect(off).toBeVisible();
  await off.click();
  await expect(on).toBeVisible();
  expect(await asked()).toEqual(["pause", "play", "pause"]);

  // Playing a cabinet with the playlist on: the same.
  await on.click();
  await expect(music).toHaveAccessibleName("Pause the music");
  await walkTo(page, 2);
  await page.getByRole("button", { name: "Play at cabinet 01" }).click({ force: true });
  await expect.poll(async () => (await sound(page)).fx).toBeLessThan(0.5);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1_000);
  expect(await sound(page)).toMatchObject({ song: null, state: "running", muted: false });
});
