#!/usr/bin/env node
/**
 * Deck-bottom graphics: /Images/Skate_Arts/*.png (1:3) → public/textures/decks/*.webp
 *
 * The deck bottom's UV strip is ~1:3.9 (deck + kicktails). Arts are scaled
 * to the deck width without cropping, and the ends are extended with each
 * art's own edge colour, giving a 512×2048 texture.
 *
 * Also converts the lightbox backdrop behind the wall decks
 * (rectangles-skate-wall-*[-vN].png, highest version wins; 4140×2940 = 2.76 × 1.96 m) into
 * public/textures/skate-wall.webp at 2048 px wide.
 *
 * Usage: node scripts/optimize-skate-arts.mjs
 */
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(APP, "..", "Images", "Skate_Arts");
const OUT = join(APP, "public", "textures", "decks");
const W = 512;
const H = 2048;
/**
 * What runs along a deck reads from tail to nose, and what runs across it reads
 * with the deck standing. These were drawn to read from the nose down: turned
 * round.
 */
const TURNED = ["01-classic-ivory", "02-classic-outline", "06-nested-frames", "07-split-field", "08-blue-label", "10-archive-stripes", "12-halftone-concrete"];
/** Of those, the ones with a blue tag that reads across: it stays upright. */
const TAGGED = ["08-blue-label", "10-archive-stripes"];

/** The blue tag of a graphic turned round in its place. */
async function turnTag(picture) {
  const { data, info } = await sharp(picture).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let [x0, y0, x1, y1] = [info.width, info.height, 0, 0];
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 3;
      if (data[i + 2] - data[i] < 110) continue;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  const tag = await sharp(picture).extract(box).rotate(180).png().toBuffer();
  return sharp(picture).composite([{ input: tag, left: box.left, top: box.top }]).png().toBuffer();
}

mkdirSync(OUT, { recursive: true });
for (const file of readdirSync(SRC).filter((f) => /^\d\d-.*\.png$/.test(f))) {
  const src = join(SRC, file);
  const name = file.replace(/\.png$/, "");
  const drawn = TAGGED.includes(name) ? await turnTag(src) : src;
  const body = await sharp(drawn).rotate(TURNED.includes(name) ? 180 : 0).resize(W, Math.round(W * 3)).removeAlpha().png().toBuffer();
  const h = (await sharp(body).metadata()).height;
  const edge = async (top) => {
    const { dominant } = await sharp(body).extract({ left: 0, top: top ? 0 : h - 24, width: W, height: 24 }).stats();
    return dominant;
  };
  const [topC, botC] = [await edge(true), await edge(false)];
  const pad = (H - h) / 2;
  const out = join(OUT, file.replace(/\.png$/, ".webp"));
  await sharp({ create: { width: W, height: H, channels: 3, background: topC } })
    .composite([
      { input: { create: { width: W, height: Math.ceil(pad), channels: 3, background: botC } }, top: H - Math.ceil(pad), left: 0 },
      { input: body, top: Math.floor(pad), left: 0 },
    ])
    .webp({ quality: 84, effort: 6 })
    .toFile(out);
  console.log(`${file}  ${Math.round(statSync(src).size / 1024)}K → ${Math.round(statSync(out).size / 1024)}K`);
}

// Lightbox backdrop behind the wall decks.
// Several versions may sit side by side (…-v2.png, …-v3.png); the highest wins.
const version = (f) => Number(f.match(/-v(\d+)\.png$/)?.[1] ?? 1);
const wall = readdirSync(SRC)
  .filter((f) => /^rectangles-skate-wall-.*\.png$/.test(f))
  .sort((x, y) => version(y) - version(x))[0];
if (wall) {
  const src = join(SRC, wall);
  const out = join(APP, "public", "textures", "skate-wall.webp");
  await sharp(src).resize({ width: 2048 }).removeAlpha().webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(out);
  console.log(`${wall}  ${Math.round(statSync(src).size / 1024)}K → ${Math.round(statSync(out).size / 1024)}K`);
}

// Lightbox backdrop behind the parts panel (1740 × 2940 = 1.16 × 1.96 m), same rule for versions.
const parts = readdirSync(SRC)
  .filter((f) => /^rectangles-skate-parts-1740x2940(-v\d+)?\.png$/.test(f))
  .sort((x, y) => version(y) - version(x))[0];
if (parts) {
  const out = join(APP, "public", "textures", "skate-parts-wall.webp");
  // The artwork parts two hanging pieces down the middle; the rack of decks needs that rule between it and the grip.
  const sheet = await sharp(join(SRC, parts)).resize({ width: 1024 }).removeAlpha().png().toBuffer();
  const strip = { left: 500, top: 140, width: 24, height: 812 };
  const [rule, clean] = await Promise.all([strip, { ...strip, left: 470 }].map((at) => sharp(sheet).extract(at).png().toBuffer()));
  await sharp(sheet).composite([{ input: clean, left: strip.left, top: strip.top }, { input: rule, left: 749, top: strip.top }]).webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(out);
  console.log(`${parts}  → ${Math.round(statSync(out).size / 1024)}K`);
}
