import { H, PAL, W, gradient, hash, rect, shade, surface, type Ctx } from "@/games/engine";

/**
 * ROOFTOP RUMBLE's drawing: the fighters and the rooftops they fight on.
 *
 * Figures are posed skeletons (joint angles) dressed by a `Look`, drawn onto
 * a small surface of their own so they can be finished like a sprite: a dark
 * outline all round, and a rim of the stage's light along the top edges.
 */

// ----------------------------------------------------------------
// Poses — joint angles in radians, 0 = pointing down, positive = forward.
// [upper, lower] for each limb; `lean` tilts the torso; `drop` lowers the hips.
// ----------------------------------------------------------------
export type Pose = { lean: number; drop: number; armF: [number, number]; armB: [number, number]; legF: [number, number]; legB: [number, number] };
export type PoseId = keyof typeof POSES;
const pose = (lean: number, drop: number, armF: [number, number], armB: [number, number], legF: [number, number], legB: [number, number]): Pose => ({ lean, drop, armF, armB, legF, legB });
export const POSES = {
  idle: pose(0.08, 3, [0.9, 2.2], [0.5, 2.0], [0.35, -0.25], [-0.35, -0.2]),
  idle2: pose(0.1, 5, [0.95, 2.3], [0.55, 2.1], [0.42, -0.35], [-0.4, -0.25]),
  walk1: pose(0.1, 3, [0.8, 2.1], [0.6, 2.0], [0.6, -0.1], [-0.55, -0.6]),
  walk2: pose(0.1, 3, [0.9, 2.2], [0.5, 2.0], [-0.3, -0.5], [0.4, -0.1]),
  crouch: pose(0.25, 20, [1.0, 2.3], [0.6, 2.2], [1.3, -0.5], [-0.2, -1.7]),
  jump: pose(0.05, 6, [0.4, 1.4], [-0.3, 1.0], [0.9, -1.4], [0.3, -1.6]),
  punch: pose(0.22, 4, [1.5, 1.55], [0.2, 2.2], [0.5, -0.3], [-0.5, -0.2]),
  punchLow: pose(0.3, 20, [1.45, 1.5], [0.3, 2.2], [1.3, -0.5], [-0.2, -1.7]),
  uppercut: pose(-0.1, -3, [2.3, 2.95], [-0.5, 0.9], [0.3, -0.05], [-0.4, -0.35]),
  launched: pose(-1.15, 8, [-2.2, -2.5], [-1.6, -1.9], [1.1, 0.6], [0.7, 0.1]),
  block: pose(-0.05, 6, [1.3, 2.9], [1.1, 2.8], [0.35, -0.4], [-0.4, -0.2]),
  blockLow: pose(0.2, 20, [1.3, 2.9], [1.1, 2.8], [1.3, -0.5], [-0.2, -1.7]),
  // Up at the head, leaning right back; the low one is a stab at the shin, standing tall.
  kickHigh: pose(-0.5, -1, [0.2, 1.4], [-0.9, 0.5], [2.15, 2.1], [-0.12, -0.05]),
  kickLow: pose(0.02, 2, [0.9, 2.3], [0.4, 2.1], [0.72, 0.62], [-0.22, -0.2]),
  // Spinning kicks: coil, back to the rival with the leg coming round behind, and out
  coil: pose(0.3, 7, [0.2, 1.7], [0.7, 2.2], [0.5, -0.7], [-0.2, -0.5]),
  spinTurn: pose(0.28, 1, [-0.3, 0.9], [0.5, 1.9], [1.5, 1.2], [-0.1, -0.15]),
  spinHigh: pose(-0.42, -3, [-0.7, -0.3], [-1.2, -0.7], [2.0, 1.95], [-0.1, 0]),
  lowTurn: pose(0.55, 21, [0.6, 0.4], [-0.3, 0.6], [1.5, 1.35], [-0.2, -1.9]),
  spinLow: pose(-0.5, 23, [-0.4, 0.3], [-0.75, -0.3], [1.56, 1.54], [0.5, -1.9]),
  sweep: pose(0.3, 22, [0.7, 2.0], [-0.6, 1.0], [1.5, 1.45], [-0.3, -1.8]),
  airKick: pose(0.15, 4, [0.5, 1.8], [-0.6, 1.0], [1.2, 1.15], [0.5, -1.6]),
  fire: pose(0.3, 8, [1.5, 1.5], [1.35, 1.45], [0.75, -0.55], [-0.7, -0.1]),
  rise: pose(-0.35, -2, [0.2, 1.2], [-2.3, -2.6], [2.5, 2.55], [-0.2, -0.6]),
  rush: pose(0.75, 9, [0.7, 2.5], [-0.7, 0.4], [0.9, -0.4], [-0.9, -0.9]),
  push: pose(-0.1, 3, [0.5, 1.6], [-0.9, 0.2], [0.95, 0.9], [-0.25, -0.3]),
  hit: pose(-0.4, 4, [-0.3, 0.9], [-0.6, 0.6], [0.2, -0.3], [-0.5, -0.1]),
  down: pose(-1.5, 28, [-1.2, -1.0], [-1.8, -1.5], [1.5, 1.4], [1.2, 1.0]),
  win: pose(-0.05, 0, [2.9, 3.0], [0.3, 1.2], [0.2, -0.1], [-0.25, -0.1]),
};

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const l = (x: number, y: number) => x + (y - x) * t;
  const l2 = (p: [number, number], q: [number, number]): [number, number] => [l(p[0], q[0]), l(p[1], q[1])];
  return { lean: l(a.lean, b.lean), drop: l(a.drop, b.drop), armF: l2(a.armF, b.armF), armB: l2(a.armB, b.armB), legF: l2(a.legF, b.legF), legB: l2(a.legB, b.legB) };
}

// ----------------------------------------------------------------
// Figures
// ----------------------------------------------------------------
export type Look = {
  top: string;
  /** The top's colour when both players pick the same fighter. */
  alt: string;
  shirt: string;
  pants: string;
  trim: string;
  skin: string;
  hair: string;
  head: "cap" | "tail" | "beanie" | "hood";
  /** Width of limbs and torso. */
  build: number;
  sleeves: boolean;
};
export type Finish = { alt?: boolean; flash?: boolean; hurt?: boolean; /** Back to the viewer: no face. */ turned?: boolean; lying?: boolean; frame: number; rim: string; ghost?: string };

const FW = 136;
const FH = 124;
/** Where the feet stand on the figure's surface. */
const OX = 68;
const OY = 104;
const figure = surface(FW, FH);
const edge = surface(FW, FH);
const light = surface(FW, FH);

/** A tapered limb from (x, y) along `angle`, lit from above; returns its far end. */
function limb(ctx: Ctx, x: number, y: number, angle: number, len: number, from: number, to: number, color: string, face: number): [number, number] {
  const dx = Math.sin(angle) * face;
  const dy = Math.cos(angle);
  const pass = (c: string, share: number, ox: number, oy: number) => {
    ctx.fillStyle = c;
    for (let i = 0; i <= len; i++) {
      const w = Math.max(1, Math.round((from + ((to - from) * i) / len) * share));
      ctx.fillRect(Math.round(x + dx * i - w / 2 + ox), Math.round(y + dy * i - w / 2 + oy), w, w);
    }
  };
  pass(color, 1, 0, 0);
  // The side away from the light: the right of an upright limb, the underside of a level one.
  pass(shade(color, 0.72), 0.42, Math.abs(dy) * from * 0.27, Math.abs(dx) * from * 0.27);
  return [x + dx * len, y + dy * len];
}

/** `x`, `y`: where the feet are. */
export function drawFigure(ctx: Ctx, look: Look, p: Pose, face: 1 | -1, x: number, y: number, fin: Finish) {
  const c = figure();
  c.clearRect(0, 0, FW, FH);
  const b = look.build;
  const top = fin.alt ? look.alt : look.top;
  const sleeve = look.sleeves ? top : look.skin;
  const hipX = OX;
  const hipY = OY - 31 + p.drop;
  const sx = hipX + Math.sin(p.lean) * 21 * face;
  const sy = hipY - Math.cos(p.lean) * 21;

  const leg = (a: [number, number], by: number) => {
    const [kx, ky] = limb(c, hipX, hipY, a[0], 14, 9 * b, 7 * b, shade(look.pants, by), face);
    const [fx, fy] = limb(c, kx, ky, a[1], 13, 7 * b, 5, shade(look.pants, by), face);
    const heel = fx - (face > 0 ? 4 : 6);
    rect(c, heel, fy - 2, 10, 4, shade(look.trim, by));
    rect(c, heel, fy + 2, 10, 2, shade("#f7f7f3", by));
  };
  const arm = (a: [number, number], by: number) => {
    // An arm thrown up reaches further, to show clear of the head.
    const len = 10 + 5 * Math.min(1, Math.max(0, (a[0] - 1.7) / 0.6));
    const [ex, ey] = limb(c, sx, sy + 3, a[0], len, 7 * b, 5 * b, shade(sleeve, by), face);
    const [hx, hy] = limb(c, ex, ey, a[1], len, 5 * b, 4, shade(look.skin, by), face);
    rect(c, hx - 3, hy - 3, 7, 6, shade(look.trim, by));
    rect(c, hx - 3, hy - 3, 7, 2, shade(look.trim, by * 1.25));
  };
  // Back limbs first, darker, so the figure reads in depth.
  leg(p.legB, 0.62);
  arm(p.armB, 0.62);
  limb(c, hipX, hipY, Math.PI - p.lean, 21, 11 * b, 15 * b, top, face);
  // The shirt under an open jacket, then the belt.
  limb(c, hipX + face * 4 * b, hipY - 2, Math.PI - p.lean, 17, 3, 4, look.shirt, face);
  rect(c, hipX - 6 * b, hipY - 2, 12 * b, 3, shade(look.trim, 0.8));
  leg(p.legF, 1);

  // Head, drawn facing right and mirrored
  const hx = Math.round(sx + Math.sin(p.lean) * 9 * face);
  const hy = Math.round(sy - Math.cos(p.lean) * 9 - (fin.lying ? 0 : 1));
  const put = (dx: number, dy: number, w: number, h: number, color: string) => rect(c, face > 0 ? hx + dx : hx - dx - w, hy + dy, w, h, color);
  if (look.head === "tail")
    for (let i = 0; i < 7; i++) put(-8 - i * 2.2, -5 + i * i * 0.34 + Math.sin(fin.frame * 0.14 - i * 0.7) * i * 0.35, 4, i < 5 ? 4 : 3, i % 2 ? look.hair : shade(look.hair, 1.18));
  if (look.head === "hood") put(-7, -8, 12, 14, top);
  put(-5, -6, 10, 12, look.skin);
  put(-5, 3, 7, 3, shade(look.skin, 0.8));
  put(-2, -1, 2, 3, shade(look.skin, 0.72));
  if (look.head === "beanie") {
    put(-5, 2, 10, 4, look.hair);
    put(-6, -8, 12, 6, look.trim);
    put(-6, -4, 12, 2, shade(look.trim, 0.7));
  } else if (look.head === "cap") {
    put(-6, -3, 4, 5, look.hair);
    put(-6, -8, 11, 5, look.trim);
    put(4, -4, 6, 2, shade(look.trim, 0.7));
    put(0, -7, 3, 2, PAL.ivory);
  } else if (look.head === "tail") {
    put(-6, -8, 11, 5, look.hair);
    put(-6, -4, 4, 6, look.hair);
    put(-6, -4, 12, 2, look.trim);
  } else {
    put(-7, -8, 11, 5, top);
    put(-7, -6, 5, 12, top);
    put(-2, -4, 7, 2, look.hair);
  }
  if (fin.turned) {
    put(-5, -4, 10, 9, look.head === "hood" ? top : look.hair);
    if (look.head !== "hood") put(-4, 3, 7, 3, shade(look.skin, 0.8));
  } else if (fin.hurt) {
    put(1, -1, 4, 1, PAL.ink);
    put(2, 2, 3, 3, "#5b1418");
  } else {
    put(1, -1, 4, 2, "#ffffff");
    put(3, -1, 2, 2, PAL.ink);
    if (look.head !== "beanie") put(2, 3, 3, 1, shade(look.skin, 0.55));
  }
  arm(p.armF, 1);

  const fill = (g: Ctx, color: string) => {
    g.globalCompositeOperation = "source-in";
    rect(g, 0, 0, FW, FH, color);
    g.globalCompositeOperation = "source-over";
  };
  const at = [Math.round(x) - OX, Math.round(y) - OY] as const;
  if (fin.ghost || fin.flash) fill(c, fin.ghost ?? "#ffffff");
  if (fin.ghost) {
    ctx.globalAlpha = 0.35;
    ctx.drawImage(c.canvas, ...at);
    ctx.globalAlpha = 1;
    return;
  }
  const e = edge();
  e.clearRect(0, 0, FW, FH);
  for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) e.drawImage(c.canvas, ox, oy);
  fill(e, "#06070b");
  ctx.drawImage(e.canvas, ...at);
  ctx.drawImage(c.canvas, ...at);
  if (fin.flash) return;
  // Rim light: whatever the figure, moved a pixel down and right, leaves uncovered.
  const r = light();
  r.clearRect(0, 0, FW, FH);
  r.drawImage(c.canvas, 0, 0);
  r.globalCompositeOperation = "destination-out";
  r.drawImage(c.canvas, 1, 1);
  fill(r, fin.rim);
  ctx.globalAlpha = 0.6;
  ctx.drawImage(r.canvas, ...at);
  ctx.globalAlpha = 1;
}

/** The skater's board, rolling. */
export function drawBoard(ctx: Ctx, x: number, y: number, dir: number, frame: number) {
  rect(ctx, x - 13, y - 6, 26, 3, "#06070b");
  rect(ctx, x - 12, y - 5, 24, 2, "#d49a5c");
  rect(ctx, x - 14, y - 7, 3, 2, "#d49a5c");
  rect(ctx, x + 11, y - 7, 3, 2, "#d49a5c");
  for (const ox of [-9, 5]) {
    rect(ctx, x + ox, y - 3, 5, 4, "#f7f7f3");
    rect(ctx, x + ox + (Math.floor(frame / 2) % 2 ? 1 : 3), y - 2, 1, 2, PAL.cobalt);
  }
  for (let i = 0; i < 3; i++) rect(ctx, x - dir * (18 + i * 7 + (frame % 4)), y - 6 + i * 2, 6, 1, "#ffffff66");
}

// ----------------------------------------------------------------
// Rooftops
// ----------------------------------------------------------------
export type Roof = {
  name: string;
  /** The light along the fighters' edges. */
  rim: string;
  /** What is below: where the loser of the match lands, and what the finisher says. */
  below: "alley" | "water";
  calls: { shove: string; falling: string; crash: string; title: string };
  draw: (ctx: Ctx, frame: number) => void;
};

function floor(c: Ctx, base: string, line: string, edgeColor: string) {
  rect(c, 0, 150, W, 8, shade(base, 0.8));
  for (let i = 0; i < 16; i++) rect(c, i * 16 + 15, 150, 1, 8, shade(base, 0.6));
  rect(c, 0, 157, W, 3, edgeColor);
  rect(c, 0, 160, W, 1, shade(base, 0.5));
  rect(c, 0, 161, W, H - 161, base);
  c.strokeStyle = line;
  for (let i = -8; i <= 8; i++) {
    c.beginPath();
    c.moveTo(128 + i * 14, 161);
    c.lineTo(128 + i * 44, H);
    c.stroke();
  }
  for (let i = 0; i < 6; i++) rect(c, 0, 161 + i * i * 2.4 + i * 4, W, 1, line);
  // Stains and grit
  for (let i = 0; i < 60; i++) rect(c, hash(i + 400) * W, 164 + hash(i + 500) * 50, 1 + hash(i) * 3, 1, shade(base, hash(i + 9) > 0.5 ? 0.78 : 1.08));
}

function tank(c: Ctx, x: number, color: string) {
  for (const ox of [6, 30]) rect(c, x + ox, 112, 2, 38, shade(color, 0.5));
  rect(c, x + 6, 128, 26, 2, shade(color, 0.5));
  rect(c, x, 92, 38, 22, color);
  for (let i = 0; i < 38; i += 4) rect(c, x + i, 92, 1, 22, shade(color, 0.75));
  rect(c, x, 98, 38, 1, shade(color, 0.6));
  rect(c, x, 107, 38, 1, shade(color, 0.6));
  rect(c, x, 92, 3, 22, shade(color, 1.18));
  for (let i = 0; i < 5; i++) rect(c, x + 2 + i * 4, 91 - i * 2, 34 - i * 8, 2, shade(color, 0.8 + i * 0.06));
}

const night = surface(W, H);
let nightReady = false;
/** Windows that go on and off now and then, each on its own clock. */
const lamps: { x: number; y: number; id: number }[] = [];
function buildNight(c: Ctx) {
  gradient(c, 0, 150, ["#05060f", "#0a0d22", "#121a42", "#23307a", "#4a4a9c"]);
  for (let i = 0; i < 70; i++) rect(c, hash(i) * W, hash(i + 50) * 100, 1, 1, hash(i + 90) > 0.7 ? "#ffffff" : "#6f7cc0");
  // Moon, with its halo
  for (const [r, color] of [[27, "rgba(150,170,255,0.08)"], [21, "rgba(150,170,255,0.12)"], [15, "#e9e6df"]] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(206, 40, r, 0, Math.PI * 2);
    c.fill();
  }
  for (const [x, y, w] of [[200, 34, 5], [209, 42, 4], [203, 46, 3], [212, 34, 2]]) rect(c, x, y, w, w - 1, "#c9c5bb");
  for (let i = 0; i < 18; i++) {
    const h = 34 + hash(i + 7) * 50;
    rect(c, i * 15 - 4, 124 - h, 14, h + 26, "#1a2150");
    rect(c, i * 15 - 4, 124 - h, 1, h + 26, "#2b3678");
  }
  for (let i = 0; i < 9; i++) {
    const h = 44 + hash(i + 31) * 58;
    const x = i * 31 - 8;
    rect(c, x, 140 - h, 27, h + 12, "#090b1a");
    rect(c, x, 140 - h, 27, 1, "#2b3678");
    rect(c, x + 26, 140 - h, 1, h + 12, "#04050c");
    if (hash(i + 3) > 0.5) rect(c, x + 12, 130 - h, 1, 10, "#090b1a");
    for (let wy = 0; wy < h - 8; wy += 7)
      for (let wx = 3; wx < 24; wx += 6) {
        const id = i * 97 + wy * 13 + wx;
        if (hash(id + 2) < 0.12) lamps.push({ x: x + wx, y: 144 - h + wy, id });
        else rect(c, x + wx, 144 - h + wy, 3, 4, hash(id) > 0.62 ? (hash(i + wy + wx) > 0.8 ? "#3f7dff" : "#f0c987") : "#10142b");
      }
  }
  tank(c, 16, "#2b2f45");
  rect(c, 226, 96, 1, 54, "#05060c");
  rect(c, 220, 104, 13, 1, "#05060c");
  rect(c, 222, 112, 9, 1, "#05060c");
  rect(c, 184, 132, 34, 18, "#2a2e42");
  rect(c, 184, 132, 34, 2, "#4a5072");
  for (let i = 0; i < 4; i++) rect(c, 187, 137 + i * 3, 18, 1, "#12151f");
  c.fillStyle = "#12151f";
  c.beginPath();
  c.arc(211, 141, 5, 0, Math.PI * 2);
  c.fill();
  floor(c, "#2a2e42", "#373d58", "#4a5072");
}

const dawn = surface(W, H);
let dawnReady = false;
function buildDawn(c: Ctx) {
  gradient(c, 0, 118, ["#1b1740", "#4a2a63", "#93406a", "#dc6a5c", "#f7a75f", "#ffd99a"]);
  for (let i = 0; i < 24; i++) rect(c, hash(i) * W, hash(i + 50) * 36, 1, 1, "#d9b8e8");
  // The sun coming up out of the water
  c.fillStyle = "#fff0c4";
  c.beginPath();
  c.arc(92, 112, 21, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 5; i++) rect(c, 66, 100 + i * 4, 52, 1, "#f7a75f");
  // Clouds
  for (let i = 0; i < 9; i++) {
    const [x, y, w] = [hash(i + 60) * 240, 34 + hash(i + 70) * 46, 26 + hash(i + 80) * 46];
    rect(c, x, y, w, 3, "#b5506a");
    rect(c, x + 6, y - 2, w * 0.6, 2, "#dc6a5c");
    rect(c, x + 4, y + 3, w * 0.7, 1, "#6e3466");
  }
  gradient(c, 116, 36, ["#e88a5e", "#9a4a6c", "#4a2a63", "#2a1c4a"]);
  // Suspension bridge
  for (const x of [150, 226]) {
    rect(c, x, 66, 4, 56, "#3a2150");
    rect(c, x + 8, 66, 4, 56, "#3a2150");
    for (const y of [70, 84, 98]) rect(c, x, y, 12, 2, "#3a2150");
  }
  rect(c, 116, 106, 140, 3, "#3a2150");
  for (let x = 116; x < 256; x += 2) {
    const t = x < 156 ? (156 - x) / 40 : x < 232 ? Math.min(x - 156, 232 - x) / 38 : (x - 232) / 24;
    const y = 68 + Math.min(1, t) * 34;
    rect(c, x, y, 2, 1, "#3a2150");
    if (x % 6 === 0) rect(c, x, y, 1, 106 - y, "#57305e");
  }
  // Cranes and stacked containers on the quay
  for (const [x, h] of [[8, 74], [54, 58]]) {
    rect(c, x, 140 - h, 3, h, "#241536");
    rect(c, x + 14, 140 - h, 3, h, "#241536");
    rect(c, x - 10, 138 - h, 52, 3, "#241536");
    rect(c, x + 6, 128 - h, 2, 12, "#241536");
    for (let i = 0; i < 24; i += 2) rect(c, x + 7 + i, 128 - h + i * 0.42, 2, 1, "#241536");
    rect(c, x + 32, 141 - h, 1, 22, "#241536");
    rect(c, x + 28, 163 - h, 9, 5, "#165dfa");
  }
  for (let i = 0; i < 18; i++) {
    const [col, row] = [i % 9, Math.floor(i / 9)];
    if (row && hash(i + 21) < 0.45) continue;
    const color = ["#7a2f3e", "#24407e", "#8a5a34", "#2d5a52"][Math.floor(hash(i + 11) * 4)];
    rect(c, col * 30 - 8, 140 - row * 11, 28, 10, color);
    for (let k = 2; k < 28; k += 3) rect(c, col * 30 - 8 + k, 141 - row * 11, 1, 8, shade(color, 0.75));
    rect(c, col * 30 - 8, 140 - row * 11, 28, 1, shade(color, 1.25));
  }
  floor(c, "#4d3a55", "#5f4a66", "#c9785f");
}

/** The harbour's finisher: one tall picture, from high in the sky down to the sea. */
const DIVE_H = 420;
const HORIZON = 328;
/** Where the water meets whoever falls in it, on the screen, once the picture is all the way down. */
export const SEA = 158;
const dive = surface(W, DIVE_H);
let diveReady = false;
function buildDive(c: Ctx) {
  gradient(c, 0, HORIZON, ["#1b1740", "#33205a", "#5c2d6a", "#93406a", "#dc6a5c", "#f7a75f", "#ffd99a"]);
  for (let i = 0; i < 40; i++) rect(c, hash(i) * W, hash(i + 50) * 110, 1, 1, "#d9b8e8");
  c.fillStyle = "#fff0c4";
  c.beginPath();
  c.arc(188, HORIZON - 8, 25, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 4; i++) rect(c, 160, HORIZON - 20 + i * 5, 56, 1, "#f7a75f");
  // Clouds at every height, so the drop is felt
  for (let i = 0; i < 22; i++) {
    const [x, y, w] = [hash(i + 160) * 260 - 20, 30 + i * 11.5, 30 + hash(i + 180) * 60];
    const [body, top, under] = y < 150 ? ["#6e3466", "#93406a", "#4a2a63"] : ["#e07a62", "#ffc27d", "#b5506a"];
    rect(c, x, y, w, 4, body);
    rect(c, x + 7, y - 3, w * 0.55, 3, body);
    rect(c, x + 7, y - 3, w * 0.55, 1, top);
    rect(c, x + 5, y + 4, w * 0.7, 1, under);
  }
  // The far shore: cranes and stacks, small and hazy
  rect(c, 0, HORIZON - 5, 96, 5, "#7a3a62");
  for (const [x, h] of [[14, 30], [40, 24], [70, 34]]) {
    rect(c, x, HORIZON - h, 2, h, "#7a3a62");
    rect(c, x + 7, HORIZON - h, 2, h, "#7a3a62");
    rect(c, x - 6, HORIZON - h, 26, 2, "#7a3a62");
  }
  for (let i = 0; i < 9; i++) rect(c, i * 10, HORIZON - 9 - (i % 3) * 2, 9, 6, i % 2 ? "#8f4668" : "#69345c");
  gradient(c, HORIZON, DIVE_H - HORIZON, ["#e88a5e", "#9a4a6c", "#4a2a63", "#2a2058", "#191a44"]);
  for (let i = 0; i < 70; i++) {
    const y = HORIZON + 3 + hash(i + 300) * 88;
    const w = 4 + (y - HORIZON) * 0.22;
    rect(c, hash(i + 340) * W, y, w, 1, i % 3 ? "#5b3f86" : "#c4697a");
  }
}
/** `down`: 0 up in the sky, 1 at the water. */
export function drawDive(ctx: Ctx, down: number, frame: number) {
  const c = dive();
  if (!diveReady) buildDive(c);
  diveReady = true;
  const top = Math.round((DIVE_H - H) * down);
  ctx.drawImage(c.canvas, 0, -top);
  for (let i = 0; i < 18; i++) {
    const w = 5 + hash(i + Math.floor(frame / 12)) * 22;
    rect(ctx, 188 - w / 2 + Math.sin(i * 2 + frame * 0.03) * 4, HORIZON - top + 2 + i * 4, w, 1, i % 2 ? "#ffd99a" : "#fff0c4");
  }
}

export function drawGull(ctx: Ctx, x: number, y: number, perched: boolean, frame: number) {
  rect(ctx, x - 5, y - 6, 9, 4, "#f7f7f3");
  rect(ctx, x + 2, y - 10, 4, 5, "#f7f7f3");
  rect(ctx, x + 6, y - 8, 3, 1, "#f0c541");
  rect(ctx, x + 4, y - 9, 1, 1, "#06070b");
  if (perched) {
    rect(ctx, x - 7, y - 6, 6, 2, "#8f9ab0");
    rect(ctx, x - 1, y - 2, 1, 2, "#f0a03c");
    rect(ctx, x + 2, y - 2, 1, 2, "#f0a03c");
  } else {
    const up = Math.floor(frame / 6) % 2;
    rect(ctx, x - 3, up ? y - 13 : y - 3, 4, 7, "#8f9ab0");
  }
}

export const ROOFS: Roof[] = [
  {
    name: "DOWNTOWN",
    rim: "#a9c0ff",
    below: "alley",
    calls: { shove: "THROW THEM OFF!", falling: "LONG WAY DOWN", crash: "CLANG!", title: "ROOFTOP" },
    draw(ctx, frame) {
      const c = night();
      if (!nightReady) buildNight(c);
      nightReady = true;
      ctx.drawImage(c.canvas, 0, 0);
      for (const { x, y, id } of lamps) {
        const tick = Math.floor((frame + hash(id + 3) * 900) / (200 + hash(id + 4) * 500));
        rect(ctx, x, y, 3, 4, hash(id + tick * 0.37) > 0.5 ? "#f0c987" : "#10142b");
      }
      for (let i = 0; i < 12; i++) if (Math.sin(frame * 0.05 + i * 2) > 0.7) rect(ctx, hash(i) * W, hash(i + 50) * 80, 1, 1, "#ffffff");
      // A plane, now and then
      const px = ((frame * 0.35) % 700) - 40;
      if (px < W) rect(ctx, px, 22 + px * 0.03, 2, 1, frame % 40 < 8 ? PAL.red : "#c5cbea");
      if (Math.floor(frame / 30) % 2) rect(ctx, 225, 94, 3, 3, PAL.red);
      // Steam from the unit
      for (let i = 0; i < 6; i++) {
        const t = (frame * 0.5 + i * 11) % 66;
        ctx.globalAlpha = 0.2 * (1 - t / 66);
        rect(ctx, 196 + Math.sin(t * 0.12 + i) * 4 - t * 0.12, 130 - t * 0.7, 4 + t * 0.12, 4 + t * 0.1, "#c5cbea");
      }
      ctx.globalAlpha = 1;
    },
  },
  {
    name: "HARBOUR",
    rim: "#ffd99a",
    below: "water",
    calls: { shove: "THROW THEM IN!", falling: "HOLD YOUR BREATH", crash: "SPLASH!", title: "HARBOUR" },
    draw(ctx, frame) {
      const c = dawn();
      if (!dawnReady) buildDawn(c);
      dawnReady = true;
      ctx.drawImage(c.canvas, 0, 0);
      // The sun's path on the water
      for (let i = 0; i < 12; i++) {
        const w = 4 + hash(i + Math.floor(frame / 12)) * (20 - i);
        rect(ctx, 92 - w / 2 + Math.sin(i * 2 + frame * 0.03) * 4, 117 + i, w, 1, i % 2 ? "#ffd99a" : "#fff0c4");
      }
      // Gulls
      for (let i = 0; i < 4; i++) {
        const x = ((frame * (0.22 + i * 0.05) + i * 90) % 320) - 30;
        const y = 48 + i * 9 + Math.sin(frame * 0.02 + i) * 5;
        const up = Math.floor(frame / 12 + i) % 2;
        rect(ctx, x, y, 2, 1, "#2a1c4a");
        rect(ctx, x - 3, y - up, 3, 1, "#2a1c4a");
        rect(ctx, x + 2, y - up, 3, 1, "#2a1c4a");
      }
    },
  },
];
