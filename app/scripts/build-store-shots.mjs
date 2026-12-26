#!/usr/bin/env node
/**
 * The online store's pictures of what the shop itself shows, taken from the
 * 3D models (needs `pnpm dev` running), so both sell the same thing:
 *
 *   public/shop/setup/<view>/<layer>/<choice>.webp   a complete in layers that
 *       components/store/SetupPicture puts together for any setup. Views: the
 *       graphic side, the grip side, and taken apart
 *   public/shop/setup/backdrop.jpg                   what they stand on
 *   public/shop/p/<garment>-{card,main}[-n].jpg      the apparel wall: front and
 *       back of each colour, in the frames of scripts/optimize-shop.mjs
 *   public/shop/p/{raw-trucks,ivory-wheels,black-frame-deck}-{card,main}[-n].jpg
 *       the parts panel, a picture for each finish
 *
 * Usage: node scripts/build-store-shots.mjs [setup|apparel|parts|all] [http://localhost:3000] [only] [layer]
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SHOP = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "shop");
const what = process.argv[2] ?? "all";
const SITE = process.argv[3] ?? "http://localhost:3000";
/** Only what has this in its name, to redo a part. */
const only = process.argv[4] ?? "";
/** Of a setup, only this layer: deck, trucks or wheels. */
const onlyLayer = process.argv[5] ?? "";

/** Graphics that read from the other end of the board: turned round, or lying down they would be upside down. */
const OTHER_WAY = ["03-inverted-paper", "04-offset-label", "05-repeat-type", "11-sticker-composition"];

/** The dark studio wall of the product photos: warm light from the upper left, a little grain. */
async function backdrop(w, h) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><radialGradient id="g" cx="0.22" cy="0.05" r="1.05"><stop offset="0" stop-color="#5a4a3d"/><stop offset="0.38" stop-color="#37322e"/><stop offset="1" stop-color="#1b1a1a"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/></svg>`;
  const grain = await sharp({ create: { width: w, height: h, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 9 } } }).png().toBuffer();
  return sharp(Buffer.from(svg)).composite([{ input: grain, blend: "soft-light" }]).png().toBuffer();
}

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
    if (job.part) {
      const copy = window.__panelParts.get(`${job.part}:0`).children[0].clone(true);
      copy.position.set(0, 0, 0);
      copy.quaternion.identity();
      job.spots?.forEach(([x, y, z, yaw], i) => {
        copy.children[i].position.set(x, y, z);
        copy.children[i].rotation.set(0, yaw, 0);
      });
      pivot.add(copy);
    } else if (job.garment) {
      // Not by its place: changing colour puts the model after its click target.
      const copy = window.__rackGarments.get(job.garment).children[0].children.find((o) => !o.isMesh).clone(true);
      copy.scale.setScalar(1);
      copy.position.set(0, 0.5, 0);
      pivot.add(copy);
    } else {
      const copy = window.__wallDecks.get(job.wall).children[0].children[0].clone(true);
      const occluder = new found.MeshBasicMaterial({ colorWrite: false, side: 2 });
      copy.position.set(0, 0, 0);
      copy.rotation.set(0, 0, 0);
      copy.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const part = `${o.userData.part ?? ""} ${o.name} ${o.material.name}`;
        if (job.otherWay && /Deck_Bottom/.test(part)) {
          o.material = o.material.clone();
          const map = (o.material.map = o.material.map.clone());
          map.repeat.multiplyScalar(-1);
          map.offset.set(1, 1);
        }
        const own = /Wheels|Bearings/.test(part) ? "wheels" : /Truck|bolts/.test(part) ? "trucks" : "deck";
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

if (what === "setup" || what === "all") {
  const [W, H] = [1200, 658];
  mkdirSync(join(SHOP, "setup"), { recursive: true });
  await sharp(await backdrop(W, H)).jpeg({ quality: 82, mozjpeg: true }).toFile(join(SHOP, "setup", "backdrop.jpg"));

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
    const decks = view !== "graphic" ? grips : graphics.map((graphic) => [graphic, { graphic }]);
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
      const picture = await (await cutOut({ wall, layer, otherWay: layer === "deck" && OTHER_WAY.includes(id), w: W, h: H, env: 1.2, ambient: 1.1, lights, ...pose })).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toBuffer();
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

if (what === "apparel" || what === "all") {
  const rack = [["arcade", "2"], ["vinyl", "3"], ["street", "4"]].flatMap(([slug, n]) => ["tee", "hoodie"].map((kind) => [`${slug}-${kind}`, `${kind}-${n}`]));
  // Off-white first, then black: the order of the colours in the catalog.
  const sides = ["off-white", "black"].flatMap((color) => [[color, 0], [color, Math.PI]]);
  const FRAMES = { card: [712, 446], main: [1706, 1026] };
  const wall = await backdrop(1706, 1026);
  for (const [id, item] of rack) {
    if (!id.includes(only)) continue;
    let n = 0;
    for (const [color, yaw] of sides) {
      n++;
      await page.evaluate(([item, color]) => (window.__garment.getState().open(item), window.__garment.getState().setColor(color)), [item, color]);
      await page.waitForTimeout(1500);
      const light = color === "off-white" ? 0.72 : 1.35;
      const cut = await (await cutOut({
        garment: item, w: 1706, h: 1026, env: 0.5 * light, ambient: 0.7 * light, turn: [0, yaw + 0.12, 0], at: [0, -0.035, 0], distance: 2.42,
        lights: [["#fff1de", 2.5 * light, [-1.6, 1.5, 1.6]], ["#9db9dd", 0.9 * light, [1.8, 0.4, -0.6]]],
      })).png().toBuffer();
      // Its shadow on the wall behind.
      const alpha = await sharp(cut).extractChannel(3).blur(26).linear(0.6, 0).raw().toBuffer({ resolveWithObject: true });
      const shadow = await sharp({ create: { width: 1706, height: 1026, channels: 3, background: "#060606" } }).joinChannel(alpha.data, { raw: { width: 1706, height: 1026, channels: alpha.info.channels } }).png().toBuffer();
      const whole = await sharp(wall).composite([{ input: shadow, left: 0, top: 0 }, { input: cut }]).png().toBuffer();
      for (const [frame, [w, h]] of Object.entries(FRAMES)) {
        // The listing only shows the first.
        if (frame === "card" && n > 1) continue;
        await sharp(whole).resize(w, h, { fit: "cover" }).jpeg({ quality: 80, mozjpeg: true }).toFile(join(SHOP, "p", `${id}-${frame}${n > 1 ? `-${n}` : ""}.jpg`));
      }
    }
    console.log(id);
  }
}
if (what === "parts" || what === "all") {
  const wall = await backdrop(1706, 1026);
  const { trucks, wheels } = await page.evaluate(() => window.__deckChoices);
  const PARTS = {
    // Standing on the same ground, one ahead of the other.
    "raw-trucks": { finishes: trucks, turn: [0.42, 0.12, 0], distance: 0.62, spots: [[-0.045, -0.045, 0.045, 0.3], [0.05, -0.045, -0.075, -0.28]] },
    "ivory-wheels": { finishes: wheels, turn: [0.2, 0.08, 0], distance: 0.36 },
    "black-frame-deck": { finishes: [null], turn: [-0.5, 0.25, 1.86], distance: 1.55 },
  };
  for (const [id, { finishes, ...pose }] of Object.entries(PARTS)) {
    if (!id.includes(only)) continue;
    for (const [i, finish] of finishes.entries()) {
      await page.evaluate(([id, finish]) => {
        const list = window.__partFinishes[id];
        window.__part.setState({ item: id, unit: 0, shown: id, finish: list?.find((f) => f.id === finish) ?? null });
      }, [id, finish]);
      await page.waitForTimeout(500);
      const cut = await (await cutOut({ part: id, w: 1706, h: 1026, env: 1, ambient: 0.5, lights: [["#fff1de", 2.6, [-1.6, 1.8, 1.8]], ["#9db9dd", 0.9, [1.8, 0.4, -0.6]]], ...pose })).png().toBuffer();
      // Its shadow, falling away from the light.
      const alpha = await sharp(cut).extractChannel(3).blur(30).linear(0.7, 0).raw().toBuffer({ resolveWithObject: true });
      const shadow = await sharp({ create: { width: 1706, height: 1026, channels: 3, background: "#060606" } }).joinChannel(alpha.data, { raw: { width: 1706, height: 1026, channels: alpha.info.channels } }).extract({ left: 0, top: 0, width: 1676, height: 1000 }).png().toBuffer();
      const whole = await sharp(wall).composite([{ input: shadow, left: 30, top: 26 }, { input: cut }]).png().toBuffer();
      if (i === 0) await sharp(whole).resize(712, 446, { fit: "cover" }).jpeg({ quality: 80, mozjpeg: true }).toFile(join(SHOP, "p", `${id}-card.jpg`));
      await sharp(whole).jpeg({ quality: 80, mozjpeg: true }).toFile(join(SHOP, "p", `${id}-main${i ? `-${i + 1}` : ""}.jpg`));
    }
    console.log(id, finishes.length);
  }
  await page.evaluate(() => window.__part.getState().close());
}
await browser.close();
