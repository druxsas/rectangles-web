#!/usr/bin/env node
/**
 * The setups of the online store, taken from the shop's 3D model (needs
 * `pnpm dev` running), for there are thousands of them:
 *
 *   public/shop/setup/<view>/<layer>/<choice>.webp   a complete in layers that
 *       components/store/SetupPicture puts together for any setup. Views: the
 *       graphic side, the grip side, and taken apart
 *
 * Only these. Products have photographs (scripts/optimize-shop.mjs), never
 * captures of their models.
 *
 * Usage: node scripts/build-store-shots.mjs [http://localhost:3000] [only] [layer]
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SHOP = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "shop");
const SITE = process.argv[2] ?? "http://localhost:3000";
/** Only what has this in its name, to redo a part. */
const only = process.argv[3] ?? "";
/** Of a setup, only this layer: deck, trucks or wheels. */
const onlyLayer = process.argv[4] ?? "";

const browser = await chromium.launch({ channel: "chromium", args: process.platform === "darwin" ? ["--use-angle=metal"] : [] });
const page = await browser.newPage({ viewport: { width: 2400, height: 1500 }, deviceScaleFactor: 1 });
await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
await page.goto(`${SITE}/?debug=1&quality=high`);
await page.locator(".scene-skeleton").waitFor({ state: "detached", timeout: 90_000 });
await page.waitForTimeout(2500);

/** Draws one piece alone, on `ground`. In the page: it uses the store's renderer and its models. */
const shot = (job) =>
  page.evaluate((job) => {
    const { gl, scene, camera } = window.__r3f;
    const found = {};
    scene.traverse((o) => {
      if (o.isLight) found[o.type] ??= o.constructor;
      for (const m of [o.material ?? []].flat()) found[m.type] ??= m.constructor;
    });
    const Group = window.__wallDecks.get("01-classic-ivory").constructor;
    const stage = new scene.constructor();
    stage.background = new scene.background.constructor(job.ground);
    stage.environment = scene.environment;
    stage.environmentIntensity = job.env;
    stage.add(new found.AmbientLight("#ffffff", job.ambient));
    for (const [color, power, at] of job.lights) {
      const light = new found.DirectionalLight(color, power);
      light.position.set(...at);
      stage.add(light);
    }
    const pivot = new Group();
    pivot.rotation.set(...job.turn);
    pivot.position.set(...(job.at ?? [0, 0, 0]));
    stage.add(pivot);
    {
      const copy = window.__wallDecks.get(job.wall).children[0].children[0].clone(true);
      const occluder = new found.MeshBasicMaterial({ colorWrite: false, side: 2 });
      copy.position.set(0, 0, 0);
      copy.rotation.set(0, 0, 0);
      copy.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const part = `${o.userData.part ?? ""} ${o.name} ${o.material.name}`;
        const own = /Wheels|Bearings/.test(part) ? "wheels" : /Truck|bolts/.test(part) ? "trucks" : "deck";
        // They read from tail to nose, which lying this way is upside down.
        if (/Deck_Bottom/.test(part)) {
          o.material = o.material.clone();
          const map = (o.material.map = o.material.map.clone());
          map.repeat.multiplyScalar(-1);
          map.offset.set(1, 1);
        }
        if (own === job.layer) return;
        // The deck is the bottom layer, whole: the others go over it.
        if (job.layer === "deck") o.visible = false;
        else Object.assign(o, { material: occluder, renderOrder: -1 }); // first, or it hides nothing
      });
      // Its wheels to the eye, lying along the picture; `flip` shows the other side.
      const upright = new Group();
      upright.rotation.x = -Math.PI / 2;
      upright.position.z = 0.07;
      upright.add(copy);
      const lying = new Group();
      lying.rotation.z = Math.PI / 2;
      lying.add(upright);
      const flip = new Group();
      flip.rotation.x = job.flip ? Math.PI : 0;
      flip.add(lying);
      pivot.add(flip);
    }
    const eye = new camera.constructor(22, job.w / job.h, 0.01, 20);
    eye.position.set(0, 0, job.distance);
    gl.setRenderTarget(null);
    gl.render(stage, eye);
    const small = document.createElement("canvas");
    [small.width, small.height] = [job.w, job.h];
    const ctx = small.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(gl.domElement, 0, 0, job.w, job.h);
    return small.toDataURL("image/png").split(",")[1];
  }, job);

/** Transparency from the same picture on black and on white. */
async function cutOut(job) {
  const on = async (ground) => sharp(Buffer.from(await shot({ ...job, ground }), "base64")).removeAlpha().raw().toBuffer();
  const [k, w] = [await on("#000000"), await on("#ffffff")];
  const n = job.w * job.h;
  const px = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const a = 255 - Math.max(0, ...[0, 1, 2].map((c) => w[i * 3 + c] - k[i * 3 + c]));
    for (let c = 0; c < 3; c++) px[i * 4 + c] = a ? Math.min(255, Math.round((k[i * 3 + c] * 255) / a)) : 0;
    px[i * 4 + 3] = a;
  }
  return sharp(px, { raw: { width: job.w, height: job.h, channels: 4 } });
}

{
  const [W, H] = [1200, 658];
  mkdirSync(join(SHOP, "setup"), { recursive: true });

  const lights = [["#fff4e6", 2.4, [-1, 1.4, 2.4]], ["#8bb3e0", 1.2, [1.5, -1, 1]]];
  const VIEWS = {
    graphic: { turn: [-0.5, 0.3, 0.2], distance: 1.42 },
    grip: { turn: [-0.5, -0.3, 0.2], distance: 1.42, flip: true },
    // From above, the grip lifted off: the top of the deck shows.
    apart: { turn: [-0.95, -0.35, 0.1], distance: 1.72, at: [0, 0.035, 0], flip: true, apart: true },
  };
  const wall = "01-classic-ivory";
  const { graphics, trucks, wheels, tops, marks } = await page.evaluate(() => window.__deckChoices);
  const grips = tops.flatMap((top) => marks.map((mark) => [`${top}-${mark}`, { top, mark }]));
  for (const [view, { apart, ...pose }] of Object.entries(VIEWS)) {
    if (!view.includes(only)) continue;
    const decks = view === "apart" ? grips : view === "grip" ? grips.filter(([, { top, mark }]) => top === tops[0] || !mark.startsWith("logo")) : graphics.map((graphic) => [graphic, { graphic }]);
    const jobs = [...decks.map((d) => ["deck", ...d]), ...trucks.map((id) => ["trucks", id, { trucks: id }]), ...wheels.map((id) => ["wheels", id, { wheels: id }])];
    const seen = new Map();
    for (const [layer, id, choice] of jobs) {
      if (onlyLayer && layer !== onlyLayer) continue;
      const setup = { name: "", graphic: wall, trucks: trucks[0], wheels: wheels[0], top: tops[0], mark: "none", ...choice };
      await page.evaluate(
        ([wall, setup, apart]) => {
          window.__deck.setState({ saved: { [wall]: setup } });
          if (!apart) return;
          window.__deck.getState().open(wall);
          window.__deck.getState().setExploded(true);
        },
        [wall, setup, apart],
      );
      await page.waitForTimeout(apart ? 850 : 600);
      const out = join(SHOP, "setup", view, layer, `${id}.webp`);
      mkdirSync(dirname(out), { recursive: true });
      const picture = await (await cutOut({ wall, layer, w: W, h: H, env: 1.2, ambient: 1.1, lights, ...pose })).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toBuffer();
      // Two choices never look the same: the picture was taken before its texture arrived.
      const twin = seen.get(picture.toString("base64"));
      if (twin && view !== "grip") throw new Error(`${view}/${layer}/${id} came out like ${twin}: run it again`);
      seen.set(picture.toString("base64"), id);
      writeFileSync(out, picture);
    }
    console.log(view, jobs.length);
  }
  await page.evaluate(() => (window.__deck.getState().close(), window.__deck.setState({ saved: {} })));
}

await browser.close();
