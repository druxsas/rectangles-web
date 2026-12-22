import { PAL, W, gradient, hash, rect, shade, surface, text, type Ctx } from "@/games/engine";

/**
 * NIGHT DRIVE's drawing: the cars, what stands by the road and the two
 * skies. Everything is painted once onto a small surface and then scaled
 * with the distance, the way sprite-scaling arcade boards did it.
 */

type Sprite = HTMLCanvasElement;
function sprite(w: number, h: number, paint: (c: Ctx) => void): Sprite {
  const c = surface(w, h)();
  paint(c);
  return c.canvas;
}

/** `s` standing on (cx, bottom), `h` pixels tall, cut where a crest at `clip` hides it. */
export function drawSprite(ctx: Ctx, s: Sprite, cx: number, bottom: number, h: number, clip: number, flip = false) {
  const w = (h * s.width) / s.height;
  const seen = Math.min(h, clip - (bottom - h));
  if (seen <= 0 || h < 2 || cx + w / 2 < 0 || cx - w / 2 > W) return;
  const y = Math.round(bottom - h);
  const part = (s.height * seen) / h;
  if (flip) {
    ctx.save();
    ctx.translate(Math.round(cx), 0);
    ctx.scale(-1, 1);
    ctx.drawImage(s, 0, 0, s.width, part, Math.round(-w / 2), y, Math.max(1, Math.round(w)), Math.round(seen));
    ctx.restore();
  } else ctx.drawImage(s, 0, 0, s.width, part, Math.round(cx - w / 2), y, Math.max(1, Math.round(w)), Math.round(seen));
}

// ----------------------------------------------------------------
// Cars
// ----------------------------------------------------------------
const cars = new Map<string, Sprite>();
export function carSprite(color: string, lean: -1 | 0 | 1, brake: boolean, player: boolean) {
  const key = `${color}${lean}${brake}${player}`;
  let made = cars.get(key);
  if (!made) {
    made = sprite(56, 34, (c) => {
      rect(c, 3, 31, 50, 3, "rgba(0,0,0,0.55)");
      for (const x of [3, 42]) {
        rect(c, x, 20, 11, 13, "#06070b");
        rect(c, x + 2, 22, 7, 1, "#23262f");
        rect(c, x + 2, 26, 7, 1, "#23262f");
      }
      // Cabin, leaning into the corner
      for (let y = 2; y < 15; y++) {
        const w = 24 + (y - 2) * 1.5;
        const ox = 28 + lean * 3 * (1 - (y - 2) / 13);
        rect(c, ox - w / 2 - 1, y, w + 2, 1, "#06070b");
        rect(c, ox - w / 2, y, w, 1, shade(color, y < 4 ? 1.2 : 0.85));
        if (y > 4 && y < 13) {
          rect(c, ox - w / 2 + 3, y, w - 6, 1, y < 8 ? "#2b3a63" : "#121a33");
          rect(c, ox - w / 2 + 7 + (13 - y) * 0.7, y, 4, 1, "#5f79b8");
        }
      }
      // Body
      rect(c, 1, 14, 54, 12, "#06070b");
      rect(c, 2, 15, 52, 9, color);
      rect(c, 3, 14, 50, 2, shade(color, 1.35));
      rect(c, 2, 22, 52, 3, shade(color, 0.62));
      if (player) for (const x of [24, 30]) rect(c, x, 14, 3, 5, PAL.ivory);
      // Bumper, diffuser and exhausts
      rect(c, 6, 25, 44, 5, "#14161d");
      for (let x = 20; x < 37; x += 4) rect(c, x, 26, 1, 4, "#2f3340");
      for (const x of [14, 37]) {
        rect(c, x, 26, 5, 4, "#8e9196");
        rect(c, x + 1, 27, 3, 2, "#06070b");
      }
      // Lights and plate
      for (const x of [4, 40]) {
        rect(c, x, 17, 12, 5, "#3a0b10");
        rect(c, x + 1, 18, 10, 3, brake ? "#ff4b3e" : "#b3202a");
        rect(c, x + 2, 18, 8, 1, brake ? "#ffd9d0" : "#ff6a5e");
      }
      rect(c, 22, 19, 12, 5, "#d9d6cd");
      rect(c, 24, 21, 8, 1, "#3c404d");
      // Spoiler
      rect(c, 9, 11, 3, 4, "#06070b");
      rect(c, 44, 11, 3, 4, "#06070b");
      rect(c, 2, 8, 52, 4, "#06070b");
      rect(c, 3, 9, 50, 2, shade(color, 0.9));
      rect(c, 3, 9, 50, 1, shade(color, 1.4));
    });
    cars.set(key, made);
  }
  return made;
}

// ----------------------------------------------------------------
// By the road
// ----------------------------------------------------------------
function tower(seed: number, w: number, h: number, wall: string) {
  return sprite(w, h, (c) => {
    rect(c, 0, 0, w, h, wall);
    rect(c, 0, 0, 2, h, shade(wall, 1.3));
    rect(c, w - 4, 0, 4, h, shade(wall, 0.65));
    rect(c, 0, 0, w, 2, shade(wall, 1.45));
    for (let y = 6; y < h - 14; y += 7)
      for (let x = 5; x < w - 7; x += 7) {
        const r = hash(seed + x * 3 + y * 17);
        rect(c, x, y, 4, 4, r > 0.62 ? (r > 0.92 ? "#3f7dff" : "#f0c987") : shade(wall, 0.55));
      }
    // Shop front at street level
    rect(c, 3, h - 11, w - 7, 11, "#06070b");
    rect(c, 5, h - 9, w - 11, 7, seed % 2 ? "#ffbc7a" : "#7fb0ff");
    rect(c, 3, h - 14, w - 7, 3, seed % 2 ? PAL.red : PAL.cobalt);
  });
}

type PropName = "lamp" | "rail" | "chevron" | "board" | "arch" | "tower1" | "tower2" | "tower3" | "tree" | "palm" | "house" | "bush";
let made: Record<PropName, Sprite> | null = null;
export function props() {
  made ??= {
    // The lamp hangs over the road, which is to its right.
    lamp: sprite(40, 76, (c) => {
      c.fillStyle = "rgba(255,188,122,0.16)";
      c.beginPath();
      c.arc(28, 8, 11, 0, Math.PI * 2);
      c.fill();
      rect(c, 11, 6, 2, 70, "#454b60");
      rect(c, 13, 6, 1, 70, "#20232f");
      rect(c, 9, 70, 6, 6, "#20232f");
      rect(c, 12, 4, 18, 2, "#454b60");
      rect(c, 23, 6, 10, 3, "#ffe7c4");
      rect(c, 24, 9, 8, 1, PAL.warm);
    }),
    rail: sprite(40, 18, (c) => {
      rect(c, 0, 2, 40, 6, "#8e94a8");
      rect(c, 0, 2, 40, 1, "#d9dcea");
      rect(c, 0, 5, 40, 1, "#5a6078");
      rect(c, 17, 8, 5, 10, "#4a4f63");
    }),
    // Points left; flipped for a corner the other way.
    chevron: sprite(30, 26, (c) => {
      rect(c, 5, 16, 2, 10, "#454b60");
      rect(c, 23, 16, 2, 10, "#454b60");
      rect(c, 0, 0, 30, 18, "#06070b");
      rect(c, 1, 1, 28, 16, "#f0c541");
      for (const ox of [5, 13, 21]) for (let i = 0; i < 6; i++) for (const m of [-1, 1]) rect(c, ox + i - 2, 8 + m * i, 3, m > 0 ? 2 : 1, "#0d0e10");
    }),
    board: sprite(84, 62, (c) => {
      rect(c, 14, 34, 4, 28, "#2f3340");
      rect(c, 66, 34, 4, 28, "#2f3340");
      rect(c, 0, 0, 84, 36, "#06070b");
      rect(c, 2, 2, 80, 32, PAL.cobaltDark);
      rect(c, 2, 24, 80, 10, PAL.cobalt);
      text(c, "RECTANGLE'S", 42, 7, PAL.ivory, 1, 0.5);
      rect(c, 31, 17, 22, 4, PAL.ivory);
      rect(c, 32, 18, 20, 2, PAL.cobaltDark);
      text(c, "OPEN LATE", 42, 26, PAL.ivory, 1, 0.5);
      for (const x of [14, 40, 66]) rect(c, x, 0, 4, 1, "#ffe7c4");
    }),
    arch: sprite(190, 78, (c) => {
      for (const x of [2, 182]) {
        rect(c, x, 8, 6, 70, "#454b60");
        rect(c, x + 4, 8, 2, 70, "#20232f");
      }
      rect(c, 0, 0, 190, 22, "#06070b");
      rect(c, 2, 2, 186, 18, PAL.cobalt);
      for (let i = 0; i < 24; i++) for (const y of [2, 17]) rect(c, 2 + i * 8 + (y > 2 ? 4 : 0), y, 4, 3, PAL.ivory);
      text(c, "NIGHT DRIVE", 95, 8, PAL.ivory, 1, 0.5);
    }),
    tower1: tower(3, 48, 116, "#1c2140"),
    tower2: tower(8, 60, 84, "#2a2240"),
    tower3: tower(15, 40, 148, "#151a36"),
    tree: sprite(40, 52, (c) => {
      rect(c, 18, 36, 5, 16, "#2a1d18");
      for (let i = 0; i < 70; i++) {
        const [a, r] = [hash(i) * Math.PI * 2, Math.sqrt(hash(i + 90)) * 16];
        const [x, y] = [20 + Math.cos(a) * r, 20 + Math.sin(a) * r];
        rect(c, x - 3, y - 3, 7, 6, y < 14 ? "#2f6a4a" : y < 24 ? "#1f4c37" : "#143326");
      }
    }),
    palm: sprite(52, 76, (c) => {
      for (let y = 18; y < 76; y++) rect(c, 25 + Math.sin(y / 26) * 4, y, 4, 1, y % 5 ? "#4a3040" : "#2f1d2c");
      for (let k = 0; k < 8; k++) {
        const a = -Math.PI * (0.02 + (k / 7) * 0.96);
        for (let i = 0; i < 23; i++) {
          const x = 28 + Math.cos(a) * i;
          const y = 18 + Math.sin(a) * i * 0.7 + (i * i) / 26;
          rect(c, x - 1, y, 3, i > 17 ? 2 : 4, k % 2 ? "#1c3f45" : "#2b5f5a");
        }
      }
      rect(c, 25, 17, 6, 4, "#6b3f3a");
    }),
    house: sprite(72, 46, (c) => {
      rect(c, 4, 16, 64, 30, "#c9a7a0");
      rect(c, 58, 16, 10, 30, "#8d6b78");
      for (let i = 0; i < 12; i++) rect(c, 24 - i * 2.2, 4 + i, 24 + i * 4.4, 1, i % 3 ? "#7a2f3e" : "#5b2032");
      for (const x of [10, 26, 42]) {
        rect(c, x, 22, 10, 10, "#3a2150");
        rect(c, x + 1, 23, 8, 8, "#ffd99a");
        rect(c, x + 5, 23, 1, 8, "#3a2150");
      }
      rect(c, 27, 35, 9, 11, "#3a2150");
      rect(c, 0, 44, 72, 2, "#4a2f46");
    }),
    bush: sprite(34, 16, (c) => {
      for (let i = 0; i < 26; i++) rect(c, 2 + hash(i) * 26, 4 + hash(i + 40) * 8, 6, 5, hash(i + 80) > 0.5 ? "#2b5f4a" : "#1c4038");
    }),
  };
  return made;
}

// ----------------------------------------------------------------
// The two settings
// ----------------------------------------------------------------
export type Theme = {
  /** [dark band, light band] */
  ground: [string, string];
  road: [string, string];
  kerb: [string, string];
  lit: string;
  sea?: [string, string];
  glint: string;
  fog: string;
  dust: string;
  /** What stands by the road, and how tall (world units). */
  props: [PropName, number][];
  sky: () => Ctx;
  paintSky: (c: Ctx, h: number) => void;
  far: () => Ctx;
  paintFar: (c: Ctx) => void;
};
const SKY = 112;
const FAR = 54;

export const THEMES: Theme[] = [
  {
    ground: ["#10131f", "#151928"],
    road: ["#343845", "#3b3f4e"],
    kerb: [PAL.ivory, PAL.cobalt],
    lit: "#565a68",
    glint: "#7fb0ff",
    fog: "#2a3270",
    dust: "#5a5f74",
    props: [["tower1", 4600], ["tower2", 3500], ["tower3", 5800], ["tree", 1500], ["tree", 1300], ["tower2", 3900]],
    sky: surface(W, SKY),
    paintSky(c) {
      gradient(c, 0, SKY, ["#04050d", "#090c20", "#121a42", "#263078", "#4a4a9c"]);
      for (let i = 0; i < 60; i++) rect(c, hash(i) * W, hash(i + 40) * 84, 1, 1, hash(i + 4) > 0.75 ? "#ffffff" : "#7a86c8");
      for (const [r, color] of [[19, "rgba(150,170,255,0.09)"], [15, "rgba(150,170,255,0.12)"], [11, "#e9e6df"]] as const) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(198, 32, r, 0, Math.PI * 2);
        c.fill();
      }
      rect(c, 194, 28, 4, 3, "#c9c5bb");
      rect(c, 201, 34, 3, 2, "#c9c5bb");
    },
    far: surface(W, FAR),
    paintFar(c) {
      for (let i = 0; i < 22; i++) {
        const h = 16 + hash(i + 60) * 30;
        rect(c, i * 12 - 2, FAR - h, 11, h, "#1b2358");
      }
      for (let i = 0; i < 16; i++) {
        const h = 10 + hash(i + 3) * 30;
        const x = i * 16;
        rect(c, x, FAR - h, 14, h, "#0a0d22");
        rect(c, x, FAR - h, 14, 1, "#2b3678");
        for (let y = FAR - h + 3; y < FAR - 2; y += 4) for (let k = 2; k < 12; k += 3) if (hash(i * 31 + y * 7 + k) > 0.62) rect(c, x + k, y, 1, 2, hash(y + k) > 0.8 ? "#3f7dff" : "#f0c987");
      }
    },
  },
  {
    ground: ["#3a2a3c", "#453248"],
    road: ["#3d3848", "#454052"],
    kerb: [PAL.ivory, "#e5484d"],
    lit: "#655a68",
    sea: ["#3b2a5c", "#45316a"],
    glint: "#ffb37a",
    fog: "#c9615f",
    dust: "#a8806a",
    props: [["palm", 2300], ["bush", 520], ["palm", 2000], ["house", 1900], ["bush", 460], ["palm", 2500]],
    sky: surface(W, SKY),
    paintSky(c) {
      gradient(c, 0, SKY, ["#17143a", "#3c2560", "#7e3a6c", "#cf5f60", "#f79a5c", "#ffd08e"]);
      for (let i = 0; i < 26; i++) rect(c, hash(i) * W, hash(i + 40) * 34, 1, 1, "#d9b8e8");
      for (let i = 0; i < 8; i++) {
        const [x, y, w] = [hash(i + 60) * 230, 30 + hash(i + 70) * 48, 30 + hash(i + 80) * 50];
        rect(c, x, y, w, 2, "#a84a6a");
        rect(c, x + 8, y - 2, w * 0.5, 2, "#cf5f60");
        rect(c, x + 4, y + 2, w * 0.7, 1, "#6e3466");
      }
    },
    far: surface(W, FAR),
    paintFar(c) {
      // The sun, half in the sea, and the headlands (they join up at the sides)
      c.fillStyle = "#fff0c4";
      c.beginPath();
      c.arc(176, FAR - 6, 20, 0, Math.PI * 2);
      c.fill();
      for (let i = 0; i < 5; i++) rect(c, 154, FAR - 18 + i * 4, 44, 1, "#f79a5c");
      for (let x = 0; x < W; x++) {
        const a = (x / W) * Math.PI * 2;
        const back = 13 + Math.sin(a * 2 + 1) * 8 + Math.sin(a * 5) * 3;
        const front = 6 + Math.sin(a * 3 + 2) * 6 + Math.sin(a * 7) * 2;
        rect(c, x, FAR - back, 1, back, "#8a4470");
        if (front > 0) rect(c, x, FAR - front, 1, front, "#4a2858");
      }
      for (let i = 0; i < 14; i++) rect(c, hash(i + 5) * W, FAR - 2 - hash(i + 15) * 3, 1, 1, "#ffd99a");
    },
  },
];

const painted = new Set<Theme>();
/** The sky down to the horizon, and what stands on it, sliding with the corners. */
export function drawBackdrop(ctx: Ctx, look: Theme, horizon: number, turn: number, frame: number) {
  const [sky, far] = [look.sky(), look.far()];
  if (!painted.has(look)) {
    look.paintSky(sky, SKY);
    look.paintFar(far);
    painted.add(look);
  }
  // Split screens are shorter: they keep the bottom of the sky.
  ctx.drawImage(sky.canvas, 0, horizon - SKY);
  if (horizon > SKY) rect(ctx, 0, 0, W, horizon - SKY, "#04050d");
  for (let i = 0; i < 8; i++) if (Math.sin(frame * 0.05 + i * 2) > 0.75) rect(ctx, hash(i) * W, hash(i + 40) * horizon * 0.4, 1, 1, "#ffffff");
  const shift = Math.round((((turn * 5) % W) + W) % W);
  for (const x of [-shift, W - shift]) ctx.drawImage(far.canvas, x, horizon - FAR + 2);
}
