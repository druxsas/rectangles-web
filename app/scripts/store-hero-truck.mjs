#!/usr/bin/env node
/**
 * The shop's own truck (src/scenes/store/truck.ts) out of the running site,
 * for the hero's set: node scripts/store-hero-truck.mjs FOLDER
 * Needs `pnpm dev` at localhost:3000.
 */
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => sessionStorage.setItem("rectangles:intro-done", "1"));
await page.goto("http://localhost:3000/?debug=1&quality=high#skate");
await page.locator(".scene-skeleton").waitFor({ state: "detached", timeout: 50000 });
await page.waitForTimeout(2500);
const { ink, parts } = await page.evaluate(() => {
  // A truck on its own has plate, hanger, bushings, fittings and prints side by side under one parent.
  const groups = {};
  window.__r3f.scene.traverse((o) => {
    if (o.isMesh && /^Truck_/.test(o.material?.name ?? "")) (groups[o.parent.uuid] ??= []).push(o);
  });
  const truck = Object.values(groups).find((l) => l.length === 5 && l.some((o) => o.material.name === "Truck_Print"));
  return {
    ink: truck.find((o) => o.material.name === "Truck_Print").material.map.image.toDataURL(),
    parts: truck.map((o) => {
      const g = o.geometry.toNonIndexed();
      const list = (name) => (g.getAttribute(name) ? [...g.getAttribute(name).array] : null);
      return { n: o.material.name, pos: list("position"), nor: list("normal"), uv: list("uv") };
    }),
  };
});
await browser.close();
writeFileSync(`${process.argv[2]}/truck.json`, JSON.stringify(parts));
writeFileSync(`${process.argv[2]}/ink.png`, Buffer.from(ink.split(",")[1], "base64"));
console.log(parts.map((p) => `${p.n} ${p.pos.length / 9}`).join("\n"));
