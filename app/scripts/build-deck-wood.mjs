#!/usr/bin/env node
/**
 * The "Natural Maple" deck: bare wood, no paint, grain running the length
 * of the board → public/textures/decks/13-natural-maple.webp (512×2048,
 * like the graphics from scripts/optimize-skate-arts.mjs). The same picture
 * is the top of every deck, under the grip tape (scenes/store/deckParts.ts).
 *
 * The grain is drawn, not photographed: stretched noise for the long
 * fibres, a slower one for the bands between growth rings, a fine one for
 * the pores.
 *
 * Usage: node scripts/build-deck-wood.mjs
 */
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "textures", "decks", "13-natural-maple.webp");
const W = 512;
const H = 2048;

/** A layer of noise stretched along the board, as `ink` at up to `strength` opacity. */
const layer = (id, fx, fy, octaves, seed, ink, strength, contrast) => `
  <filter id="${id}" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="${fx} ${fy}" numOctaves="${octaves}" seed="${seed}"/>
    <feColorMatrix type="matrix" values="0 0 0 0 ${ink[0]}  0 0 0 0 ${ink[1]}  0 0 0 0 ${ink[2]}  ${contrast} 0 0 0 ${-(contrast - 1) / 2 - 0.08}"/>
    <feComponentTransfer><feFuncA type="linear" slope="${strength}"/></feComponentTransfer>
  </filter>
  <rect width="${W}" height="${H}" filter="url(#${id})"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#d6b182"/>
  ${layer("bands", 0.012, 0.0006, 3, 4, [0.45, 0.27, 0.12], 0.55, 2.2)}
  ${layer("light", 0.02, 0.0009, 2, 11, [1, 0.9, 0.72], 0.4, 2.4)}
  ${layer("fibres", 0.09, 0.0018, 4, 23, [0.4, 0.23, 0.1], 0.5, 2.6)}
  ${layer("pores", 0.7, 0.012, 2, 37, [0.3, 0.17, 0.07], 0.3, 3)}
</svg>`;

await sharp(Buffer.from(svg)).webp({ quality: 86 }).toFile(OUT);
console.log(`13-natural-maple.webp  ${(statSync(OUT).size / 1024).toFixed(0)} KB`);
