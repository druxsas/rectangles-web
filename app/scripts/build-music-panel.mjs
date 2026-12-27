/**
 * The pictures of the music panel (src/scenes/store/MusicParts.tsx):
 *   public/textures/music/panel.webp        the print of its lightbox, 1.16 × 1.18 m,
 *       on the paper of the parts panel's (public/textures/skate-parts-wall.webp)
 *   public/textures/music/sessions-02.webp  the sleeve, straight from the product's photo
 *   public/textures/music/ost-{front,spine}.webp  the cassette's card,
 *       straightened out of the product's photo
 *   public/textures/music/*.webp            the other sleeve, the backs, the record, the
 *       slipmat and the stylus' box, drawn by scripts/music-art.js
 *
 * Usage: node scripts/build-music-panel.mjs [url]
 *   on a Mac (the panel's lettering is DIN Condensed), with the site running at url
 *   (http://localhost:3000), whose fonts the drawings use
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(APP, "public", "textures", "music");
mkdirSync(OUT, { recursive: true });

// A clean piece of the paper, mirrored so it has no seams.
const piece = sharp(join(APP, "public", "textures", "skate-parts-wall.webp")).extract({ left: 60, top: 170, width: 430, height: 700 });
const paper = (await piece.resize(700, 1139).png().toBuffer()).toString("base64");

const [W, H] = [1400, 1424];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="DIN Condensed" fill="#121314">
  <image id="p" href="data:image/png;base64,${paper}" width="700" height="1139"/><use href="#p" transform="matrix(-1 0 0 1 1400 0)"/>
  <use href="#p" transform="matrix(1 0 0 -1 0 2278)"/><use href="#p" transform="matrix(-1 0 0 -1 1400 2278)"/>
  <g fill="none" stroke="#1b1c1e"><rect x="28" y="28" width="${W - 56}" height="${H - 56}" stroke-width="1.2"/><rect x="58" y="58" width="${W - 116}" height="${H - 116}" stroke-width="2.6"/>
  <path stroke-width="2.4" d="M700 40v36M700 ${H - 40}v-36M700 190v210M700 790v440M680 720h40M700 700v40M140 720h500M760 720h500"/></g>
  <text x="112" y="152" font-size="76" letter-spacing="4">RECTANGLE’S SESSIONS</text>
  <text x="1194" y="148" font-size="44" text-anchor="end" letter-spacing="3">01 — 05</text><rect x="1212" y="108" width="74" height="40" fill="#1a2ab4"/>
</svg>`);
await page.waitForTimeout(300);
await sharp(await page.screenshot()).resize({ width: 1024 }).removeAlpha().webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(join(OUT, "panel.webp"));
// What the store says of each, for the backs.
const catalog = readFileSync(join(APP, "src", "stores", "checkout.ts"), "utf8");
const PRODUCTS = Object.fromEntries(
  ["sessions-01", "sessions-02", "needle-stylus", "night-shift-ost"].map((id) => {
    const entry = catalog.slice(catalog.indexOf(`id: "${id}"`));
    return [id, { collection: "music", details: new Function(`return ${entry.match(/details: (\[.*\]),/)[1]}`)() }];
  }),
);

// The drawings, in a page of the site: it has the brand's fonts and the logo.
await page.goto(`${process.argv[2] ?? "http://localhost:3000"}/styleguide`);
await page.evaluate(async (products) => {
  const root = getComputedStyle(document.body);
  const [display, sans] = ["--font-display", "--font-sans"].map((name) => root.getPropertyValue(name) || getComputedStyle(document.documentElement).getPropertyValue(name));
  if (!display || !sans) throw new Error("The site's fonts are not there");
  await Promise.all([document.fonts.load(`400 40px ${display}`), document.fonts.load(`500 40px ${sans}`), document.fonts.load(`600 40px ${sans}`)]);
  Object.assign(window, {
    displayFont: () => display,
    sansFont: () => sans,
    productById: (id) => products[id],
    drawLogo: (ctx, img, _key, cx, cy, width) => ctx.drawImage(img, cx - width / 2, cy - (width * img.height) / img.width / 2, width, (width * img.height) / img.width),
  });
}, PRODUCTS);
await page.addScriptTag({ path: join(APP, "scripts", "music-art.js") });
for (const name of await page.evaluate(() => Object.keys(window.MUSIC_ART))) {
  const [png, quality] = await page.evaluate(async (key) => {
    const [width, height, press, draw, drawnAt = width] = window.MUSIC_ART[key];
    const logo = new Image();
    logo.src = "/logo/framed-black.png";
    await logo.decode();
    const c = document.createElement("canvas");
    [c.width, c.height] = [width, height];
    const ctx = c.getContext("2d");
    ctx.scale(width / drawnAt, width / drawnAt);
    draw(ctx, { "framed-black": logo });
    return [c.toDataURL("image/png").split(",")[1], press];
  }, name);
  await sharp(Buffer.from(png, "base64")).removeAlpha().webp({ quality, effort: 6, smartSubsample: true }).toFile(join(OUT, `${name}.webp`));
}
await browser.close();

const photo = join(APP, "..", "Images", "Shop", "05-sessions-vol-02", "main.png");
if (existsSync(photo)) await sharp(photo).extract({ left: 325, top: 128, width: 734, height: 766 }).resize(768, 768, { fit: "fill" }).removeAlpha().webp({ quality: 86, effort: 6 }).toFile(join(OUT, "sessions-02.webp"));

/** What is inside four corners of a picture (clockwise from the upper left), seen straight on. */
async function straighten(file, corners, w, h) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // The projection that takes the unit square to the corners.
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const det = dx1 * dy2 - dx2 * dy1;
  const [g, k] = [(dx3 * dy2 - dx2 * dy3) / det, (dx1 * dy3 - dx3 * dy1) / det];
  const out = Buffer.alloc(w * h * 3);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [u, v] = [(i + 0.5) / w, (j + 0.5) / h];
      const s = g * u + k * v + 1;
      const x = ((x1 - x0 + g * x1) * u + (x3 - x0 + k * x3) * v + x0) / s;
      const y = ((y1 - y0 + g * y1) * u + (y3 - y0 + k * y3) * v + y0) / s;
      const [l, t] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [x - l, y - t];
      for (let c = 0; c < 3; c++) {
        const at = (a, b) => data[(b * info.width + a) * 3 + c];
        out[(j * w + i) * 3 + c] = (at(l, t) * (1 - fx) + at(l + 1, t) * fx) * (1 - fy) + (at(l, t + 1) * (1 - fx) + at(l + 1, t + 1) * fx) * fy;
      }
    }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } });
}

const cassette = join(APP, "..", "Images", "Shop", "11-night-shift-cassette", "main.png");
if (existsSync(cassette))
  for (const [name, corners, w, h] of [
    ["ost-front", [[566, 165], [1021, 185], [1021, 836], [566, 870]], 640, 1010],
    ["ost-spine", [[492, 172], [541, 166], [541, 870], [492, 862]], 160, 1010],
  ])
    await (await straighten(cassette, corners, w, h)).webp({ quality: 88, effort: 6 }).toFile(join(OUT, `${name}.webp`));
