import { expect, test, type Page } from "@playwright/test";

/**
 * Everything that can be checked without a graphics card: what the server
 * answers, what search engines and social networks read, and the online
 * store in a browser with no WebGL (components/store/FlatStore).
 */

const HOST = "http://localhost:3100";
const ORDER = { name: "Alex", email: "alex@example.com", consent: true, website: "", elapsedMs: 9000, lines: [{ productId: "sessions-01", qty: 1 }] };

test.describe("orders API", () => {
  for (const [what, origin] of [["another site", "https://example.com"], ["an opaque origin", "null"], ["a malformed origin", "nonsense"]])
    test(`refuses ${what}`, async ({ request }) => {
      const res = await request.post("/api/orders", { data: ORDER, headers: { origin } });
      expect(res.status()).toBe(403);
    });

  test("refuses what is not an order", async ({ request }) => {
    const headers = { origin: HOST };
    expect((await request.post("/api/orders", { data: "hello", headers: { ...headers, "content-type": "application/json" } })).status()).toBe(400);
    expect((await request.post("/api/orders", { data: { ...ORDER, lines: [] }, headers })).status()).toBe(400);
    expect((await request.post("/api/orders", { data: { ...ORDER, email: "nope" }, headers })).status()).toBe(400);
    expect((await request.post("/api/orders", { data: { ...ORDER, name: "x".repeat(9000) }, headers })).status()).toBe(400);
  });

  test("a bot that fills in the hidden field is told what a person is", async ({ request }) => {
    const res = await request.post("/api/orders", { data: { ...ORDER, website: "https://spam.example" }, headers: { origin: HOST } });
    expect(res.status()).toBe(200);
    expect(Object.keys(await res.json()).sort()).toEqual(["claim", "number", "ok"]);
  });

  test("says so when it cannot store the order (and proves these tests reach no database)", async ({ request }) => {
    expect((await request.post("/api/orders", { data: ORDER, headers: { origin: HOST } })).status()).toBe(503);
  });
});

test("pages are locked down, and versioned files are kept for good", async ({ request }) => {
  const home = (await request.get("/")).headers();
  expect(home["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(home["x-content-type-options"]).toBe("nosniff");
  expect(home["x-powered-by"]).toBeUndefined();
  expect((await request.get("/models/opt/rug.glb?v=1")).headers()["cache-control"]).toContain("immutable");
  expect((await request.get("/models/opt/rug.glb")).headers()["cache-control"]).not.toContain("immutable");
});

test("search engines and social networks find what they need", async ({ page, request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain("/sitemap.xml");
  expect((await request.get("/sitemap.xml")).ok()).toBe(true);
  expect((await request.get("/og/facade.jpg")).ok()).toBe(true);
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^https:\/\/.+\/og\/facade\.jpg$/);
});

test.describe("a shared setup", () => {
  const code = (setup: unknown) => Buffer.from(JSON.stringify(setup)).toString("base64url");
  const mine = code(["01-classic-ivory", "08-blue-label", "gold", "red", "Night Rider", "", ""]);

  test("has its own title and picture", async ({ request }) => {
    const html = await (await request.get(`/s/${mine}`)).text();
    expect(html).toContain("Night Rider");
    const picture = await request.get(`/s/${mine}/opengraph-image`);
    expect(picture.headers()["content-type"]).toBe("image/png");
    const other = await request.get(`/s/${code(["01-classic-ivory", "08-blue-label", "gold", "green", "Night Rider", "", ""])}/opengraph-image`);
    expect((await picture.body()).equals(await other.body())).toBe(false);
  });

  test("a made-up code still gets a picture, and leads to the store", async ({ page, request }) => {
    for (const bad of ["zzz", code(["../../secret", "x", "y", "z"]), code({ a: 1 })])
      expect((await request.get(`/s/${bad}/opengraph-image`)).ok(), bad).toBe(true);
    await flat(page);
    await page.goto("/s/zzz");
    await page.waitForURL(`${HOST}/`);
  });

  test("leads to the store with the setup", async ({ page }) => {
    await flat(page);
    const arrived = page.waitForRequest((r) => new URL(r.url()).searchParams.get("setup") === mine);
    await page.goto(`/s/${mine}`);
    await arrived;
  });
});

/** A browser that cannot draw in 3D. */
async function flat(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem("rectangles:intro-done", "1");
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
}

test.describe("without WebGL", () => {
  test.beforeEach(async ({ page }) => {
    await flat(page);
    // Vercel's bot check only exists on Vercel: here it lets everyone through.
    await page.route("**/a-4-a/c.js*", (route) => route.fulfill({ contentType: "text/javascript", body: "window.V_C.push(() => ({ b: 1 }))" }));
    await page.goto("/");
    await page.getByRole("button", { name: "Browse the store" }).click();
  });

  const fill = async (page: Page) => {
    const store = page.getByRole("dialog", { name: "Rectangle's store" });
    await store.getByRole("button", { name: /^Add .+ to cart$/ }).first().click();
    await store.getByRole("button", { name: /Cart/ }).first().click();
    await store.getByRole("button", { name: /checkout/i }).first().click();
    await store.getByPlaceholder("Alex").fill("Alex");
    await store.getByPlaceholder("you@example.com").fill("alex@example.com");
    await store.getByRole("checkbox").check();
    return store;
  };

  for (const [device, width, height] of [["a computer", 1280, 720], ["a phone", 390, 844]] as const)
    test(`the store still sells on ${device}: browse, fill the cart, check out`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      let sent: { name: string; email: string; lines: unknown[] } | undefined;
      await page.route("**/api/orders", (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill({ json: { ok: true, number: "RCT-TEST1", claim: "c".repeat(32) } });
      });
      const store = await fill(page);
      await store.locator('button[type="submit"]').click();
      await expect(store.getByText("RCT-TEST1")).toBeVisible();
      expect(sent).toMatchObject({ name: "Alex", email: "alex@example.com" });
      expect(sent!.lines).toHaveLength(1);
    });

  test("the search completes what is typed and only leads to what there is", async ({ page }) => {
    const store = page.getByRole("dialog", { name: "Rectangle's store" });
    const open = store.getByRole("button", { name: "Search the store" });
    const field = store.getByRole("combobox", { name: "Search the store" });
    const options = store.getByRole("option");

    await open.click();
    await expect(field).toBeFocused();
    await field.pressSequentially("ses");
    await expect(options).toHaveCount(2);
    await field.press("Tab");
    await expect(field).toHaveValue("sessions — Vol. 01");
    await expect(options).toHaveCount(1);

    // A typo still gets there, and Enter opens it.
    await field.fill("hoodei");
    await expect(options.first()).toContainText("Desktop Culture Hoodie");
    await field.press("Enter");
    await expect(store.getByRole("heading", { level: 1, name: "Desktop Culture Hoodie" })).toBeVisible();
    await expect(open).toBeFocused();

    // A word nobody sells gets what there is; the arrows choose from it.
    await open.click();
    await field.fill("surfboard");
    await expect(store.getByRole("status")).toContainText("We don’t have surfboard");
    await field.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await field.press("Enter");
    await expect(store.getByRole("heading", { name: "Skateboards" })).toBeInViewport();
    await expect(store.getByRole("button", { name: /^View (?!product)/ })).toHaveCount(2);

    // Esc clears it, then closes it; the store stays open.
    await open.click();
    await field.fill("tee");
    await field.press("Escape");
    await expect(field).toHaveValue("");
    await field.press("Escape");
    await expect(field).toHaveCount(0);
    await expect(store).toBeVisible();
  });

  test("a complete is sold as it was built, and pictured that way in the cart", async ({ page }) => {
    const store = page.getByRole("dialog", { name: "Rectangle's store" });
    const missing: string[] = [];
    page.on("response", (r) => r.url().includes("/shop/") && !r.ok() && missing.push(r.url()));
    await store.getByRole("button", { name: "Build your setup" }).click();
    await store.getByRole("radio", { name: "Blue Label" }).click();
    await store.getByRole("radiogroup", { name: "Top" }).getByRole("radio", { name: "Cobalt" }).click();
    await store.getByRole("button", { name: /^Grip tape/ }).click();
    await store.getByRole("radio", { name: "Nose cut" }).click();
    await store.getByRole("button", { name: /^Trucks/ }).click();
    await store.getByRole("radio", { name: "Gold" }).click();
    await store.getByLabel("Name your setup").fill("Night Rider");
    await store.getByRole("button", { name: "Add setup to cart" }).click();
    await store.getByRole("button", { name: "View cart" }).click();
    const picture = store.getByRole("img", { name: "Complete: Blue Label · Gold trucks · Cobalt top · Nose cut" });
    await expect(picture).toBeVisible();
    await expect(store.getByText(/"Night Rider" · Blue Label · Gold trucks/)).toBeVisible();
    // Back in the shop window, it is theirs.
    await store.getByRole("button", { name: "Rectangle's store home" }).click();
    await expect(store.getByText("Your setup", { exact: true })).toBeVisible();
    expect(missing).toEqual([]);
  });

  for (const [device, width, height] of [["a computer", 1280, 720], ["a phone", 390, 844]] as const)
    test(`a collection opens on its products, and the logo brings the shop window back, on ${device}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const store = page.getByRole("dialog", { name: "Rectangle's store" });
      const hero = store.getByRole("heading", { name: "Find your next obsession." });
      const top = () => store.locator("[data-store-root]").evaluate((el) => el.scrollTop);
      await expect(hero).toBeVisible();
      // From the menu, and from the tabs over the products.
      await store.getByRole("navigation").getByRole("button", { name: "Music" }).click();
      await expect(hero).toHaveCount(0);
      await expect(store.getByRole("heading", { level: 1, name: "Music" })).toBeInViewport();
      await expect(store.getByRole("button", { name: "View Rectangle's Sessions — Vol. 01" })).toBeInViewport();
      await store.getByRole("tab", { name: "Skate" }).click();
      await store.getByRole("tab", { name: "All" }).click();
      await expect(hero).toHaveCount(0);
      await store.locator("[data-store-root]").evaluate((el) => el.scrollTo(0, 600));
      await store.getByRole("button", { name: "Rectangle's store home" }).click();
      await expect(hero).toBeInViewport();
      expect(await top()).toBe(0);
    });

  test("everything on the apparel wall is listed, with its pictures", async ({ page, request }) => {
    const store = page.getByRole("dialog", { name: "Rectangle's store" });
    for (const name of ["Desktop", "Arcade", "Vinyl", "Street"].flatMap((c) => [`${c} Culture Tee`, `${c} Culture Hoodie`]))
      await expect(store.getByRole("button", { name: `View ${name}` })).toBeVisible();
    for (const c of ["arcade", "vinyl", "street"])
      for (const kind of ["tee", "hoodie"])
        for (const file of ["card", "main", "main-2", "main-3", "main-4"]) expect((await request.get(`/shop/p/${c}-${kind}-${file}.jpg`)).ok()).toBe(true);
  });

  test("an order that fails says so and keeps the cart", async ({ page }) => {
    await page.route("**/api/orders", (route) => route.fulfill({ status: 429, json: { error: "rate_limited" } }));
    const store = await fill(page);
    await store.locator('button[type="submit"]').click();
    await expect(page.getByText("Too many orders from here")).toBeVisible();
    await expect(store.getByPlaceholder("Alex")).toHaveValue("Alex");
  });
});

test("the name in the credit leads to its author's site, in a tab of its own", async ({ page }) => {
  await page.goto("/styleguide");
  const links = page.getByRole("link", { name: /Daniel Rolón's website/ });
  await expect(links).not.toHaveCount(0);
  for (const a of await links.all()) {
    await expect(a).toHaveAttribute("href", "https://doizyn.com");
    await expect(a).toHaveAttribute("target", "_blank");
  }
});

test("the styleguide shows the cabinet games, drawn by the games themselves", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/styleguide");
  for (const [id, pictures] of [["rooftop-rumble", 16], ["night-drive", 10], ["game-controls", 2]] as const) {
    const art = page.locator(`#${id} canvas`);
    await expect(art).toHaveCount(pictures);
    // Every one has something on it
    const blank = await art.evaluateAll((all) =>
      all.filter((c) => {
        const { width, height } = c as HTMLCanvasElement;
        const { data } = (c as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, width, height);
        return new Set(new Uint32Array(data.buffer)).size < 6;
      }).map((c) => c.getAttribute("aria-label")),
    );
    expect(blank).toEqual([]);
  }
  await expect(page.locator("#game-controls")).toBeVisible();
  expect(errors).toEqual([]);
});

test("each section has its own address, which opens there and follows the walk", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/?debug=1#games");
  await expect(page.locator(".scene-skeleton")).toHaveCount(0, { timeout: 60_000 });
  const nav = page.getByRole("navigation", { name: "Primary" }).locator("ol").first();
  const here = (name: string) => expect(nav.getByRole("button", { name })).toHaveAttribute("aria-current", "step");
  const hash = () => page.evaluate(() => location.hash);
  await here("games");
  expect(await hash()).toBe("#games");
  await nav.getByRole("button", { name: "music" }).click();
  await expect.poll(hash, { timeout: 10_000 }).toBe("#music");
  // Typed over in the address bar.
  await page.evaluate(() => void (location.hash = "#skate"));
  await here("skate");
  await expect.poll(() => page.evaluate(() => Math.round((scrollY / innerHeight) * 100) / 100), { timeout: 10_000 }).toBe(3);
  await nav.getByRole("button", { name: "facade" }).click();
  await expect.poll(hash, { timeout: 10_000 }).toBe("");
  expect(await page.evaluate(() => location.search)).toBe("?debug=1");
});
