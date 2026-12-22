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
/** A body seen from behind, on a 56 × 34 sprite. */
type Shell = {
  /** Cabin: first row, width there, how much wider each row gets, last row. */
  cabin: [top: number, width: number, slope: number, end: number];
  /** Where the bodywork starts, and how far it stays from the sides. */
  deck: number;
  inset: number;
  wing: "wing" | "high" | "roof" | "lip";
  lights: "blocks" | "slim" | "tall" | "bar";
  /** Middle of each exhaust, from the middle of the car. */
  pipes: number[];
};
export const SHELLS: Shell[] = [
  { cabin: [2, 24, 1.5, 15], deck: 14, inset: 1, wing: "wing", lights: "blocks", pipes: [-11.5, 11.5] },
  { cabin: [6, 20, 2.6, 16], deck: 15, inset: 0, wing: "high", lights: "slim", pipes: [-4, 4] },
  { cabin: [0, 32, 0.7, 14], deck: 13, inset: 4, wing: "roof", lights: "tall", pipes: [-13.5, 13.5] },
  { cabin: [3, 25, 1.2, 14], deck: 12, inset: 0, wing: "lip", lights: "bar", pipes: [-16.5, -10.5, 10.5, 16.5] },
];

const cars = new Map<string, Sprite>();
export function carSprite(shell: number, color: string, lean: -1 | 0 | 1, brake: boolean, player: boolean) {
  const key = `${shell}${color}${lean}${brake}${player}`;
  let made = cars.get(key);
  if (!made) {
    const { cabin, deck, inset, wing, lights, pipes } = SHELLS[shell];
    made = sprite(56, 34, (c) => {
      rect(c, 3, 31, 50, 3, "rgba(0,0,0,0.55)");
      for (const x of [3 + inset / 2, 42 - inset / 2]) {
        rect(c, x, 20, 11, 13, "#06070b");
        rect(c, x + 2, 22, 7, 1, "#23262f");
        rect(c, x + 2, 26, 7, 1, "#23262f");
      }
      // Cabin, leaning into the corner
      const [top, width, slope, end] = cabin;
      for (let y = top; y < end; y++) {
        const w = width + (y - top) * slope;
        const ox = 28 + lean * 3 * (1 - (y - top) / (end - top));
        rect(c, ox - w / 2 - 1, y, w + 2, 1, "#06070b");
        rect(c, ox - w / 2, y, w, 1, shade(color, y < top + 2 ? 1.2 : 0.85));
        if (y > top + 2 && y < end - 2) {
          // Glass; on the wedge, slats over the engine
          const slat = wing === "high" && y % 2;
          rect(c, ox - w / 2 + 3, y, w - 6, 1, slat ? shade(color, 0.5) : y < top + 6 ? "#2b3a63" : "#121a33");
          if (!slat) rect(c, ox - w / 2 + 7 + (end - 2 - y) * 0.7, y, 4, 1, "#5f79b8");
        }
      }
      if (wing === "roof") {
        rect(c, 10 + lean * 3, top, 36, 4, "#06070b");
        rect(c, 11 + lean * 3, top + 1, 34, 2, shade(color, 1.1));
        rect(c, 24 + lean * 3, top + 2, 8, 1, brake ? "#ff4b3e" : "#7a1a20");
      }
      // Body
      const [bx, bw] = [1 + inset, 54 - inset * 2];
      rect(c, bx, deck, bw, 26 - deck, "#06070b");
      rect(c, bx + 1, deck + 1, bw - 2, 23 - deck, color);
      rect(c, bx + 2, deck, bw - 4, 2, shade(color, 1.35));
      rect(c, bx + 1, 22, bw - 2, 3, shade(color, 0.62));
      if (player) for (const x of [24, 30]) rect(c, x, deck, 3, 5, color === "#e9e6df" ? PAL.cobalt : PAL.ivory);
      // Bumper, diffuser and exhausts
      rect(c, 6, 25, 44, 5, "#14161d");
      for (let x = 20; x < 37; x += 4) rect(c, x, 26, 1, 4, "#2f3340");
      for (const p of pipes) {
        rect(c, 28 + p - 2.5, 26, 5, 4, "#8e9196");
        rect(c, 28 + p - 1.5, 27, 3, 2, "#06070b");
      }
      // Lights and plate
      const [on, hot] = brake ? ["#ff4b3e", "#ffd9d0"] : ["#b3202a", "#ff6a5e"];
      const lamp = (x: number, y: number, w: number, h: number) => {
        rect(c, x, y, w, h, "#3a0b10");
        rect(c, x + 1, y + 1, w - 2, h - 2, on);
        rect(c, x + 1, y + 1, w - 2, 1, hot);
      };
      if (lights === "blocks") for (const x of [4, 40]) lamp(x, 17, 12, 5);
      else if (lights === "slim") for (const x of [2, 38]) lamp(x, 18, 16, 3);
      else if (lights === "tall") for (const x of [bx + 1, bx + bw - 7]) lamp(x, 14, 6, 9);
      else {
        rect(c, 3, 16, 50, 6, "#14161d");
        for (const x of [4, 12, 38, 46]) lamp(x, 16, 7, 6);
      }
      rect(c, 22, 19, 12, 5, "#d9d6cd");
      rect(c, 24, 21, 8, 1, "#3c404d");
      if (wing === "wing" || wing === "high") {
        const y = wing === "high" ? 4 : 8;
        for (const x of wing === "high" ? [13, 40] : [9, 44]) rect(c, x, y + 3, 3, deck - y - 2, "#06070b");
        rect(c, wing === "high" ? 0 : 2, y, wing === "high" ? 56 : 52, 4, "#06070b");
        rect(c, 3, y + 1, 50, 2, shade(color, 0.9));
        rect(c, 3, y + 1, 50, 1, shade(color, 1.4));
      } else if (wing === "lip") {
        rect(c, 5, deck - 2, 46, 3, "#06070b");
        rect(c, 6, deck - 1, 44, 1, shade(color, 1.4));
      }
    });
    cars.set(key, made);
  }
  return made;
}

/**
 * Nitro out of the exhausts of a car `w` pixels wide standing on (cx, bottom):
 * a pop as it lights, then short flames that flicker and die down.
 * `left`: 1 when just lit, 0 when spent.
 */
export function drawFlames(ctx: Ctx, shell: number, cx: number, bottom: number, w: number, left: number, frame: number) {
  const k = w / 56;
  const force = (left > 0.88 ? 1.5 : 1) * Math.min(1, left * 4);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  rect(ctx, cx - 22 * k, bottom - 3 * k, 44 * k, 5 * k, `rgba(255,140,60,${0.16 * force})`);
  ctx.restore();
  SHELLS[shell].pipes.forEach((p, i) => {
    const x = cx + p * k;
    const y = bottom - 6 * k;
    const long = (5 + hash(frame * 0.5 + i * 7) * 4) * force * k;
    const sway = (hash(frame * 0.7 + i * 3) - 0.5) * 2 * k;
    for (const [size, share, color] of [[6, 1, "#ff7a2e"], [4, 0.75, "#ffc14d"], [2, 0.55, "#eaf2ff"]] as const) {
      const steps = Math.max(1, Math.round(long * share));
      for (let n = 0; n < steps; n++) {
        const wide = Math.max(1, size * k * (1 - n / (steps + 1)));
        rect(ctx, x - wide / 2 + (sway * n) / steps, y + n, wide, 1, color);
      }
    }
  });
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
