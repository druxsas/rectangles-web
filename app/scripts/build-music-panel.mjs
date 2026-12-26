/**
 * The pictures of the music panel (src/scenes/store/MusicParts.tsx):
 *   public/textures/music/panel.webp        the print of its lightbox, 1.16 × 1.18 m,
 *       on the paper of the parts panel's (public/textures/skate-parts-wall.webp)
 *   public/textures/music/sessions-02.webp  the sleeve, straight from the product's photo
 *
 * Usage: node scripts/build-music-panel.mjs   (on a Mac: the lettering is DIN Condensed)
 */
import { existsSync, mkdirSync } from "node:fs";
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
  <path stroke-width="2.4" d="M700 40v36M700 ${H - 40}v-36M700 190v430M700 790v440M680 720h40M700 700v40M140 720h500M760 720h500"/></g>
  <text x="112" y="152" font-size="76" letter-spacing="4">RECTANGLE’S SESSIONS</text>
  <text x="1194" y="148" font-size="44" text-anchor="end" letter-spacing="3">01 — 04</text><rect x="1212" y="108" width="74" height="40" fill="#1a2ab4"/>
  <text x="112" y="${H - 86}" font-size="36" letter-spacing="4">RECTANGLE’S / RECORDS &amp; CARE</text><rect x="1116" y="${H - 102}" width="170" height="5" fill="#1a2ab4"/>
</svg>`);
await page.waitForTimeout(300);
await sharp(await page.screenshot()).resize({ width: 1024 }).removeAlpha().webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(join(OUT, "panel.webp"));
await browser.close();

const photo = join(APP, "..", "Images", "Shop", "05-sessions-vol-02", "main.png");
if (existsSync(photo)) await sharp(photo).extract({ left: 325, top: 128, width: 734, height: 766 }).resize(768, 768, { fit: "fill" }).removeAlpha().webp({ quality: 86, effort: 6 }).toFile(join(OUT, "sessions-02.webp"));
