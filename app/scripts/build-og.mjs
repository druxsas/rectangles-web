#!/usr/bin/env node
/**
 * The pictures social networks show for a link, taken from the store itself
 * (needs `pnpm dev` running):
 *
 *   public/og/facade.jpg            the site: the storefront, 1200×630
 *   src/og/deck/<graphic>.png       a complete seen from underneath, in three
 *   src/og/trucks/<finish>.png      layers that app/s/[code]/opengraph-image
 *   src/og/wheels/<colour>.png      puts together for any saved setup
 *
 * Usage: node scripts/build-og.mjs [http://localhost:3000]
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = process.argv[2] ?? "http://localhost:3000";

const browser = await chromium.launch({ channel: "chromium", args: process.platform === "darwin" ? ["--use-angle=metal"] : [] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
await page.goto(`${SITE}/?debug=1&quality=high`);
await page.locator(".scene-skeleton").waitFor({ state: "detached", timeout: 60_000 });

// ---- The storefront, with nothing laid over it
await page.addStyleTag({ content: "body *{visibility:hidden!important} [data-walkthrough] canvas{visibility:visible!important}" });
await page.evaluate(() => {
  // A step closer than the first stop, so the front fills the picture.
  const { camera } = window.__r3f;
  camera.zoom = 1.3;
  camera.updateProjectionMatrix();
});
// The TV gets its picture a few seconds in.
await page.waitForTimeout(7000);
mkdirSync(join(APP, "public", "og"), { recursive: true });
await sharp(await page.screenshot()).resize(1200, 630).jpeg({ quality: 84, mozjpeg: true }).toFile(join(APP, "public", "og", "facade.jpg"));

// ---- The layers of a complete
/**
 * The first deck of the wall in the given setup, alone, on `ground`: only the
 * parts of `layer`, though the others still hide what is behind them.
 */
const shot = (setup, layer, ground) =>
  page.evaluate(
    ([setup, layer, ground, W, H]) => {
      const { gl, scene, camera } = window.__r3f;
      const found = {};
      scene.traverse((o) => {
        if (o.isLight) found[o.type] ??= o.constructor;
        for (const m of [o.material ?? []].flat()) found[m.type] ??= m.constructor;
      });
      const model = window.__wallDecks.get(setup.wall).children[0].children[0];
      const Group = model.constructor;
      const stage = new scene.constructor();
      stage.background = new scene.background.constructor(ground);
      stage.environment = scene.environment;
      stage.environmentIntensity = 1.2;
      stage.add(new found.AmbientLight("#ffffff", 1.1));
      const key = new found.DirectionalLight("#fff4e6", 2.4);
      key.position.set(-1, 1.4, 2.4);
      stage.add(key);
      const rim = new found.DirectionalLight("#8bb3e0", 1.2);
      rim.position.set(1.5, -1, 1);
      stage.add(rim);
      const lying = new Group();
      lying.rotation.z = Math.PI / 2;
      const occluder = new found.MeshBasicMaterial({ colorWrite: false });
      const copy = model.clone(true);
      copy.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        // The meshes are named after their parts by scenes/store/deckParts.ts.
        const name = `${o.name} ${o.material.name}`;
        const own = /Wheels|Bearings/.test(name) ? "wheels" : /Truck|bolts/.test(name) ? "trucks" : "deck";
        if (own === layer) return;
        // The deck is the bottom layer, whole: the others go over it.
        if (layer === "deck") o.visible = false;
        else o.material = occluder;
      });
      lying.add(copy);
      const pivot = new Group();
      pivot.rotation.set(-0.5, 0.3, 0.2);
      pivot.position.y = 0.045;
      pivot.add(lying);
      stage.add(pivot);
      const eye = new camera.constructor(22, W / H, 0.01, 20);
      eye.position.set(0, 0, 1.36);
      gl.setRenderTarget(null);
      gl.render(stage, eye);
      const small = document.createElement("canvas");
      [small.width, small.height] = [W, H];
      const ctx = small.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(gl.domElement, 0, 0, W, H);
      return small.toDataURL("image/png").split(",")[1];
    },
    [setup, layer, ground, 1200, 630],
  );

/** Transparency from the same picture on black and on white. */
async function cutOut(setup, layer, out) {
  const [k, w] = await Promise.all(["#000000", "#ffffff"].map(async (g) => sharp(Buffer.from(await shot(setup, layer, g), "base64")).removeAlpha().raw().toBuffer()));
  const px = Buffer.alloc(1200 * 630 * 4);
  for (let i = 0; i < 1200 * 630; i++) {
    const a = 255 - Math.max(0, ...[0, 1, 2].map((c) => w[i * 3 + c] - k[i * 3 + c]));
    for (let c = 0; c < 3; c++) px[i * 4 + c] = a ? Math.min(255, Math.round((k[i * 3 + c] * 255) / a)) : 0;
    px[i * 4 + 3] = a;
  }
  mkdirSync(dirname(out), { recursive: true });
  await sharp(px, { raw: { width: 1200, height: 630, channels: 4 } }).png({ palette: true, quality: 90, effort: 9 }).toFile(out);
}

// Large, then scaled down: the canvas itself has no antialiasing.
await page.setViewportSize({ width: 2400, height: 1260 });
await page.waitForTimeout(500);
const wall = "01-classic-ivory";
const { graphics, trucks, wheels } = await page.evaluate(() => window.__deckChoices);
const setups = [
  ...graphics.map((id) => ["deck", id, { graphic: id }]),
  ...trucks.map((id) => ["trucks", id, { trucks: id }]),
  ...wheels.map((id) => ["wheels", id, { wheels: id }]),
];
const only = process.argv[3];
for (const [layer, id, choice] of setups) {
  if (only && !only.split(",").includes(id)) continue;
  const setup = { name: "", graphic: wall, trucks: trucks[0], wheels: wheels[0], ...choice };
  await page.evaluate(([w, s]) => window.__deck.setState({ saved: { [w]: s } }), [wall, setup]);
  await page.waitForTimeout(350);
  await cutOut({ wall }, layer, join(APP, "src", "og", layer, `${id}.png`));
  console.log(layer, id);
}
await browser.close();
