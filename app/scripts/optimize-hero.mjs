#!/usr/bin/env node
/** The hero's shots (scripts/store-hero.sh) as the site serves them: twice as many pixels as the largest they are shown. */
import { statSync } from "node:fs";
import sharp from "sharp";

const OUT = "public/shop";
for (const [shot, file, width] of [["wide", "hero-wide", 2160], ["mid", "hero", 1840], ["mid", "hero-1200", 1200], ["near", "hero-near", 1500], ["tall", "hero-tall", 1200]]) {
  const to = `${OUT}/${file}.webp`;
  await sharp(`${process.argv[2]}/${shot}.png`).resize({ width, kernel: "lanczos3" }).toColourspace("srgb").webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(to);
  console.log(to, `${Math.round(statSync(to).size / 1024)} KB`);
}
