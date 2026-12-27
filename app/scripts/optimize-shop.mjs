#!/usr/bin/env node
/**
 * Store product photos: /Images/Shop/<nn-slug>/{card,main}.png → public/shop/p/*.webp
 *
 *   card  712 × 446   listing card + cart thumbnail (shown at 356 × 223)
 *   main 1706 × 1026  product page (shown at 853 × 513), and two smaller cuts of it:
 *        1200 ×  722  "-1200": phones
 *         416 ×  250  "-thumb": the row of small ones under it, and the graphics to pick
 *
 * Every picture goes up at the size it is seen at, twice over for retina, and
 * no larger: whatever the file weighs, it takes width × height × 4 bytes of
 * the visitor's memory. lib/photo.ts picks the cut.
 *
 * More colourways are "main 2.png", "main 3.png"… in the same folder. Without a
 * card.png, the first main is cut to one. What had no photo of its own was made
 * from these by scripts/shop_photos.py. A "main retouched.png" goes before the
 * photo it was made from, for the card too.
 *
 * Usage: node scripts/optimize-shop.mjs
 */
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(APP, "..", "Images", "Shop");
const OUT = join(APP, "public", "shop", "p");

/** Source folder → product id (stores/checkout.ts). */
const FOLDERS = {
  "01-black-frame-deck": "black-frame-deck",
  "02-ivory-wheels-53mm": "ivory-wheels",
  "03-raw-silver-trucks": "raw-trucks",
  "04-classic-black-grip-tape": "classic-grip",
  "05-sessions-vol-02": "sessions-02",
  "06-framed-mark-slipmat": "framed-slipmat",
  "07-replacement-stylus": "needle-stylus",
  "08-record-crate": "record-crate",
  "09-ivory-controller-pad": "ivory-pad",
  "10-night-shift-poster": "night-shift-poster",
  "11-night-shift-cassette": "night-shift-ost",
  "12-cartridge-carry-case": "cartridge-case",
  "13-desktop-culture-hoodie": "desktop-hoodie",
  "14-old-hardware-sticker-pack": "old-hardware-stickers",
  "15-technical-drawing-mousepad": "technical-mousepad",
  "16-beige-box-keycap-set": "beige-keycaps",
  "17-arcade-culture-tee": "arcade-tee",
  "18-arcade-culture-hoodie": "arcade-hoodie",
  "19-vinyl-culture-tee": "vinyl-tee",
  "20-vinyl-culture-hoodie": "vinyl-hoodie",
  "21-street-culture-tee": "street-tee",
  "22-street-culture-hoodie": "street-hoodie",
  "23-desktop-culture-tee": "desktop-tee",
  "24-sessions-vol-01": "sessions-01",
  "25-night-shift-cartridge": "night-shift-cart",
  "26-rectangles-complete": "complete",
};
const SIZES = { card: [["", 712, 446]], main: [["", 1706, 1026], ["-1200", 1200, 722], ["-thumb", 416, 250]] };

mkdirSync(OUT, { recursive: true });
let total = 0;
/** Reads the original once and writes all its cuts. */
async function cut(src, name, cuts) {
  const original = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const raw = { width: original.info.width, height: original.info.height, channels: original.info.channels };
  for (const [suffix, w, h] of cuts) {
    const out = join(OUT, `${name}${suffix}.webp`);
    // 80: closer to the original than the JPG at 80 it took over from, and a quarter lighter.
    await sharp(original.data, { raw }).resize(w, h, { fit: "cover", kernel: "lanczos3" }).webp({ quality: 80, effort: 6, smartSubsample: true }).toFile(out);
    total += statSync(out).size;
    console.log(`${name}${suffix}.webp ${(statSync(out).size / 1024).toFixed(0)} KB`);
  }
}

const jobs = [];
for (const [folder, id] of Object.entries(FOLDERS)) {
  for (const [kind, cuts] of Object.entries(SIZES)) {
    for (let n = 1; n <= 13; n++) {
      const [suffix, tag] = n > 1 ? [` ${n}`, `-${n}`] : ["", ""];
      let src = join(SRC, folder, `${kind}${suffix}.png`);
      const retouched = join(SRC, folder, "main retouched.png");
      if (n === 1 && existsSync(retouched)) src = retouched;
      if (kind === "card" && n === 1 && !existsSync(src)) src = join(SRC, folder, "main.png");
      // The complete opens the "Build your setup" page, which draws its own picture: only its card is shown.
      if (kind === "main" && id === "complete") continue;
      if (existsSync(src)) jobs.push(() => cut(src, `${id}-${kind}${tag}`, cuts));
    }
  }
}
await Promise.all([1, 2, 3, 4].map(async () => { for (let job; (job = jobs.shift()); ) await job(); }));

// Two strips of the Desktop Culture tee, for the words under it: shown at up to 503 × 110.
for (const [n, file, top] of [[1, "main.png", 262], [2, "main 2.png", 560]]) {
  const out = join(APP, "public", "shop", `tee-detail-${n}.webp`);
  await sharp(join(SRC, "23-desktop-culture-tee", file)).extract({ left: 380, top, width: 1006, height: 220 }).webp({ quality: 80, effort: 6, smartSubsample: true }).toFile(out);
  total += statSync(out).size;
}

// The graphics to pick for a complete, cut from the layers of its picture (scripts/build-store-shots.mjs).
const DECKS = join(APP, "public", "shop", "setup", "graphic", "deck");
mkdirSync(join(DECKS, "thumb"), { recursive: true });
for (const file of readdirSync(DECKS).filter((f) => f.endsWith(".webp"))) {
  await sharp(join(DECKS, file)).resize({ width: 360 }).webp({ quality: 86, effort: 6 }).toFile(join(DECKS, "thumb", file));
  total += statSync(join(DECKS, "thumb", file)).size;
}
console.log(`total ${(total / 1048576).toFixed(2)} MB`);
