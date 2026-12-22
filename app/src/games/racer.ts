import { cue } from "@/games/cues";
import { H, PAL, W, createBits, createMenu, hash, rect, shade, shadowText, text, type Ctx, type Game, type Pad } from "@/games/engine";
import { THEMES, carSprite, drawBackdrop, drawFlames, drawSprite, props } from "@/games/racerArt";
import { createEnding } from "@/games/ending";
import { reportResult, type GameResult } from "@/games/results";

/**
 * NIGHT DRIVE — a pseudo-3D road racer in the 16-bit arcade mould: the road
 * is a strip of segments projected line by line toward the horizon, with
 * curves, hills, roadside scenery and rival cars. Three laps of one of two
 * circuits, dry or in the rain, in one of four cars with three shots of nitro. One player gets the full screen; two share it
 * split top / bottom.
 *
 * Built to grow: circuits are rows in CIRCUITS (a list of sections each),
 * cars rows in CARS (their bodies, rows in SHELLS), rivals rows in RIVALS; how it all looks is in racerArt.ts.
 */

// ----------------------------------------------------------------
// Road
// ----------------------------------------------------------------
const SEG = 200; // length of one road segment (world units)
const ROAD = 2000; // half-width of the road
const LANES = 3;
const CAM_H = 1000;
const CAM_DEPTH = 0.84; // 1 / tan(fov / 2), fov ≈ 100°
const DRAW = 110; // segments drawn ahead
const MAX = SEG * 60; // top speed: one segment per step
const LAPS = 3;
const CENTRIFUGAL = 0.22;

type Point = { y: number; z: number; sx: number; sy: number; sw: number; scale: number };
type Segment = { i: number; p1: Point; p2: Point; curve: number; dark: boolean; clip: number; post: boolean; board: number; prop: number; side: 1 | -1; far: number; sign: number };
let track: Segment[] = [];
let trackLength = 0;
let built = -1;

/** [segments easing in, held, easing out, curve, climb]. The curves of a lap add up to a turn to the right, so it closes into a loop. */
type Section = [enter: number, hold: number, leave: number, curve: number, hill: number];
export const CIRCUITS: { name: string; sections: Section[] }[] = [
  {
    // A long straight, two right-handers, an S-bend, a sweeper over a crest, a chicane and a tight last corner.
    name: "CITY LOOP",
    sections: [
      [20, 70, 20, 0, 0], [30, 60, 30, 3, 0], [20, 40, 20, 0, 30], [25, 50, 25, 3.6, -10], [15, 30, 15, -3, 0], [15, 30, 15, 3, 0], [25, 50, 25, 0, 40],
      [30, 70, 30, 2.7, -40], [15, 30, 15, 0, 0], [15, 30, 15, -2, -20], [15, 30, 15, 2, 0], [20, 40, 20, 4.5, 0], [20, 40, 20, 0, 0],
    ],
  },
  {
    // Sweepers up and down the cliffs, with two quick left-rights.
    name: "COAST ROAD",
    sections: [
      [20, 50, 20, 0, 0], [40, 60, 40, 2.2, 36], [15, 30, 15, -3.4, 0], [20, 40, 20, 3, -26], [30, 40, 30, 0, 54], [30, 60, 30, 3.6, -34], [15, 25, 15, -4, 0],
      [15, 40, 15, 4, 12], [20, 60, 20, 0, -44], [30, 50, 30, 3, 24], [20, 30, 20, -2, 0], [25, 40, 25, 4.2, 0], [20, 30, 20, 0, 0],
    ],
  },
];
/** The circuit whose times are kept as records: the two are not the same length. */
export const RANKED = 0;

/** What a player can drive. `top`, `accel` and `grip` are next to the first one; the body is the same row of SHELLS. */
export const CARS = [
  { name: "COMET", note: "DOES IT ALL", color: PAL.cobalt, alt: "#3fc6d8", top: 1, accel: 1, grip: 1 },
  { name: "WEDGE", note: "FASTEST, SLIDES WIDE", color: "#f0803c", alt: "#ff9fbd", top: 1.025, accel: 0.88, grip: 0.92 },
  { name: "PEPPER", note: "GRIPS AND GOES", color: "#e9e6df", alt: "#8f9ad0", top: 0.992, accel: 1.15, grip: 1.16 },
  { name: "BRUTE", note: "STRONG, HARD TO HOLD", color: "#9a5cff", alt: "#c08a5a", top: 1.012, accel: 1.2, grip: 0.85 },
];
/** Shots of nitro in a race, and steps each one lasts. */
export const NITROS = 3;
const BOOST = 80;
/** Who is choosing: the second player's car is only asked for when there is one. */
let choosing = 1;

const menu = createMenu(
  [
    { label: "CIRCUIT", values: CIRCUITS.map((c) => c.name) },
    { label: "WEATHER", values: ["CLEAR", "RAIN"] },
    { label: "RIVALS", values: ["EASY", "NORMAL", "HARD"] },
    { label: "CAR", values: CARS.map((c) => c.name) },
    { label: "CAR 2P", values: CARS.map((c) => c.name), hidden: () => choosing < 2 },
  ],
  42,
  16,
);
menu.picks = [0, 0, 1, 0, 1];
const pickOf = (p: number) => menu.picks[3 + p];
/** Two players in the same car: the second one's is painted differently. */
const paintOf = (p: number) => (p === 1 && pickOf(0) === pickOf(1) ? CARS[pickOf(1)].alt : CARS[pickOf(p)].color);
const wet = () => menu.picks[1] === 1 && phase !== "title";
/** How fast the rivals are next to their usual selves. */
const PACE = [0.95, 1.03, 1.1];
const theme = () => THEMES[Math.max(0, built)];

function buildTrack(circuit: number) {
  if (built === circuit) return;
  built = circuit;
  track = [];
  let y = 0;
  const point = (py: number, z: number): Point => ({ y: py, z, sx: 0, sy: 0, sw: 0, scale: 0 });
  const add = (curve: number, dy: number) => {
    const i = track.length;
    const y2 = y + dy;
    track.push({
      i,
      p1: point(y, i * SEG),
      p2: point(y2, (i + 1) * SEG),
      curve,
      dark: Math.floor(i / 3) % 2 === 0,
      clip: 0,
      post: i % 10 === 0,
      board: i % 90 === 45 ? (i % 180 === 45 ? -1 : 1) : 0,
      // Something by the road every few segments, one side or the other
      prop: i % 4 === 2 ? hash(i * 3 + circuit) : -1,
      side: hash(i + 77) > 0.5 ? 1 : -1,
      far: hash(i + 31),
      // Chevrons round the outside of the harder corners
      sign: Math.abs(curve) > 2.4 && i % 6 === 0 ? -Math.sign(curve) : 0,
    });
    y = y2;
  };
  /** A section that eases into a curve / climb, holds it and eases out. */
  const section = (enter: number, hold: number, leave: number, curve: number, hill: number) => {
    const startY = y;
    const endY = startY + hill * SEG;
    const total = enter + hold + leave;
    const ease = (t: number) => t * t * (3 - 2 * t);
    for (let n = 0; n < total; n++) {
      const c = n < enter ? curve * ease(n / enter) : n < enter + hold ? curve : curve * (1 - ease((n - enter - hold) / leave));
      const targetY = startY + (endY - startY) * ease((n + 1) / total);
      add(c, targetY - y);
    }
  };
  for (const s of CIRCUITS[circuit].sections) section(...s);
  // Level out back to the start height so the lap joins up.
  const back = 50;
  const from = y;
  for (let n = 0; n < back; n++) add(0, from * (1 - (n + 1) / back) - y);
  trackLength = track.length * SEG;

  // Top-down outline for the map: walk the segments turning by their curve
  // (scaled so the lap is exactly one full turn), then spread the small gap
  // left at the end over the whole lap so the line meets itself.
  const total = track.reduce((sum, seg) => sum + seg.curve, 0) || 1;
  let ang = 0;
  let mx = 0;
  let my = 0;
  const pts = track.map((seg) => {
    ang += (seg.curve / total) * Math.PI * 2;
    mx += Math.sin(ang);
    my -= Math.cos(ang);
    return [mx, my];
  });
  const n = pts.length;
  pts.forEach((p, i) => {
    p[0] -= (mx * (i + 1)) / n;
    p[1] -= (my * (i + 1)) / n;
  });
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const span = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
  outline = pts.map(([px, py]) => [(px - x0) / span, (py - y0) / span]);
  outlineSize = [(Math.max(...xs) - x0) / span, (Math.max(...ys) - y0) / span];
}
/** The lap seen from above, one point per segment, fitted to a unit square. */
let outline: number[][] = [];
let outlineSize = [1, 1];

const segmentAt = (z: number) => track[Math.floor((((z % trackLength) + trackLength) % trackLength) / SEG) % track.length];

// ----------------------------------------------------------------
// Cars
// ----------------------------------------------------------------
type Car = {
  name: string;
  /** Row of SHELLS and, for a player, of CARS. */
  shell: number;
  color: string;
  human: number; // player index, or -1 for a rival
  x: number; // -1 … 1 across the road
  z: number;
  speed: number;
  top: number; // share of MAX this car can reach
  lap: number;
  done: number; // finish time in steps, 0 while racing
  nitro: number;
  boost: number;
  /** Steps left of the gauge saying there is no nitro. */
  dry: number;
  steer: number;
  skyX: number;
  bits: ReturnType<typeof createBits>;
  /** Steps before the next bump makes a noise, and when this lap began. */
  bump: number;
  lapAt: number;
  lapTime: number;
  jolt: number;
  braking: boolean;
};
/** `block`: how much they get in the way of whoever is behind; `weave`: how much they wander; `brave`: how little they lift in corners. */
export const RIVALS = [
  { name: "VIPER", shell: 1, color: "#e5484d", top: 0.9, x: -0.6, block: 0.75, weave: 0.1, brave: 0.4 },
  { name: "DUKE", shell: 3, color: "#f0c541", top: 0.88, x: 0.6, block: 0.1, weave: 0.35, brave: 1 },
  { name: "MOSS", shell: 2, color: "#3fbf7f", top: 0.84, x: 0, block: 0.35, weave: 0.2, brave: 0.7 },
];

let cars: Car[] = [];
let phase: "title" | "menu" | "count" | "race" | "results" = "title";
let phaseT = 0;
/** How the race went, when it was one against the rivals alone. */
let outcome: GameResult | null = null;
const over = createEnding({
  title: "NIGHT DRIVE - FASTEST RACE",
  note: "FINISH ON CITY LOOP TO GET ON IT",
  score: (r) => (r.game === "drive" && r.steps ? `YOUR TIME ${clockText(r.steps)}` : ""),
});
let frame = 0;
let raceT = 0;
let humans = 1;
let demo: Car = makeCar("DEMO", 0, PAL.cobalt, -1, 0, 0, 0.6);

function makeCar(name: string, shell: number, color: string, human: number, x: number, z: number, top: number): Car {
  return { name, shell, color, human, x, z, speed: 0, top, lap: 0, done: 0, nitro: NITROS, boost: 0, dry: 0, steer: 0, skyX: 0, bits: createBits(70), bump: 0, lapAt: 0, lapTime: 0, jolt: 0, braking: false };
}

function startRace(players: 1 | 2) {
  buildTrack(menu.picks[0]);
  humans = players;
  cars = [];
  // Rivals ahead on the grid, players at the back.
  RIVALS.forEach((r, i) => cars.push(makeCar(r.name, r.shell, r.color, -1, r.x, (6 + i * 3) * SEG, Math.min(0.99, r.top * PACE[menu.picks[2]]))));
  for (let p = 0; p < players; p++) cars.push(makeCar(`PLAYER ${p + 1}`, pickOf(p), paintOf(p), p, players === 1 ? 0 : p === 0 ? -0.45 : 0.45, SEG * 2, CARS[pickOf(p)].top));
  phase = "count";
  phaseT = 0;
  raceT = 0;
}

const progress = (c: Car) => c.lap * trackLength + c.z;
const standing = (c: Car) => 1 + cars.filter((o) => (o.done && c.done ? o.done < c.done : o.done ? true : c.done ? false : progress(o) > progress(c))).length;

/** Home first to last; a dead heat goes to the player. */
const finishers = () => [...cars].sort((a, b) => a.done - b.done || b.human - a.human);

function drive(c: Car, pad: Pad | null) {
  const seg = segmentAt(c.z);
  const pct = c.speed / MAX;
  let steer = 0;
  let gas = false;
  let brake = false;
  if (pad) {
    steer = pad.x;
    gas = pad.held[3] || pad.y > 0;
    brake = pad.held[4] || pad.y < 0;
    if (pad.pressed[0] && c.nitro > 0 && c.boost <= 0) {
      c.nitro--;
      c.boost = BOOST;
      cue("nitro");
      for (let i = 0; i < 10; i++) c.bits.add({ x: W / 2 + (i % 2 ? 11 : -11), y: -8, vx: Math.random() * 2.4 - 1.2, vy: -Math.random() * 1.2, g: 0.12, life: 10 + Math.random() * 8, size: 1, color: i % 3 ? "#ffc14d" : "#ff7a2e" });
    } else if (pad.pressed[0] && !c.nitro && c.boost <= 0) c.dry = 40;
  } else {
    // Rivals keep to their line, get in the way of a player close behind, and go round whoever is slower.
    const r = RIVALS.find((o) => o.name === c.name)!;
    gas = true;
    let want = r.x + Math.sin(c.z / 9000 + r.top * 40) * r.weave;
    for (const o of cars) {
      if (o === c) continue;
      const gap = progress(o) - progress(c);
      if (o.human >= 0 && gap < 0 && gap > -SEG * 9) want += (o.x - want) * r.block;
      if (gap > 0 && gap < SEG * 7 && o.speed < c.speed && Math.abs(o.x - c.x) < 0.5) want = o.x + (c.x >= o.x ? 0.7 : -0.7);
    }
    steer = Math.max(-1, Math.min(1, (Math.max(-0.85, Math.min(0.85, want)) - c.x) * 2)) * 0.6 + seg.curve * 0.12;
  }
  if (c.done) {
    gas = false;
    steer = 0;
  }
  const top = MAX * c.top * (c.boost > 0 ? 1.22 : 1) * (pad ? 1 : 1 - Math.min(0.18, Math.abs(seg.curve) * 0.036 * (1.2 - (RIVALS.find((r) => r.name === c.name)?.brave ?? 0) * 0.4)));
  c.braking = brake;
  if (c.boost > 0) c.boost--;
  const own = pad ? CARS[c.shell] : null;
  const accel = (MAX / 300) * (own?.accel ?? 1); // reaches top speed in about five seconds
  const stop = MAX / 300;
  if (gas) c.speed += accel * (c.boost > 0 ? 2.2 : 1);
  else if (brake) c.speed -= stop * 3.4;
  else c.speed -= stop * 0.7;
  if (brake && gas) c.speed -= stop;
  // Off the road: the car bogs down.
  if (Math.abs(c.x) > 1 && c.speed > MAX / 4) c.speed -= stop * 3;
  c.speed = Math.max(0, Math.min(top, c.speed));

  const dx = (2 / 60) * pct;
  c.steer += (steer - c.steer) * 0.3;
  // Wet tarmac: slower to answer, quicker to slide.
  const grip = (own?.grip ?? 1) * (pad && wet() ? 0.8 : 1);
  c.x += dx * steer * 0.8 * grip - (dx * pct * seg.curve * CENTRIFUGAL) / Math.sqrt(grip);
  c.x = Math.max(-1.8, Math.min(1.8, c.x));
  c.skyX += seg.curve * pct * 0.4;

  // Bumping into the car ahead costs speed.
  for (const o of cars) {
    if (o === c) continue;
    let gap = o.z - c.z;
    if (gap < -trackLength / 2) gap += trackLength;
    if (gap > 0 && gap < SEG * 1.4 && Math.abs(o.x - c.x) < 0.42 && c.speed > o.speed) {
      if (pad && !c.bump) {
        cue("crash");
        c.bump = 20;
        c.jolt = 10;
        for (let i = 0; i < 14; i++) c.bits.add({ x: W / 2 + (o.x > c.x ? 14 : -14), y: -24, vx: Math.random() * 5 - 2.5, vy: -Math.random() * 3, g: 0.2, life: 16, size: 2, color: i % 2 ? "#ffd27a" : "#ffffff" });
      }
      c.speed = o.speed * 0.85;
      c.x += c.x < o.x ? -0.03 : 0.03;
    }
  }

  if (c.dry) c.dry--;
  if (c.bump) c.bump--;
  if (c.jolt) c.jolt--;
  if (pad) {
    c.bits.step();
    const off = Math.abs(c.x) > 1;
    // Dust off the road, spray in the rain, smoke when braking hard or sliding
    const slide = pct > 0.6 && (brake || (steer !== 0 && Math.abs(seg.curve) > 3));
    if (pct > 0.15 && (off || wet() || slide) && frame % 2 === 0)
      for (const side of [-1, 1])
        c.bits.add({ x: W / 2 + side * 20 + Math.random() * 6 - 3, y: -4, vx: side * Math.random() * 0.9 - steer * 0.6, vy: -0.4 - Math.random() * (off ? 1.4 : 0.7), g: off ? 0.05 : -0.01, life: 12 + Math.random() * 10, size: 2 + Math.random() * 3, color: off ? theme().dust : wet() ? "#8fa3c8" : "#7d8290" });
    if (off && pct > 0.3) c.jolt = Math.max(c.jolt, 2);
  }
  c.z += c.speed / 60;
  if (c.z >= trackLength) {
    c.z -= trackLength;
    c.lap++;
    if (phase === "race" && !c.done) {
      c.lapTime = raceT - c.lapAt;
      c.lapAt = raceT;
      if (c.lap >= LAPS) c.done = raceT;
      if (pad) cue(c.done ? "finish" : "lap");
    }
  }
}

function step(pads: [Pad, Pad], players: 1 | 2) {
  frame++;
  phaseT++;
  if (phase === "title") buildTrack(0);
  const start = pads[0].startPressed || pads[1].startPressed;

  if (phase === "title") {
    demo.speed = MAX * 0.55;
    demo.z = (demo.z + demo.speed / 60) % trackLength;
    demo.x = Math.sin(frame / 90) * 0.4;
    // The cars take turns
    demo.shell = Math.floor(phaseT / 360) % CARS.length;
    demo.color = CARS[demo.shell].color;
    demo.skyX += segmentAt(demo.z).curve * 0.2;
    if (start) {
      phase = "menu";
      cue("confirm");
    }
    return;
  }
  if (phase === "menu") {
    buildTrack(menu.picks[0]);
    choosing = players;
    demo.speed = MAX * 0.4;
    demo.x = 0;
    demo.z = (demo.z + demo.speed / 60) % trackLength;
    demo.skyX += segmentAt(demo.z).curve * 0.2;
    if (menu.step(pads[0]) || (players === 2 && pads[1].startPressed)) {
      cue("confirm");
      startRace(players);
    }
    return;
  }
  if (phase === "count") {
    if (phaseT === 1 || phaseT === 50 || phaseT === 100) cue("count");
    if (phaseT === 150) cue("go");
    if (phaseT > 150) {
      phase = "race";
      phaseT = 0;
    }
    return;
  }
  if (phase === "results") {
    if (over.active()) {
      const next = over.step(pads[0]);
      if (!next) return;
      over.close();
      phase = next === "again" ? "menu" : "title";
      phaseT = 0;
    } else if (phaseT > 60 && pads.some((p) => p.startPressed || p.pressed.some(Boolean))) {
      if (!outcome || !over.open(outcome)) phase = "menu";
    }
    else if (phaseT > 900) {
      phase = "title";
      phaseT = 0;
    }
    return;
  }
  raceT++;
  for (const c of cars) drive(c, c.human >= 0 ? pads[c.human] : null);
  const people = cars.filter((c) => c.human >= 0);
  const firstDone = Math.min(...people.filter((c) => c.done).map((c) => c.done), Infinity);
  // The race ends when every player is home, or 15 s after the first one.
  if (people.every((c) => c.done) || raceT > firstDone + 900) {
    // Rivals still on the road are given the time they were on course for; a player who never made it is out.
    for (const c of cars) if (!c.done) c.done = c.human < 0 ? raceT + Math.ceil((LAPS * trackLength - progress(c)) / ((MAX * c.top * 0.95) / 60)) : raceT + 100000 - Math.floor(progress(c) / 100);
    phase = "results";
    phaseT = 0;
    outcome = null;
    // A race against the rivals alone counts for the player's record.
    if (humans === 1) {
      const me = people[0];
      const place = finishers().indexOf(me) + 1;
      outcome = { game: "drive", place, steps: me.done < 100000 && built === RANKED ? me.done : null };
      reportResult(outcome);
      cue(place === 1 ? "win" : "lose");
    }
  }
}

// ----------------------------------------------------------------
// Drawing
// ----------------------------------------------------------------
function project(p: Point, camX: number, camY: number, camZ: number, w: number, h: number, x: number) {
  const cz = p.z - camZ;
  p.scale = CAM_DEPTH / cz;
  p.sx = Math.round(w / 2 + p.scale * (x - camX) * (w / 2));
  p.sy = Math.round(h * 0.52 - p.scale * (p.y - camY) * (h / 2) * 1.6);
  p.sw = Math.round(p.scale * ROAD * (w / 2));
}

function quad(ctx: Ctx, x1: number, y1: number, w1: number, x2: number, y2: number, w2: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1 - w1, y1);
  ctx.lineTo(x2 - w2, y2);
  ctx.lineTo(x2 + w2, y2);
  ctx.lineTo(x1 + w1, y1);
  ctx.closePath();
  ctx.fill();
}

/** A car seen from behind, `w` pixels wide, standing on (cx, bottom). */
function drawCar(ctx: Ctx, car: Car, cx: number, bottom: number, w: number, clip = Infinity) {
  if (w < 3) return rect(ctx, cx - 1, bottom - 2, 2, 2, "#e5484d");
  const lean = car.steer > 0.4 ? 1 : car.steer < -0.4 ? -1 : 0;
  drawSprite(ctx, carSprite(car.shell, car.color, lean, car.braking, car.human >= 0), cx, bottom, (w * 34) / 56, clip);
  if (car.boost > 0 && w > 14) drawFlames(ctx, car.shell, cx, bottom, w, car.boost / BOOST, frame);
}

function drawView(ctx: Ctx, car: Car, y0: number, vh: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y0, W, vh);
  ctx.clip();
  ctx.translate(0, y0);

  if (car.jolt) ctx.translate(Math.round(Math.random() * 2 - 1), Math.round(Math.random() * 2 - 1));
  const look = theme();
  const rain = wet();
  const horizon = Math.round(vh * 0.52);
  drawBackdrop(ctx, look, horizon, car.skyX, frame);

  // Road, near to far, clipping whatever a crest hides
  const base = segmentAt(car.z);
  const basePct = (car.z % SEG) / SEG;
  const camY = CAM_H + base.p1.y + (base.p2.y - base.p1.y) * basePct;
  const camZ = car.z - CAM_H * CAM_DEPTH * 0.9;
  let x = 0;
  let dx = -(base.curve * basePct);
  let maxy = vh;
  rect(ctx, 0, horizon, W, vh - horizon, look.ground[0]);
  for (let n = 0; n < DRAW; n++) {
    const seg = track[(base.i + n) % track.length];
    const loop = seg.i < base.i ? trackLength : 0;
    const zOff = camZ - loop;
    project(seg.p1, car.x * ROAD - x, camY, zOff, W, vh, 0);
    project(seg.p2, car.x * ROAD - x - dx, camY, zOff, W, vh, 0);
    x += dx;
    dx += seg.curve;
    seg.clip = maxy;
    if (seg.p1.z - zOff <= CAM_DEPTH * 200 || seg.p2.sy >= seg.p1.sy || seg.p2.sy >= maxy) continue;
    const { p1, p2 } = seg;
    const fog = n / DRAW;
    const tone = seg.dark ? 0 : 1;
    const high = p1.sy - p2.sy;
    rect(ctx, 0, p2.sy, W, high, look.ground[tone]);
    if (look.sea) {
      // Water past the barrier on the right
      const x1 = p1.sx + p1.sw * 1.45;
      if (x1 < W) {
        rect(ctx, x1, p2.sy, W - x1, high, look.sea[tone]);
        if (hash(seg.i + Math.floor(frame / 14)) > 0.6) rect(ctx, x1 + hash(seg.i * 5 + Math.floor(frame / 14)) * (W - x1), p2.sy, 3 + p1.sw * 0.05, 1, look.glint);
      }
    }
    quad(ctx, p1.sx, p1.sy, p1.sw * 1.12, p2.sx, p2.sy, p2.sw * 1.12, look.kerb[tone]);
    // Brighter under each pair of lamps
    const lit = seg.i % 10 === 0 || seg.i % 10 === 9;
    quad(ctx, p1.sx, p1.sy, p1.sw, p2.sx, p2.sy, p2.sw, lit ? look.lit : look.road[tone]);
    quad(ctx, p1.sx, p1.sy, p1.sw * 0.965, p2.sx, p2.sy, p2.sw * 0.965, "#d9d6cd");
    quad(ctx, p1.sx, p1.sy, p1.sw * 0.94, p2.sx, p2.sy, p2.sw * 0.94, lit ? look.lit : look.road[tone]);
    if (rain) {
      // The lamps, stretched out in the wet
      for (const side of [-1, 1]) quad(ctx, p1.sx + side * p1.sw * 0.75, p1.sy, p1.sw * 0.05, p2.sx + side * p2.sw * 0.75, p2.sy, p2.sw * 0.05, lit ? "#ffbc7a99" : "#ffbc7a33");
    }
    if (seg.dark)
      for (let l = 1; l < LANES; l++) {
        const o = (l / LANES) * 2 - 1;
        quad(ctx, p1.sx + p1.sw * o, p1.sy, Math.max(0.6, p1.sw * 0.014), p2.sx + p2.sw * o, p2.sy, Math.max(0.5, p2.sw * 0.014), "#d9d6cd");
      }
    if (seg.i < 2)
      // Chequered line
      for (let k = 0; k < 10; k++) quad(ctx, p1.sx + p1.sw * (k / 5 - 0.9), p1.sy, p1.sw * 0.1, p2.sx + p2.sw * (k / 5 - 0.9), p2.sy, p2.sw * 0.1, (k + seg.i) % 2 ? "#0d0e10" : "#f7f7f3");
    if (fog > 0.55) {
      ctx.globalAlpha = Math.min(1, (fog - 0.55) * 2.2);
      rect(ctx, 0, p2.sy, W, high, look.fog);
      ctx.globalAlpha = 1;
    }
    maxy = p2.sy;
  }

  // Roadside lights, billboards and the other cars, far to near
  for (let n = DRAW - 1; n > 0; n--) {
    const seg = track[(base.i + n) % track.length];
    const p = seg.p1;
    if (p.scale <= 0 || p.sy > seg.clip + 40) continue;
    const unit = p.scale * (W / 2);
    // Things come out of the haze instead of popping up
    ctx.globalAlpha = Math.min(1, (DRAW - n) / 22);
    const art = props();
    if (seg.prop >= 0) {
      const side = look.sea && seg.side > 0 ? 0 : seg.side;
      const [kind, tall] = look.props[Math.floor(seg.prop * look.props.length)];
      if (side) drawSprite(ctx, art[kind], p.sx + side * p.sw * (1.75 + seg.far * 1.5 + (tall > 3000 ? 0.7 : 0)), p.sy, unit * tall * (0.85 + seg.far * 0.4), seg.clip);
    }
    if (look.sea && seg.i % 2 === 0) drawSprite(ctx, art.rail, p.sx + p.sw * 1.32, p.sy, unit * 330, seg.clip);
    if (seg.post) for (const side of look.sea ? ([-1] as const) : ([-1, 1] as const)) drawSprite(ctx, art.lamp, p.sx + side * p.sw * 1.22, p.sy, unit * 2100, seg.clip, side > 0);
    if (seg.sign) drawSprite(ctx, art.chevron, p.sx + seg.sign * p.sw * 1.32, p.sy, unit * 760, seg.clip, seg.sign < 0);
    if (seg.board) drawSprite(ctx, art.board, p.sx + (look.sea ? -1 : seg.board) * p.sw * 1.75, p.sy, unit * 1800, seg.clip);
    if (seg.i === 2) drawSprite(ctx, art.arch, p.sx, p.sy, unit * 2300, seg.clip);
    ctx.globalAlpha = 1;
    for (const o of cars) {
      if (o === car || segmentAt(o.z) !== seg) continue;
      const pct = (o.z % SEG) / SEG;
      const sc = seg.p1.scale + (seg.p2.scale - seg.p1.scale) * pct;
      const sx = seg.p1.sx + (seg.p2.sx - seg.p1.sx) * pct + sc * o.x * ROAD * (W / 2);
      const sy = seg.p1.sy + (seg.p2.sy - seg.p1.sy) * pct;
      if (sy < seg.clip + 40) drawCar(ctx, o, sx, sy, sc * 680 * (W / 2), seg.clip + 2);
    }
  }

  // The player's own car, with a little bounce at speed
  const bounce = car.speed > 0 ? Math.round(Math.sin(frame * 0.9) * (car.speed / MAX)) : 0;
  const cw = vh > 150 ? 56 : 42;
  if (car.human >= 0 || phase === "title") {
    const cx = W / 2 + car.steer * 3;
    const foot = vh - 5 + bounce;
    // Headlights on the road
    ctx.globalCompositeOperation = "lighter";
    for (const wide of [0.9, 0.55]) {
      ctx.fillStyle = "rgba(255,236,190,0.06)";
      ctx.beginPath();
      ctx.moveTo(cx - cw * 0.42, foot - 12);
      ctx.lineTo(cx - cw * wide + car.steer * 10, horizon + vh * 0.12);
      ctx.lineTo(cx + cw * wide + car.steer * 10, horizon + vh * 0.12);
      ctx.lineTo(cx + cw * 0.42, foot - 12);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    drawCar(ctx, car, cx, foot, cw);
    ctx.save();
    ctx.translate(0, vh - 2);
    car.bits.draw(ctx);
    ctx.restore();
  }
  // Speed: streaks rushing out from the vanishing point
  const rush = car.boost > 0 ? 14 : car.speed > MAX * 0.94 ? 4 : 0;
  for (let i = 0; i < rush; i++) {
    const a = hash(i + frame * 0.37) * Math.PI * 2;
    const from = 70 + hash(i * 3 + frame) * 50;
    for (let k = 0; k < 12; k += 2) rect(ctx, W / 2 + Math.cos(a) * (from + k), horizon + Math.sin(a) * (from + k) * 0.7, 1, 1, "#ffffff99");
  }
  if (rain)
    for (let i = 0; i < 46; i++) {
      const t = (hash(i) * vh + frame * (6 + hash(i + 9) * 4)) % vh;
      rect(ctx, (hash(i + 20) * W + t * 0.25 - car.steer * t * 0.1 + W) % W, t, 1, 5, i % 3 ? "#9fb4e055" : "#cfdcff88");
    }
  ctx.restore();
}

function drawHud(ctx: Ctx, car: Car, y0: number, vh: number) {
  const kmh = Math.round((car.speed / MAX) * 286);
  shadowText(ctx, `${String(kmh).padStart(3, "0")} KM/H`, 6, y0 + 5, PAL.ivory);
  shadowText(ctx, `LAP ${Math.min(car.lap + 1, LAPS)}/${LAPS}`, W - 6, y0 + 5, PAL.ivory, 1, 1);
  shadowText(ctx, `POS ${standing(car)}/${cars.length}`, W - 6, y0 + 13, PAL.cobalt, 1, 1, "#05060c");
  shadowText(ctx, car.name, 6, y0 + 13, car.color === PAL.cobalt ? "#7fb0ff" : PAL.ivory);
  drawNitro(ctx, car, W - 52, y0 + vh - 37);
  drawMap(ctx, 8, y0 + vh - (vh > 150 ? 54 : 40), vh > 150 ? 46 : 32, car);
  if (car.lapTime && !car.done && raceT - car.lapAt < 110) {
    shadowText(ctx, `LAP ${car.lap}`, 128, y0 + 24, PAL.ivory, 1, 0.5);
    shadowText(ctx, clockText(car.lapTime), 128, y0 + 34, "#f0c541", 2, 0.5);
  }
  if (car.done && phase === "race") shadowText(ctx, "FINISH!", 128, y0 + vh / 2 - 12, PAL.ivory, 4, 0.5, PAL.cobaltDark);
  if (Math.abs(car.x) > 1 && frame % 20 < 10 && !car.done) shadowText(ctx, "OFF ROAD", 128, y0 + vh - 62, PAL.red, 1, 0.5);
}

/** The bottles left; the one in use empties as it burns. */
function drawNitro(ctx: Ctx, car: Car, x: number, y: number) {
  const burning = car.boost > 0;
  const none = !car.nitro && !burning;
  rect(ctx, x - 4, y - 3, 50, 35, "rgba(5,6,12,0.7)");
  text(ctx, none ? "EMPTY" : "NITRO", x + 21, y, burning && frame % 10 < 5 ? "#ffc14d" : car.dry && frame % 10 < 5 ? PAL.red : none ? "#5a628a" : PAL.ivory, 1, 0.5);
  for (let i = 0; i < NITROS; i++) {
    const bx = x + 1 + i * 15;
    const by = y + 10;
    const now = burning && i === car.nitro;
    const full = i < car.nitro ? 1 : now ? car.boost / BOOST : 0;
    const shell = now ? "#ffc14d" : full ? "#c5cbea" : "#3a4058";
    // Valve, bottle, and what is in it
    rect(ctx, bx + 4, by, 3, 2, shell);
    rect(ctx, bx + 2, by + 2, 7, 1, shell);
    rect(ctx, bx, by + 3, 11, 16, shell);
    rect(ctx, bx + 1, by + 3, 9, 15, "#0d1020");
    const h = Math.round(full * 14);
    const color = now ? "#ff8a3c" : PAL.cobalt;
    rect(ctx, bx + 1, by + 18 - h, 9, h, color);
    if (h > 1) {
      rect(ctx, bx + 1, by + 18 - h, 9, 1, shade(color, 1.5));
      rect(ctx, bx + 2, by + 19 - h, 2, h - 2, shade(color, 1.4));
    }
  }
}

/** A car to choose: how it looks from behind and what it is good at. */
function drawChoice(ctx: Ctx, p: number, cx: number, bottom: number, scale: number) {
  drawSprite(ctx, carSprite(pickOf(p), paintOf(p), 0, false, true), cx, bottom, 34 * scale, Infinity);
}
function drawStats(ctx: Ctx, p: number, x: number, y: number) {
  const { top, accel, grip } = CARS[pickOf(p)];
  // Each bar over the span the four cars cover
  ([["SPEED", (top - 0.97) / 0.06], ["ACCEL", (accel - 0.8) / 0.42], ["GRIP", (grip - 0.75) / 0.43]] as const).forEach(([label, share], i) => {
    text(ctx, label, x, y + i * 11, "#c5cbea");
    for (let k = 0; k < 5; k++) rect(ctx, x + 34 + k * 7, y + i * 11, 5, 6, k < Math.round(share * 5) ? "#7fb0ff" : "#2a2f48");
  });
}

/** The circuit from above with every car on it: rivals as dots, players larger, your own one blinking. */
function drawMap(ctx: Ctx, x: number, y: number, size: number, me: Car | null) {
  const w = outlineSize[0] * size;
  const h = outlineSize[1] * size;
  rect(ctx, x - 3, y - 3, w + 7, h + 7, "rgba(5,6,12,0.7)");
  for (let i = 0; i < outline.length; i += 2) rect(ctx, x + outline[i][0] * size, y + outline[i][1] * size, 1, 1, "#8f9ad0");
  rect(ctx, x + outline[0][0] * size - 1, y + outline[0][1] * size - 1, 3, 3, PAL.ivory);
  if (!me) return;
  // Rivals first, so the players' markers stay on top.
  for (const c of [...cars].sort((a, b) => a.human - b.human)) {
    const p = outline[Math.floor(c.z / SEG) % outline.length];
    const cx = x + p[0] * size;
    const cy = y + p[1] * size;
    if (c.human < 0) rect(ctx, cx - 1, cy - 1, 2, 2, c.color);
    else {
      if (c === me && frame % 20 < 10) rect(ctx, cx - 3, cy - 3, 6, 6, PAL.ivory);
      rect(ctx, cx - 2, cy - 2, 4, 4, c.color);
    }
  }
}

const clockText = (steps: number) => {
  const s = steps / 60;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
};

function draw(ctx: Ctx) {
  if (phase === "title") {
    buildTrack(0);
    drawView(ctx, demo, 0, H);
    rect(ctx, 0, 0, W, 126, "rgba(5,6,12,0.35)");
    shadowText(ctx, "NIGHT", 128, 34, PAL.ivory, 8, 0.5, PAL.cobaltDark);
    shadowText(ctx, "DRIVE", 128, 82, PAL.cobalt, 8, 0.5, "#05060c");
    text(ctx, "THREE LAPS AFTER DARK", 128, 128, PAL.ivory, 1, 0.5);
    if (Math.floor(frame / 30) % 2) shadowText(ctx, "PRESS START", 128, 148, PAL.ivory, 2, 0.5);
    return;
  }
  if (phase === "menu") {
    drawView(ctx, demo, 0, H);
    rect(ctx, 0, 0, W, H, "rgba(5,6,12,0.72)");
    shadowText(ctx, "SET UP YOUR RACE", 128, 14, PAL.ivory, 3, 0.5, PAL.cobaltDark);
    menu.draw(ctx);
    if (choosing < 2) {
      drawChoice(ctx, 0, 62, 178, 2);
      drawStats(ctx, 0, 124, 122);
      drawMap(ctx, 207, 120, 40, null);
      text(ctx, CARS[pickOf(0)].note, 124, 166, "#7fb0ff");
    } else
      for (const p of [0, 1]) {
        const x = 26 + p * 128;
        text(ctx, `PLAYER ${p + 1}`, x + 37, 126, PAL.ivory, 1, 0.5);
        drawChoice(ctx, p, x + 37, 162, 0.75);
        drawStats(ctx, p, x, 164);
      }
    if (menu.picks[0] !== RANKED && choosing < 2) text(ctx, "BEST TIMES COUNT ON CITY LOOP", 128, H - 27, "#c5cbea", 1, 0.5);
    if (Math.floor(frame / 30) % 2) shadowText(ctx, "PRESS START", 128, H - 14, PAL.ivory, 1, 0.5);
    return;
  }
  const people = cars.filter((c) => c.human >= 0);
  const vh = humans === 1 ? H : H / 2 - 1;
  people.forEach((c, i) => {
    const y0 = i * (vh + 2);
    drawView(ctx, c, y0, vh);
    drawHud(ctx, c, y0, vh);
  });
  if (humans === 2) rect(ctx, 0, vh, W, 2, PAL.ink);
  shadowText(ctx, clockText(raceT), 128, 5, PAL.ivory, 1, 0.5);

  if (phase === "count") {
    const n = 3 - Math.floor(phaseT / 50);
    shadowText(ctx, n > 0 ? String(n) : "GO!", 128, H / 2 - 28, n > 0 ? PAL.ivory : PAL.cobalt, 10, 0.5, "#05060c");
  } else if (phase === "race" && phaseT < 40) shadowText(ctx, "GO!", 128, H / 2 - 28, PAL.cobalt, 10, 0.5, "#05060c");
  else if (phase === "results") {
    rect(ctx, 0, 0, W, H, "rgba(5,6,12,0.72)");
    shadowText(ctx, "RESULTS", 128, 24, PAL.cobalt, 5, 0.5, "#05060c");
    finishers()
      .forEach((c, i) => {
        const y = 66 + i * 18;
        if (c.human >= 0) rect(ctx, 28, y - 4, 200, 15, "rgba(22,93,250,0.3)");
        text(ctx, `${i + 1}`, 38, y, PAL.ivory, 2);
        rect(ctx, 56, y, 10, 10, c.color);
        text(ctx, c.name, 74, y, PAL.ivory, 2);
        text(ctx, c.done < 100000 ? clockText(c.done) : "DNF", 222, y + 2, "#8f9ad0", 1, 1);
      });
    if (Math.floor(frame / 30) % 2) text(ctx, "PRESS START", 128, H - 26, PAL.ivory, 2, 0.5);
    over.draw(ctx);
  }
}

/** For the styleguide: a moment of a race on a circuit, with whatever race is on left as it was. */
export function drawPostcard(ctx: Ctx, circuit: number, rain: boolean, car: number) {
  const was = { built, phase, cars, raceT, humans, sky: menu.picks[1] };
  const me = makeCar("PLAYER 1", car, CARS[car].color, 0, 0.1, SEG * 14, 1);
  me.speed = MAX * 0.96;
  me.nitro = 1;
  me.boost = BOOST * 0.6;
  cars = [me, ...RIVALS.map((r, i) => makeCar(r.name, r.shell, r.color, -1, r.x, SEG * (18 + i * 5), 1))];
  phase = "race";
  raceT = 2210;
  humans = 1;
  menu.picks[1] = rain ? 1 : 0;
  buildTrack(circuit);
  drawView(ctx, me, 0, H);
  drawHud(ctx, me, 0, H);
  ({ phase, cars, raceT, humans } = was);
  menu.picks[1] = was.sky;
  if (was.built >= 0) buildTrack(was.built);
}

/** For the tests. */
export const racerState = () => cars.filter((c) => c.human >= 0).map(({ shell, color, nitro, boost, speed }) => ({ shell, color, nitro, boost, speed }));
/** Which way player 1 has to steer to keep to the middle and go round whoever is in the way: a fair driver. */
export const racerLine = () => {
  const me = cars.find((c) => c.human === 0);
  if (!me) return 0;
  const ahead = cars.find((o) => o !== me && progress(o) > progress(me) && progress(o) - progress(me) < SEG * 12 && Math.abs(o.x - me.x) < 0.55);
  const want = ahead ? ahead.x + (ahead.x > 0 ? -0.7 : 0.7) : 0;
  return Math.abs(me.x - want) < 0.1 ? 0 : me.x > want ? -1 : 1;
};

export const racer: Game = {
  title: "Night Drive",
  controls: {
    stick: "Three laps against three rivals. The map shows the circuit and where everyone is. Four cars to pick from, each with its own speed, acceleration and grip. Three shots of nitro per race: the bottles show what is left.",
    stickShort: "Steer, gas, brake",
    buttons: ["Nitro", "—", "—", "Accelerate", "Brake", "—"],
  },
  reset() {
    phase = "title";
    phaseT = 0;
    cars = [];
    over.close();
    demo = makeCar("DEMO", 0, PAL.cobalt, -1, 0, 0, 0.6);
  },
  stage: () => (phase === "title" || phase === "menu" ? phase : phase === "results" ? "over" : "play"),
  menu,
  over,
  engine() {
    const me = cars.find((c) => c.human === 0);
    return me && (phase === "count" || phase === "race") ? { speed: me.speed / MAX, boost: me.boost > 0 } : null;
  },
  step,
  draw,
};
