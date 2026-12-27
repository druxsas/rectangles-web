"use client";

import "@/canvas/retryDownloads";
import { useEffect, useMemo } from "react";
import { CanvasTexture, ImageLoader, SRGBColorSpace } from "three";
import { FEATURED, useCheckout } from "@/stores/checkout";
import { COMPLETE_ID, mySetup, setupLayers, setupOf, useDeckViewer } from "@/stores/deckViewer";

/**
 * Idle picture on the counter iMac: a canvas rendering of the store home
 * (mockup /Storyboard/store-mockups/01-home.png) using the same product
 * images and catalog as the live store page. When the visitor clicks the
 * iMac, ImacStore swaps this for the real, interactive page.
 */

const W = 1280;
const H = 720;

const C = {
  paper: "#f4f3ef",
  card: "#fbfbf9",
  ink: "#17191b",
  line: "#d6d8d5",
  cobalt: "#165dfa",
} as const;

function fonts() {
  const css = getComputedStyle(document.documentElement);
  return {
    display: css.getPropertyValue("--font-family-display").trim() || "Anton, Impact, sans-serif",
    sans: css.getPropertyValue("--font-family-sans").trim() || "Inter, system-ui, sans-serif",
  };
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(src: string) {
  let image = imageCache.get(src);
  if (!image) {
    // three's loader rather than a bare Image: it retries (canvas/retryDownloads.ts).
    image = new ImageLoader().loadAsync(src);
    imageCache.set(src, image);
    image.catch(() => imageCache.delete(src));
  }
  return image;
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, x: number, y: number, w: number, h: number) {
  if (!img?.naturalWidth) return;
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}

/**
 * Layout boxes measured from the live StorePage home (offsets inside the
 * 1280×720 page). Keep in sync with components/store/StorePage.tsx so the
 * idle screen and the zoomed-in page look identical.
 */
const L = {
  bar: 48,
  strip: 26.5,
  logo: { x: 40, y: 90.5, h: 44 },
  nav: { x: 709, y: 99.8, items: [["Shop", 0], ["Games", 78.5], ["Skate", 172], ["Music", 254], ["Apparel", 340], ["Computing", 440]] as [string, number][] },
  h1: { x: 40, y: 155, size: 88, leading: 79.2, lines: ["FIND YOUR", "NEXT", "OBSESSION."] },
  sub: { x: 40, y: 409, leading: 24.3 },
  cta: { x: 40, y: 479, w: 268, h: 55 },
  hero: { x: 498, y: 154.5, w: 742, h: 379.5 },
  finds: { x: 40, y: 568, size: 52 },
  card: { y: 629, w: 287, gap: 18, imgH: 178, titleY: 820 },
};

/**
 * Draw text the way CSS lays out a line box: given the box top and its
 * line-height, the baseline sits at top + (lineHeight − (ascent+descent))/2
 * + ascent, using the font's own metrics. Engine-independent, unlike
 * textBaseline "top" (which shifted tall faces like Anton in some browsers).
 * `lineHeight` omitted = CSS "normal" (content area = ascent + descent).
 */
function textAt(ctx: CanvasRenderingContext2D, str: string, x: number, top: number, lineHeight?: number) {
  const m = ctx.measureText(str);
  const a = m.fontBoundingBoxAscent;
  const d = m.fontBoundingBoxDescent;
  const lh = lineHeight ?? a + d;
  ctx.fillText(str, x, top + (lh - (a + d)) / 2 + a);
}

function draw(ctx: CanvasRenderingContext2D, cartCount: number, imgs: Record<string, HTMLImageElement>) {
  const f = fonts();
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";

  // The bar: the way back, search and cart
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, W, L.bar);
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.font = `600 15px ${f.sans}`;
  textAt(ctx, "← Back to the space", 40, 0, L.bar);
  ctx.textAlign = "right";
  const cart = `Cart (${cartCount})`;
  textAt(ctx, cart, W - 40, 0, L.bar);
  ctx.textAlign = "left";
  const lens = W - 40 - ctx.measureText(cart).width - 8 - 24;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(lens - 1, 23, 6.5, 0, Math.PI * 2);
  ctx.moveTo(lens + 4, 28);
  ctx.lineTo(lens + 9, 33);
  ctx.stroke();

  // Demo strip
  ctx.fillStyle = "#e9e8e3";
  ctx.fillRect(0, L.bar, W, L.strip);
  ctx.fillStyle = C.ink;
  ctx.font = `700 11px ${f.sans}`;
  ctx.textAlign = "center";
  textAt(ctx, "DEMO STORE — NO REAL PAYMENTS", W / 2, L.bar, L.strip);
  ctx.textAlign = "left";

  // Header: official logo, nav
  if (imgs.logo) ctx.drawImage(imgs.logo, L.logo.x, L.logo.y, L.logo.h * (1715.1591 / 248), L.logo.h);
  ctx.font = `600 17px ${f.sans}`;
  for (const [label, dx] of L.nav.items) textAt(ctx, label, L.nav.x + dx, L.nav.y, 25.5);

  // On the shop window
  ctx.fillStyle = C.cobalt;
  ctx.fillRect(L.nav.x, L.nav.y + 30.5, 42.4, 4);
  ctx.fillStyle = C.ink;

  // Hero copy — same face, size, leading and line breaks as the live page
  ctx.font = `400 ${L.h1.size}px ${f.display}`;
  L.h1.lines.forEach((line, i) => textAt(ctx, line, L.h1.x, L.h1.y + i * L.h1.leading, L.h1.leading));
  ctx.font = `400 18px ${f.sans}`;
  textAt(ctx, "Boards, records, games and old machines.", L.sub.x, L.sub.y, L.sub.leading);
  textAt(ctx, "Same place. Your next find.", L.sub.x, L.sub.y + L.sub.leading, L.sub.leading);
  ctx.fillRect(L.cta.x, L.cta.y, L.cta.w, L.cta.h);
  ctx.fillStyle = "#fff";
  ctx.font = `600 18px ${f.sans}`;
  ctx.textAlign = "center";
  textAt(ctx, "Explore the collection", L.cta.x + L.cta.w / 2, L.cta.y, L.cta.h);
  ctx.textAlign = "left";

  // Hero image
  cover(ctx, imgs.hero, L.hero.x, L.hero.y, L.hero.w, L.hero.h);

  // Selected finds
  ctx.fillStyle = C.ink;
  ctx.font = `400 ${L.finds.size}px ${f.display}`;
  textAt(ctx, "SELECTED FINDS", L.finds.x, L.finds.y, L.finds.size * 0.9);

  // Product cards (top portion visible above the fold, like the live page)
  FEATURED.forEach((p, i) => {
    const x = 40 + i * (L.card.w + L.card.gap);
    ctx.fillStyle = C.card;
    ctx.fillRect(x, L.card.y, L.card.w, H - L.card.y);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, L.card.y + 0.5, L.card.w - 1, H - L.card.y);
    if (p.id === COMPLETE_ID && imgs.setup0) {
      // The visitor's own board, in layers (components/store/SetupPicture).
      const [bx, by, bw, bh] = [x + 1, L.card.y + 1, L.card.w - 2, L.card.imgH];
      cover(ctx, imgs.setup0, bx, by, bw, bh);
      for (const layer of [imgs.setup1, imgs.setup2, imgs.setup3]) {
        if (!layer) continue;
        const h = (bw * layer.naturalHeight) / layer.naturalWidth;
        ctx.drawImage(layer, bx, by + (bh - h) / 2, bw, h);
      }
      ctx.font = `700 11px ${f.sans}`;
      ctx.fillStyle = C.cobalt;
      ctx.fillRect(bx + 10, by + 10, ctx.measureText("Your setup").width + 16, 20);
      ctx.fillStyle = "#fff";
      textAt(ctx, "Your setup", bx + 18, by + 10, 20);
    } else cover(ctx, imgs[p.id], x + 1, L.card.y + 1, L.card.w - 2, L.card.imgH);
    ctx.fillStyle = C.ink;
    ctx.font = `600 17px ${f.sans}`;
    textAt(ctx, p.shortTitle, x + 15, L.card.titleY, 26);
  });
}

/** Make sure the exact faces the canvas uses are loaded (fonts.ready alone isn't enough). */
function loadFaces() {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  const f = fonts();
  return Promise.all(
    [`400 88px ${f.display}`, `400 18px ${f.sans}`, `600 17px ${f.sans}`, `700 11px ${f.sans}`].map((spec) =>
      document.fonts.load(spec).catch(() => []),
    ),
  ).then(() => document.fonts.ready);
}

function repaint(
  texture: CanvasTexture,
  ctx: CanvasRenderingContext2D,
  cartCount: number,
  imgs: Record<string, HTMLImageElement>,
) {
  draw(ctx, cartCount, imgs);
  texture.needsUpdate = true;
}

export function useShopScreenTexture() {
  const cartCount = useCheckout((s) => s.cart.reduce((n, c) => n + c.qty, 0));

  const built = useDeckViewer(mySetup);

  const { texture, ctx } = useMemo(() => {
    // Kept in plain memory (willReadFrequently), not on the graphics card: an
    // iPhone short of it empties such canvases, and the screen came out black.
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return { texture: t, ctx: canvas.getContext("2d", { willReadFrequently: true })! };
  }, []);

  useEffect(() => {
    let alive = true;
    const sources: [string, string][] = [["hero", "/shop/hero-1200.webp"], ["logo", "/logo/horizontal-black.png"], ...FEATURED.map((p) => [p.id, p.image ?? ""] as [string, string])];
    if (built) setupLayers(setupOf(built.graphic, built)).forEach((src, i) => sources.push([`setup${i}`, src]));
    // The page at once, and each picture as it comes: one that is late or
    // lost leaves its own gap, not a black screen.
    const here: Record<string, HTMLImageElement> = {};
    let queued = false;
    const paint = () => {
      if (queued || !alive) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (alive) repaint(texture, ctx, cartCount, here);
      });
    };
    paint();
    for (const [k, src] of sources) loadImage(src).then((img) => { here[k] = img; paint(); }, () => {});
    loadFaces().then(paint);
    return () => {
      alive = false;
    };
  }, [ctx, texture, cartCount, built]);

  return texture;
}
