#!/usr/bin/env node
/**
 * Smaller copies of the 3D store's pictures for phones, in
 * public/textures/phone, and of the models that carry pictures inside, in
 * public/models/phone, and the list of all of them (src/canvas/phoneAssets.json)
 * that canvas/retryDownloads.ts swaps in. A picture takes its pixels × 4
 * bytes of graphics memory however small its file is: with the desktop's,
 * Safari closed the page on iPhones. Sizes are about what a phone's screen
 * can show of each.
 *
 * Usage: node scripts/optimize-phone-assets.mjs   (after changing any texture or model)
 */
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import draco3d from "draco3dgltf";
import sharp from "sharp";

/** Width for each, by the first pattern that matches. */
const WIDTHS = [
  [/^\/textures\/apparel\/.*-front\.webp$/, 1024], // the whole file comes in when the garment is on display (Apparel.tsx)
  [/^\/textures\/apparel\/hoodie-detail/, 1024],
  [/^\/textures\/decks\//, 384],
  [/^\/textures\/concrete_/, 512],
  [/^\/textures\/arcade\/.*-side/, 512],
  [/^\/textures\/arcade\//, 768],
  [/^\/textures\/stickers\//, 1448],
  [/^\/textures\/skate-wall/, 1280],
  [/^\/textures\/skate-parts-wall/, 768],
  [/^\/textures\/posters\/entrance/, 640],
  [/^\/textures\/music\/ost-shell/, 640],
  [/^\/textures\/music\/(sessions|panel|record|slipmat|ost-back)/, 768],
  [/^\/textures\/music\/label/, 512],
  [/^\/logo\/.*\.png$/, 1024],
];

const files = (dir) => readdirSync(join("public", dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? (f.name === "phone" ? [] : files(`${dir}/${f.name}`)) : [`${dir}/${f.name}`]));
rmSync("public/textures/phone", { recursive: true, force: true });
const made = {};
for (const path of [...files("/textures"), ...files("/logo")].sort()) {
  const width = WIDTHS.find(([rule]) => rule.test(path))?.[1];
  if (!width) continue;
  const picture = sharp(join("public", path));
  const { width: own } = await picture.metadata();
  if (own <= width) continue;
  const out = `/textures/phone${path.replace("/textures", "").replace(/\.\w+$/, ".webp")}`;
  mkdirSync(dirname(join("public", out)), { recursive: true });
  // Directions and roughness are data: less loss for those.
  const data = /nor|arm|detail|\/logo\//.test(path);
  await picture.resize({ width, kernel: "lanczos3" }).webp({ quality: data ? 90 : 84, effort: 6, smartSubsample: true }).toFile(join("public", out));
  made[path] = out;
}

/** Largest side of a picture inside a model. The face is what people look at. */
const MODEL = 512;
const FACE = 768;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "draco3d.decoder": await draco3d.createDecoderModule(), "draco3d.encoder": await draco3d.createEncoderModule() });
rmSync("public/models/phone", { recursive: true, force: true });
mkdirSync("public/models/phone", { recursive: true });
for (const file of readdirSync("public/models/opt").filter((f) => f.endsWith(".glb"))) {
  const doc = await io.read(`public/models/opt/${file}`);
  const edge = (t) => Math.max(...(t.getSize() ?? [0]));
  if (!doc.getRoot().listTextures().some((t) => edge(t) > MODEL)) continue;
  const faces = new Set(doc.getRoot().listMaterials().filter((m) => /skin/i.test(m.getName())).map((m) => m.getBaseColorTexture()));
  for (const t of doc.getRoot().listTextures()) {
    const most = faces.has(t) ? FACE : MODEL;
    if (edge(t) <= most) continue;
    t.setImage(await sharp(t.getImage()).resize({ width: most, height: most, fit: "inside", kernel: "lanczos3" }).webp({ quality: 85, effort: 6 }).toBuffer()).setMimeType("image/webp");
  }
  await io.write(`public/models/phone/${file}`, doc);
  made[`/models/opt/${file}`] = `/models/phone/${file}`;
}
writeFileSync("src/canvas/phoneAssets.json", `${JSON.stringify(made, null, 2)}\n`);
const total = (list) => Math.round(list.reduce((sum, f) => sum + statSync(join("public", f)).size, 0) / 1024);
console.log(`${Object.keys(made).length} files, ${total(Object.keys(made))} KB → ${total(Object.values(made))} KB`);
