#!/usr/bin/env node
/**
 * Fabric textures for the apparel wall: public/textures/apparel/
 *   {tee,hoodie}-{offwhite,black}-{front,back}.webp
 *
 * The garments (scripts/blender/garment.py, hoodie_obj.py) are UV-mapped
 * flat: the texture spans a box across the panel, neck at the top, and the
 * back is mirrored so its print reads from behind.
 * Each texture is the fabric colour with the Desktop Culture prints laid
 * out in metres on that pattern: the framed mark on the front, the
 * "technical drawing" on the back.
 *
 * Usage: node scripts/build-apparel-textures.mjs
 */
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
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
    x0: -0.2103,
    x1: 0.1998,
    height: 0.5998,
    atlas: join(SOURCES, "Hoodie_OBJ", "[OBJ] Female_Fitted_Hoodie_Hanging_on_Hanger", "Hoodie_on_a_Hanger_Diffuse.png"),
    wood: { left: 0.0533, right: 0.9921, top: 0.0062, bottom: 0.0498, size: [1024, 48] },
  },
};
const COLORS = {
  offwhite: { fabric: "#e4dfd4", ink: "#131416", logo: "black" },
  // Light ink is kept under white: under the spot it would bloom.
  black: { fabric: "#2a2b2f", ink: "#cfcbc2", logo: "white", dim: 0.84 },
};

const logo = (tone) => readFileSync(join(APP, "public", "logo", `framed-${tone}.svg`));
const LOGO_ASPECT = 1247.1591 / 340;

/**
 * The prints are redrawn here after the shop's product photos (public/shop/
 * tee-*.jpg, shop/p/desktop-hoodie-*.jpg), which are too small to lift the
 * art from: the framed mark over a pixel desktop computer on the tee's
 * chest, the mark with "DESKTOP CULTURE" on the hoodie's, and the exploded
 * computer (the "technical drawing") on the backs.
 */

/** A pixel desktop computer: CRT, base unit and keyboard. */
function computer(ink, fabric, w) {
  const W = 48;
  const H = 46;
  const on = new Set();
  const dot = (x, y, v = true) => (v ? on.add(`${x},${y}`) : on.delete(`${x},${y}`));
  const fill = (x0, y0, x1, y1, v = true) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) dot(x, y, v);
  };
  const frame = (x0, y0, x1, y1) => {
    fill(x0, y0, x1, y0);
    fill(x0, y1, x1, y1);
    fill(x0, y0, x0, y1);
    fill(x1, y0, x1, y1);
  };
  // Monitor: rounded shell, dark screen with a dithered glare.
  frame(8, 1, 39, 25);
  for (const [x, y] of [[8, 1], [39, 1], [8, 25], [39, 25]]) dot(x, y, false);
  fill(12, 4, 35, 20);
  for (const [x, y] of [[12, 4], [35, 4], [12, 20], [35, 20]]) dot(x, y, false);
  for (let y = 5; y <= 12; y++) for (let x = 13; x <= 21 - (y - 5); x++) if ((x + y) % 2 === 0) dot(x, y, false);
  for (let y = 13; y <= 19; y++) for (let x = 26 + (19 - y); x <= 34; x++) if ((x + y) % 3 === 0) dot(x, y, false);
  fill(12, 23, 15, 23);
  dot(34, 23);
  dot(36, 23);
  // Neck and base unit with its drive slot.
  fill(19, 26, 28, 27);
  frame(4, 28, 43, 35);
  fill(28, 31, 39, 31);
  fill(7, 31, 9, 32);
  fill(12, 33, 22, 33);
  // Keyboard.
  frame(2, 38, 45, 44);
  for (let y = 40; y <= 42; y++) for (let x = 4; x <= 43; x++) if ((x + y) % 2 === 0) dot(x, y);
  fill(14, 42, 33, 42);
  const cells = [...on].map((k) => k.split(",")).map(([x, y]) => `<rect x="${x}" y="${y}" width="1.03" height="1.03"/>`);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round((w * H) / W)}" viewBox="0 0 ${W} ${H}"><g fill="${ink}">${cells.join("")}</g></svg>`,
  );
}
const COMPUTER_ASPECT = 46 / 48;

/** The back print: a desktop computer taken apart, drawn as an exploded isometric view. */
function drawing(ink, fabric, w) {
  const S = 1; // one unit
  const cx = 200;
  const iso = (x, y, z) => [cx + (x - y) * 0.866 * S, 250 + (x + y) * 0.5 * S - z * S];
  const pts = (list) => list.map((p) => iso(...p).map((n) => n.toFixed(1)).join(",")).join(" ");
  const poly = (list, extra = "") => `<polygon points="${pts(list)}" ${extra}/>`;
  const seg = (a, b, extra = "") => {
    const [x1, y1] = iso(...a);
    const [x2, y2] = iso(...b);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" ${extra}/>`;
  };
  /** A box from (x0,y0,z0), sized (a,b,h): its three visible faces. */
  const box = (x0, y0, z0, a, b, h) =>
    poly([[x0, y0, z0 + h], [x0 + a, y0, z0 + h], [x0 + a, y0 + b, z0 + h], [x0, y0 + b, z0 + h]]) +
    poly([[x0, y0 + b, z0 + h], [x0 + a, y0 + b, z0 + h], [x0 + a, y0 + b, z0], [x0, y0 + b, z0]]) +
    poly([[x0 + a, y0, z0 + h], [x0 + a, y0 + b, z0 + h], [x0 + a, y0 + b, z0], [x0 + a, y0, z0]]);
  const H = 70; // half the footprint
  const parts = [];
  // Case: an open tray with a drive slot on its front.
  parts.push(box(-H, -H, -150, 2 * H, 2 * H, 34));
  parts.push(poly([[-H + 8, -H + 8, -116], [H - 8, -H + 8, -116], [H - 8, H - 8, -116], [-H + 8, H - 8, -116]], 'stroke-width="1.6"'));
  parts.push(seg([-H + 16, H, -130], [-10, H, -130], 'stroke-width="3.2"'));
  parts.push(seg([H, H - 20, -128], [H, H - 44, -128], 'stroke-width="3.2"'));
  // Two boards, each a thin slab with its chips.
  for (const [z, chips] of [
    [-78, [[-46, -40, 34, 26], [4, -44, 40, 18], [-40, 6, 22, 40], [0, -4, 46, 44]]],
    [-22, [[-48, -46, 50, 30], [18, -40, 26, 26], [-44, 2, 30, 20], [-2, 10, 44, 32], [-44, 32, 30, 14]]],
  ]) {
    parts.push(box(-H + 6, -H + 6, z, 2 * H - 12, 2 * H - 12, 5));
    for (const [x, y, a, b] of chips) parts.push(box(x, y, z + 5, a, b, 6).replaceAll("<polygon", '<polygon stroke-width="1.5"'));
  }
  // Monitor: a box with its screen set into the front, on a short neck.
  parts.push(box(-22, -22, 30, 44, 44, 10));
  parts.push(box(-56, -52, 40, 112, 104, 96));
  parts.push(poly([[-44, 52, 126], [44, 52, 126], [44, 52, 56], [-44, 52, 56]], `fill="${ink}" fill-opacity="0.14"`));
  parts.push(seg([-44, 52, 48], [-20, 52, 48], 'stroke-width="3"'));
  // Assembly lines at the corners, with their screws above.
  const guides = [];
  for (const [x, y] of [[-H, H], [H, H], [H, -H], [-H, -H]]) {
    guides.push(seg([x, y, -116], [x, y, 150], 'stroke-width="1.5" stroke-dasharray="7 6"'));
    const [sx, sy] = iso(x, y, 150);
    guides.push(`<path d="M${sx - 5} ${sy - 12}h10M${sx} ${sy - 12}v9" stroke-width="2.4"/>`);
  }
  const h = Math.round(w * DRAWING_ASPECT);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="30 10 340 468">
  <g fill="none" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${guides.slice(4).join("")}</g>
  <g fill="${fabric}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${parts.join("")}</g>
  <g fill="none" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${guides.slice(0, 4).join("")}</g>
</svg>`);
}
const DRAWING_ASPECT = 468 / 340;

/** "DESKTOP CULTURE", letterspaced under the hoodie's mark. */
function tagline(ink, fabric, w) {
  const h = Math.round(w * 0.1);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 400 40">
  <text x="204" y="30" text-anchor="middle" font-family="JetBrains Mono, Menlo, Courier New, monospace" font-weight="700" font-size="27" letter-spacing="8.5" fill="${ink}">DESKTOP CULTURE</text>
</svg>`);
}

const ART = {
  computer: { draw: computer, aspect: COMPUTER_ASPECT },
  drawing: { draw: drawing, aspect: DRAWING_ASPECT },
  tagline: { draw: tagline, aspect: 0.1 },
};

/** Layout per garment and side: prints as { art, x (centre, m to the viewer's right of the hook), top (m below the panel's top), width (m) }. */
const PRINTS = {
  tee: {
    front: [
      { art: "logo", x: 0, top: 0.165, width: 0.27 },
      { art: "computer", x: 0, top: 0.265, width: 0.25 },
    ],
    back: [{ art: "drawing", x: 0, top: 0.11, width: 0.29 }],
  },
  hoodie: {
    front: [
      // Below the ends of the drawstrings, which hang down the middle.
      { art: "logo", x: 0, top: 0.235, width: 0.17 },
      { art: "tagline", x: 0, top: 0.288, width: 0.17 },
    ],
    back: [{ art: "drawing", x: 0, top: 0.19, width: 0.24 }],
  },
};

mkdirSync(OUT, { recursive: true });
for (const [kind, box] of Object.entries(KINDS)) {
  const mx = SIZE / (box.x1 - box.x0); // px per metre across
  const my = SIZE / box.height; // px per metre down
  for (const [color, c] of Object.entries(COLORS)) {
    for (const side of ["front", "back"]) {
      const layers = [];
      for (const p of PRINTS[kind][side]) {
        const w = Math.round(p.width * mx);
        const aspect = p.art === "logo" ? 1 / LOGO_ASPECT : ART[p.art].aspect;
        const h = Math.round(p.width * aspect * my);
        const src = p.art === "logo" ? logo(c.logo) : ART[p.art].draw(c.ink, c.fabric, w);
        let art = sharp(src, { density: 300 }).resize(w, h, { fit: "fill" });
        if (p.art === "logo" && c.dim) art = art.modulate({ brightness: c.dim });
        const input = await art.png().toBuffer();
        layers.push({ input, left: Math.round(((side === "front" ? -box.x0 : box.x1) + p.x) * mx - w / 2), top: Math.round(p.top * my) });
      }
      // Knit: a faint grain so the cloth is not a flat fill.
      const grain = Buffer.alloc(SIZE * SIZE * 4);
      let seed = 7;
      for (let i = 0; i < SIZE * SIZE; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const v = seed >>> 24;
        grain[i * 4] = grain[i * 4 + 1] = grain[i * 4 + 2] = v > 127 ? 255 : 0;
        grain[i * 4 + 3] = Math.abs(v - 127) >> 5;
      }
      layers.push({ input: grain, raw: { width: SIZE, height: SIZE, channels: 4 } });
      const out = join(OUT, `${kind}-${color}-${side}.webp`);
      await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: c.fabric } })
        .composite(layers)
        .webp({ quality: 80 })
        .toFile(out);
      console.log(`${kind}-${color}-${side}.webp  ${(statSync(out).size / 1024).toFixed(0)} KB`);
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
