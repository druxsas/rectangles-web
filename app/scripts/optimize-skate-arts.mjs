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

mkdirSync(OUT, { recursive: true });
for (const file of readdirSync(SRC).filter((f) => /^\d\d-.*\.png$/.test(f))) {
  const src = join(SRC, file);
  const art = sharp(src).resize(W, Math.round((W * 3))).removeAlpha();
  const body = await art.toBuffer();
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
  await sharp(join(SRC, parts)).resize({ width: 1024 }).removeAlpha().webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(out);
  console.log(`${parts}  → ${Math.round(statSync(out).size / 1024)}K`);
}
