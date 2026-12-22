import { devices, expect, test, type Page } from "@playwright/test";

/** After a game at a cabinet: initials, the place they get, and another go or the way out. The server is played by the test. */

const row = (handle: string, best: number) => ({ handle, guest: true, wins: 0, losses: 0, best });

async function atGames(page: Page) {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/arcade", (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    return route.fulfill({ json: { ok: true, place: { place: 9, of: 31, row: row(body.name, body.steps) }, boards: { rumble: [], drive: [4442, 4540, 4639, 4734, 4754, 4805, 4820].map((t, i) => row(`A${"BCDEFGH"[i]}A`, t)) } } });
  });
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.goto("/?debug=1");
  await page.waitForSelector(".scene-skeleton", { state: "detached", timeout: 60_000 });
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2));
  return sent;
}

type Machine = { game: { stage: () => string; menu: { picks: number[] }; over: { state: () => { screen: string; letters: string } } }; runner: { advance: (dt: number, live: unknown, players: number) => void } };
const debug = (page: Page) => page.evaluate(() => (window as unknown as { __machine: (c: number) => Machine }).__machine(1).game.over.state());

/** Races three laps at once, instead of in two minutes, and goes past the results. */
const race = (page: Page) =>
  page.evaluate(() => {
    const m = (window as unknown as { __machine: (c: number) => Machine }).__machine(1);
    const blank = () => ({ x: 0, y: 0, buttons: Array(6).fill(false), start: false, tapped: Array(7).fill(false), special: false });
    const live = [blank(), blank()];
    const steps = (n: number) => {
      for (let i = 0; i < n; i++) m.runner.advance(1 / 59.9, live, 1);
    };
    const press = () => {
      live[0].tapped[6] = true;
      steps(2);
    };
    if (m.game.stage() === "title") press();
    m.game.menu.picks = [0, 0, 0, 0, 1];
    press();
    live[0].buttons[3] = true;
    for (let i = 0; i < 40_000 && m.game.stage() === "play"; i++) {
      live[0].x = i % 2;
      steps(1);
    }
    live[0] = blank();
    steps(80);
    press();
    steps(30);
  });

test("on a desktop the initials are typed, and Exit steps away from the cabinet", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const sent = await atGames(page);
  await page.getByRole("button", { name: "Play at cabinet 02" }).click({ force: true });
  await expect(page.getByRole("dialog", { name: "Arcade setup" })).toHaveCSS("opacity", "1");
  await race(page);
  expect((await debug(page)).screen).toBe("name");
  await page.keyboard.type("dan", { delay: 60 });
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await debug(page)).screen).toBe("board");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ game: "drive", name: "DAN", key: expect.stringMatching(/^[a-f0-9]{32}$/) });
  await page.waitForTimeout(700);
  await page.keyboard.press("ArrowRight", { delay: 80 });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Arcade setup" })).toHaveCount(0);
});

test.describe("on a phone", () => {
  const phone = devices["iPhone 14"];
  test.use({ viewport: phone.viewport, userAgent: phone.userAgent, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  test("fingers pick the initials, and Play again goes back to the menu", async ({ page }) => {
    const sent = await atGames(page);
    await page.getByRole("button", { name: "Play Night Drive" }).tap();
    await expect(page.locator(".play-root")).toHaveCSS("opacity", "1");
    await page.waitForTimeout(600);
    await race(page);
    const screen = page.locator(".play-screen canvas");
    const b = (await screen.boundingBox())!;
    const tap = (x: number, y: number) => page.touchscreen.tap(b.x + (x / 256) * b.width, b.y + (y / 216) * b.height);
    await tap(82, 75);
    await expect.poll(async () => (await debug(page)).letters).toBe("BAA");
    await page.screenshot({ path: test.info().outputPath("name.png") });
    await page.locator(".play-start").tap();
    await expect.poll(async () => (await debug(page)).screen).toBe("board");
    expect(sent[0]).toMatchObject({ name: "BAA" });
    await page.waitForTimeout(700);
    await page.screenshot({ path: test.info().outputPath("board.png") });
    await tap(70, 196);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __machine: (c: number) => Machine }).__machine(1).game.stage())).toBe("menu");
  });
});
