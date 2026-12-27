import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * The store must survive a bad connection: a model or a texture whose
 * download fails is asked for again, instead of taking the page down.
 */

const MODEL = "/models/opt/hokasu.glb";
const TEXTURE = "/textures/arcade/01-side-mirror.webp";

const drop = (route: Route) => route.abort("connectionfailed");
const busy = (route: Route) => route.fulfill({ status: 503, body: "" });

/** Makes the first `times` downloads of `url` fail. Returns the running count of attempts. */
async function failFirst(page: Page, url: string, times: number, fail = drop) {
  const seen = { attempts: 0 };
  await page.route((u) => u.pathname === url, (route) => {
    seen.attempts += 1;
    return seen.attempts <= times ? fail(route) : route.continue();
  });
  return seen;
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** The loader has left and the 3D store is what remains on screen. */
async function expectStore(page: Page, errors: string[]) {
  const canvas = page.locator("[data-walkthrough] canvas");
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  await expect(canvas).toBeVisible();
  expect(errors).toEqual([]);
}

test("loads on a good connection, asking for each file once", async ({ page }) => {
  const errors = collectErrors(page);
  const model = await failFirst(page, MODEL, 0);
  await page.goto("/");
  await expectStore(page, errors);
  expect(model.attempts).toBe(1);
});

test("recovers when a model's download is cut off", async ({ page }) => {
  const errors = collectErrors(page);
  const model = await failFirst(page, MODEL, 2);
  await page.goto("/");
  await expectStore(page, errors);
  expect(model.attempts).toBe(3);
});

test("recovers when the server is briefly unavailable", async ({ page }) => {
  const errors = collectErrors(page);
  const model = await failFirst(page, MODEL, 1, busy);
  await page.goto("/");
  await expectStore(page, errors);
  expect(model.attempts).toBe(2);
});

test("recovers when a texture's download is cut off", async ({ page }) => {
  const errors = collectErrors(page);
  const texture = await failFirst(page, TEXTURE, 2);
  await page.goto("/");
  await expectStore(page, errors);
  // At least: the scene asks for some textures from two places.
  expect(texture.attempts).toBeGreaterThanOrEqual(3);
});

test("recovers when the 3D lettering's font is cut off", async ({ page }) => {
  const errors = collectErrors(page);
  const font = await failFirst(page, "/fonts/Anton-Regular.ttf", 1);
  await page.goto("/");
  await expectStore(page, errors);
  expect(font.attempts).toBe(2);
});

test("recovers when the logos and the iMac's pictures are cut off", async ({ page }) => {
  const errors = collectErrors(page);
  const logo = await failFirst(page, "/logo/framed-black.png", 1);
  const picture = await failFirst(page, "/shop/p/desktop-tee-card.webp", 1);
  await page.goto("/");
  await expectStore(page, errors);
  expect(logo.attempts).toBeGreaterThanOrEqual(2);
  await expect.poll(() => picture.attempts).toBeGreaterThanOrEqual(2);
});

test("recovers when every file fails once", async ({ page }) => {
  const errors = collectErrors(page);
  const failed = new Set<string>();
  await page.route(/\/(models|textures|logo|shop|fonts|draco)\//, (route) => {
    const url = route.request().url();
    if (failed.has(url)) return route.continue();
    failed.add(url);
    return drop(route);
  });
  await page.goto("/");
  await expectStore(page, errors);
  expect(failed.size).toBeGreaterThan(10);
});

test("waits for the signal to come back, however long it takes", async ({ page, context }) => {
  const errors = collectErrors(page);
  let cut = false;
  let lost!: () => void;
  const offline = new Promise<void>((resolve) => (lost = resolve));
  await page.route((u) => u.pathname === MODEL, async (route) => {
    if (!cut) {
      cut = true;
      await context.setOffline(true);
      lost();
      return drop(route);
    }
    return route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await offline;
  // Longer than all the timed attempts together.
  await page.waitForTimeout(9_000);
  await expect(page.locator(".scene-skeleton")).toBeVisible();
  await context.setOffline(false);
  await expectStore(page, errors);
});

test("does not insist on a file that is not there", async ({ page }) => {
  let attempts = 0;
  await page.route((u) => u.pathname === MODEL, (route) => {
    attempts += 1;
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto("/");
  await page.waitForTimeout(6_000);
  expect(attempts).toBe(1);
  // The shop goes on without its 3D scene.
  await expect(page.locator("[data-flat]")).toBeVisible();
});

/**
 * A piece that asks for its file only as it is built sends React back to the
 * start of the store: with a few of those, phones sat at 85% while it was
 * built over and over (canvas/downloads.ts).
 */
test("asks for every file before building the store", async ({ page }) => {
  const errors = collectErrors(page);
  const asked: string[] = [];
  page.on("request", (r) => {
    const { pathname } = new URL(r.url());
    // Not the logos: the iMac's display draws one by itself, later on.
    if (/^\/(models|textures|fonts)\//.test(pathname)) asked.push(pathname);
  });
  // One file is kept waiting: the store cannot be built without it.
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route((u) => u.pathname === MODEL, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  await expect.poll(() => asked.includes(MODEL)).toBe(true);
  await page.waitForTimeout(3000);
  const early = new Set(asked);
  release();
  await expectStore(page, errors);
  expect(asked.filter((path) => !early.has(path))).toEqual([]);
});
