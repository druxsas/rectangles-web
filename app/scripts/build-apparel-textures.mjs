#!/usr/bin/env node
/**
 * Fabric textures for the apparel wall: public/textures/apparel/
 *   {desktop,arcade,vinyl,street}-{tee,hoodie}-{offwhite,black}-{front,back}.webp
 *   {tee,hoodie}-hanger.webp
 *   hoodie-detail.webp  normal map: ribs, seams, stitches, grain (scripts/blender/hoodie.py)
 *   hoodie-label.webp   the woven label on the waistband
 *
 * The garments (scripts/blender/garment_obj.py, hoodie.py) are UV-mapped flat: the
 * texture spans a box across the panel, neck at the top, and the back is
 * mirrored so its print reads from behind. Each texture is the fabric
 * colour with that collection's print laid on that pattern at its real
 * size.
 *
 * Usage: node scripts/build-apparel-textures.mjs
 */
import { existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(APP, "public", "textures", "apparel");
const SIZE = 2048;

/**
 * Per garment, from scripts/blender/garment_obj.py:
 *   box:  PRINT_BOX, the box the texture spans, metres from the hanger's
 *         hook across (x0..x1) and from the top of the panel down (height)
 *   wood: WOOD, the part of the source atlas the hanger's wood uses
 */
const SOURCES = join(APP, "..", "3D_Objects");
const KINDS = {
  tee: {
    x0: -0.3124,
    x1: 0.31,
    height: 0.715,
    atlas: join(SOURCES, "TShirt_OBJ", "[OBJ] Male_Crew_Neck_Hanging_on_Hanger_With_Tag", "T_Shirt_Diffuse_01.png"),
    wood: { left: 0.5102, right: 0.9898, top: 0.0404, bottom: 0.3431, size: [512, 320] },
  },
  hoodie: {
    x0: -0.2,
    x1: 0.2,
    height: 0.56,
    atlas: join(SOURCES, "Hoodie_OBJ", "[OBJ] Female_Fitted_Hoodie_Hanging_on_Hanger", "Hoodie_on_a_Hanger_Diffuse.png"),
    wood: { left: 0.0533, right: 0.9921, top: 0.0062, bottom: 0.0498, size: [1024, 48] },
  },
};
const COLORS = {
  offwhite: { fabric: "#e4dfd4" },
  // Light ink is kept under white: under the spot it would bloom.
  black: { fabric: "#2a2b2f", dim: 0.84 },
};

/**
 * The prints: the user's art in /Images/Apparel/<folder>/ (not in the repo),
 * one folder per collection, each with
 *   {tee,hoodie}-{front,back}.png        dark ink, for the off-white garment
 *   {tee,hoodie}-{front,back}-black.png  light ink, for the black one
 * as transparent PNGs drawn at 80 px per cm of cloth.
 */
const ART = join(APP, "..", "Images", "Apparel");
const COLLECTIONS = { desktop: "Desktop-Culture", arcade: "games", vinyl: "music", street: "skate" };
const PX_PER_M = 8000;

/** Where each print sits: metres down from the top of the panel (`top`), centred on the hook plus `x`. */
const PRINTS = {
  tee: { front: { x: 0, top: 0.165 }, back: { x: 0, top: 0.11 } },
  // The hoodie's chest print sits between the drawstrings; its back print below the hood.
  hoodie: { front: { x: 0, top: 0.155 }, back: { x: 0, top: 0.2 } },
};

mkdirSync(OUT, { recursive: true });
// Knit: a faint grain so the cloth is not a flat fill.
const grain = Buffer.alloc(SIZE * SIZE * 4);
let seed = 7;
for (let i = 0; i < SIZE * SIZE; i++) {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  const v = seed >>> 24;
  grain[i * 4] = grain[i * 4 + 1] = grain[i * 4 + 2] = v > 127 ? 255 : 0;
  grain[i * 4 + 3] = Math.abs(v - 127) >> 5;
}
for (const [collection, folder] of Object.entries(COLLECTIONS)) {
  for (const [kind, box] of Object.entries(KINDS)) {
    const mx = SIZE / (box.x1 - box.x0); // px per metre across
    const my = SIZE / box.height; // px per metre down
    for (const [color, c] of Object.entries(COLORS)) {
      for (const side of ["front", "back"]) {
        const src = join(ART, folder, `${kind}-${side}${color === "black" ? "-black" : ""}.png`);
        if (!existsSync(src)) {
          console.log(`missing ${src}`);
          continue;
        }
        const meta = await sharp(src).metadata();
        const p = PRINTS[kind][side];
        const w = Math.round((meta.width / PX_PER_M) * mx);
        const h = Math.round((meta.height / PX_PER_M) * my);
        let art = sharp(src).resize(w, h, { fit: "fill" });
        if (c.dim) art = art.modulate({ brightness: c.dim });
        const layers = [
          {
            input: await art.png().toBuffer(),
            // The back is mirrored on the garment, so its centre is measured from the other edge.
            left: Math.round(((side === "front" ? -box.x0 : box.x1) + p.x) * mx - w / 2),
            top: Math.round(p.top * my),
          },
          { input: grain, raw: { width: SIZE, height: SIZE, channels: 4 } },
        ];
        const out = join(OUT, `${collection}-${kind}-${color}-${side}.webp`);
        await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: c.fabric } })
          .composite(layers)
          .webp({ quality: 80 })
          .toFile(out);
        console.log(`${collection}-${kind}-${color}-${side}.webp  ${(statSync(out).size / 1024).toFixed(0)} KB`);
      }
    }
  }
}

// The hangers' wood: a crop of each source atlas (the hanger's UVs were
// stretched over it). The sources are not in the repo, so this step is
// skipped where they are missing.
for (const [kind, k] of Object.entries(KINDS)) {
  if (!existsSync(k.atlas)) continue;
  const { width, height } = await sharp(k.atlas).metadata();
  const out = join(OUT, `${kind}-hanger.webp`);
  await sharp(k.atlas)
    .extract({
      left: Math.round(k.wood.left * width),
      top: Math.round(k.wood.top * height),
      width: Math.round((k.wood.right - k.wood.left) * width),
      height: Math.round((k.wood.bottom - k.wood.top) * height),
    })
    .resize(k.wood.size[0], k.wood.size[1], { fit: "fill" })
    .flatten({ background: "#c99a66" })
    .webp({ quality: 88 })
    .toFile(out);
  console.log(`${kind}-hanger.webp  ${(statSync(out).size / 1024).toFixed(0)} KB`);
}

// The hoodie's relief, as hoodie.py leaves it next to the sources.
const relief = join(SOURCES, "Hoodie_OBJ", "hoodie-normal.png");
if (existsSync(relief)) {
  const out = join(OUT, "hoodie-detail.webp");
  await sharp(relief).removeAlpha().webp({ quality: 82, smartSubsample: true }).toFile(out);
  console.log(`hoodie-detail.webp  ${(statSync(out).size / 1024).toFixed(0)} KB`);
}

// The woven label: the brand's frame in white on cobalt, folded under a stitched top edge.
{
  const weave = Array.from({ length: 64 }, (_, i) => `<rect y="${i * 4}" width="256" height="1.4" fill="#000" opacity=".12"/>`).join("");
  const stitches = Array.from({ length: 16 }, (_, i) => `<rect x="${8 + i * 15.4}" y="17" width="9" height="3" rx="1.5" fill="#7d9bff"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#1238d6"/>${weave}${stitches}<rect x="62" y="98" width="132" height="66" fill="none" stroke="#fff" stroke-width="13"/></svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 85 }).toFile(join(OUT, "hoodie-label.webp"));
}
