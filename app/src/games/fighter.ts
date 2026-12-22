import { cue } from "@/games/cues";
import { H, PAL, W, createBits, createMenu, hash, rect, shade, shadowText, text, textWidth, type Ctx, type Game, type Pad } from "@/games/engine";
import { POSES, ROOFS, drawBoard, drawFigure, lerpPose, type Look, type Pose, type PoseId } from "@/games/fighterArt";
import { reportResult } from "@/games/results";

/**
 * ROOFTOP RUMBLE — a one-on-one fighter in the 16-bit console mould: two
 * fighters on a single screen, high and low punches, kicks and blocks, crouch,
 * jump, and one special move each on down → forward + high punch, best of three
 * rounds against the clock. One player fights the CPU (three skills, or a
 * practice with no clock); two share the cabinet.
 * Win the match by knockout and the loser is left dizzy on their feet: walk
 * up and press any button to throw them off the roof (see `finish`).
 *
 * Built to grow: fighters are rows in ROSTER, attacks rows in MOVES, rooftops
 * rows in ROOFS; how they are drawn is in fighterArt.ts.
 */

// ----------------------------------------------------------------
// Data
// ----------------------------------------------------------------
type Special = "throwFire" | "rise" | "rush" | "board";
type Fighter = { name: string; special: Special; call: string; speed: number; power: number; look: Look };
const ROSTER: Fighter[] = [
  { name: "KOBA", special: "throwFire", call: "COBALT WAVE", speed: 1, power: 1, look: { top: "#2f6bff", alt: "#8a3ffc", shirt: PAL.ivory, pants: "#2b2f3d", trim: "#1746c4", skin: "#e2b48c", hair: "#1b1c1e", head: "cap", build: 1, sleeves: true } },
  { name: "IVY", special: "rise", call: "RISING KICK", speed: 1.14, power: 0.92, look: { top: "#f2efe7", alt: "#ffb3c7", shirt: "#d8d3c6", pants: "#c23a40", trim: "#e5484d", skin: "#c98f6a", hair: "#8a3425", head: "tail", build: 0.88, sleeves: false } },
  { name: "BRICK", special: "rush", call: "SHOULDER RUSH", speed: 0.84, power: 1.18, look: { top: "#a8743f", alt: "#5d6b7a", shirt: "#2b2f3d", pants: "#3d4a66", trim: "#f08a3c", skin: "#8d5a3c", hair: "#1d1512", head: "beanie", build: 1.28, sleeves: false } },
  { name: "OLLIE", special: "board", call: "LOOSE BOARD", speed: 1.06, power: 0.96, look: { top: "#2f9e6b", alt: "#d9b13b", shirt: "#1f6e4a", pants: "#c9b68c", trim: "#f0c541", skin: "#f0c8a4", hair: "#d9a441", head: "hood", build: 0.96, sleeves: true } },
];

/** The CPU: how often it guards a swing, attacks when close and uses its special, and how hard it hits. */
const SKILLS = [
  { name: "PRACTICE", guard: 0, attack: 0, special: 0, power: 0 },
  { name: "EASY", guard: 0.25, attack: 0.05, special: 0.005, power: 0.75 },
  { name: "NORMAL", guard: 0.5, attack: 0.11, special: 0.012, power: 1 },
  { name: "HARD", guard: 0.72, attack: 0.18, special: 0.024, power: 1.12 },
];
const PRACTICE = 0;

const menu = createMenu(
  [
    { label: "FIGHTER", values: ROSTER.map((f) => f.name) },
    { label: "RIVAL", values: ROSTER.map((f) => f.name) },
    { label: "SKILL", values: SKILLS.map((s) => s.name), hidden: () => !cpu },
    { label: "ROOFTOP", values: ROOFS.map((r) => r.name) },
  ],
  54,
);
menu.picks = [0, 1, 2, 0];
const roof = () => ROOFS[menu.picks[3]];
const skill = () => SKILLS[menu.picks[2]];
const practising = () => cpu && menu.picks[2] === PRACTICE;

type MoveId = "highPunch" | "lowPunch" | "highKick" | "lowKick" | "air" | Special;
type Move = { startup: number; active: number; recovery: number; dmg: number; reach: number; push: number; pose: PoseId; low?: boolean; knockdown?: boolean };
const MOVES: Record<MoveId, Move> = {
  highPunch: { startup: 5, active: 3, recovery: 10, dmg: 9, reach: 34, push: 2.6, pose: "punch" },
  lowPunch: { startup: 4, active: 3, recovery: 9, dmg: 7, reach: 31, push: 2, pose: "punchLow", low: true },
  highKick: { startup: 8, active: 4, recovery: 15, dmg: 13, reach: 42, push: 3.8, pose: "kickHigh" },
  lowKick: { startup: 6, active: 4, recovery: 13, dmg: 10, reach: 40, push: 2.4, pose: "sweep", low: true },
  air: { startup: 3, active: 12, recovery: 2, dmg: 10, reach: 32, push: 3, pose: "airKick" },
  throwFire: { startup: 12, active: 1, recovery: 22, dmg: 0, reach: 0, push: 0, pose: "fire" },
  // Off the ground and through anyone in the air; open to punishment on the way down.
  rise: { startup: 5, active: 16, recovery: 16, dmg: 15, reach: 30, push: 2.6, pose: "rise", knockdown: true },
  rush: { startup: 12, active: 18, recovery: 20, dmg: 15, reach: 24, push: 4, pose: "rush", knockdown: true },
  // The board rolls along the floor: jump it or block low.
  board: { startup: 10, active: 1, recovery: 26, dmg: 0, reach: 0, push: 0, pose: "push" },
};
/**
 * The six buttons, top row then bottom row: punch / block / kick, high on
 * top and low underneath. A block only stops attacks at its own height.
 */
const BUTTON_MOVE: (MoveId | null)[] = ["highPunch", null, "highKick", "lowPunch", null, "lowKick"];
const BLOCK_HIGH = 1;
const BLOCK_LOW = 4;

const FLOOR = H - 16;
const WALK = 1.25;
const GRAVITY = 0.42;
const JUMP = -6.6;
const MAX_HP = 100;
const ROUND_TIME = 60;

// ----------------------------------------------------------------
// State
// ----------------------------------------------------------------
type Action = "stand" | "walk" | "crouch" | "jump" | "attack" | "hit" | "block" | "down" | "win" | "dizzy" | "thrown";
type Body = {
  /** Which player (0 left, 1 right) and which fighter (row of ROSTER). */
  who: number;
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  hp: number;
  action: Action;
  t: number;
  move: MoveId | null;
  landed: boolean;
  stun: number;
  /** Height being guarded while blocking. */
  guard: "high" | "low";
  wins: number;
  /** Recent stick directions (relative to facing) for motion inputs. */
  motion: number[];
  pose: Pose;
  flash: number;
  /** A press made while busy, kept a few steps so it still comes out. */
  queue: { press: number; special: boolean; left: number };
  /** Hits in a row on the same opponent, and steps left to show it. */
  combo: number;
  comboT: number;
  /** Health as the bar shows it, catching up with `hp`. */
  trail: number;
};
type Shot = { x: number; y: number; vx: number; owner: number; life: number; board: boolean };

const newBody = (who: number, x: number, face: 1 | -1): Body => ({
  who, id: menu.picks[who], x, y: FLOOR, vx: 0, vy: 0, face, hp: MAX_HP, action: "stand", t: 0, move: null, landed: false, stun: 0, guard: "high", wins: 0, motion: [], pose: POSES.idle, flash: 0, queue: { press: -1, special: false, left: 0 }, combo: 0, comboT: 0, trail: MAX_HP,
});

const bits = createBits();
let phase: "title" | "menu" | "intro" | "fight" | "ko" | "finish" | "match" = "title";
/**
 * The finisher, after a match-winning knockout: the loser stands dizzy while
 * the winner walks up and shoves them (`shove`), they fly off the edge
 * (`fly`), fall past the building (`fall`) and land in the dumpster (`land`).
 */
let finish: { winner: Body; loser: Body; stage: "dizzy" | "shove" | "fly" | "fall" | "land"; t: number } | null = null;
/** Steps the winner has to do it before the loser just collapses. */
const FINISH_WINDOW = 330;
let phaseT = 0;
let frame = 0;
let round = 1;
let clock = ROUND_TIME * 60;
let bodies: [Body, Body] = [newBody(0, 80, 1), newBody(1, 176, -1)];
let shots: Shot[] = [];
let sparks: { x: number; y: number; t: number; block: boolean }[] = [];
let shake = 0;
/** Steps the picture holds on a hit, and steps left of slow motion after a knockout. */
let freeze = 0;
let slow = 0;
let cpu = true;
let banner = "";
let aiPlan = { until: 0, dir: 0, crouch: false };

function startRound(keepWins: boolean) {
  const wins = keepWins ? [bodies[0].wins, bodies[1].wins] : [0, 0];
  bodies = [newBody(0, 80, 1), newBody(1, 176, -1)];
  bodies[0].wins = wins[0];
  bodies[1].wins = wins[1];
  shots = [];
  sparks = [];
  bits.clear();
  freeze = 0;
  slow = 0;
  clock = ROUND_TIME * 60;
  phase = "intro";
  phaseT = 0;
  cue("round");
}

// ----------------------------------------------------------------
// Simulation
// ----------------------------------------------------------------
const grounded = (b: Body) => b.y >= FLOOR;
// (A block is only "busy" while absorbing a hit; otherwise it is held and released freely.)
const busy = (b: Body) =>
  b.action === "attack" || b.action === "hit" || (b.action === "block" && b.stun > 0) || b.action === "down" || b.action === "dizzy" || b.action === "thrown";

function beginMove(b: Body, id: MoveId) {
  b.action = "attack";
  b.move = id;
  b.t = 0;
  b.landed = false;
  if (id !== "throwFire" && id !== "board") cue(id === "rise" || id === "rush" ? id : "swing");
}

/** Dust kicked up from the floor at x. */
function dust(x: number, n: number, spread = 1) {
  for (let i = 0; i < n; i++) {
    const r = Math.random() * 2 - 1;
    bits.add({ x: x + r * 8, y: FLOOR + 1, vx: r * spread, vy: -Math.random() * 0.7, g: 0, life: 10 + Math.random() * 12, size: 2 + Math.random() * 2, color: shade(roof().rim, 0.55) });
  }
}

/** Remember a press; called every step, also while the picture holds. */
function remember(b: Body, pad: Pad) {
  const press = pad.pressed.findIndex(Boolean);
  if (press >= 0 || pad.special) b.queue = { press, special: pad.special, left: 9 };
  else if (b.queue.left > 0 && --b.queue.left === 0) b.queue = { press: -1, special: false, left: 0 };
}

/** Down → forward within the last few steps (the projectile motion). */
function quarterCircle(b: Body) {
  const m = b.motion;
  let sawDown = false;
  for (const d of m) {
    if (d === 2 || d === 3) sawDown = true;
    else if (sawDown && d === 6) return true;
  }
  return false;
}

function control(b: Body, pad: Pad) {
  const fwd = pad.x * b.face; // 1 = toward the opponent
  // Numpad-style direction for the motion buffer: 2 down, 3 down-forward, 6 forward.
  const dir = pad.y < 0 ? (fwd > 0 ? 3 : 2) : fwd > 0 ? 6 : 5;
  if (b.motion[b.motion.length - 1] !== dir) b.motion.push(dir);
  if (b.motion.length > 6) b.motion.shift();
  if (frame % 24 === 0 && b.motion.length > 1) b.motion.shift();

  if (busy(b)) return;
  const { press, special } = b.queue;

  if (!grounded(b)) {
    if (press >= 0 && BUTTON_MOVE[press] && b.action === "jump") {
      b.queue.press = -1;
      beginMove(b, "air");
    }
    return;
  }
  // Blocks are held: high stops high attacks, low stops low ones.
  if (pad.held[BLOCK_HIGH] || pad.held[BLOCK_LOW]) {
    b.action = "block";
    b.guard = pad.held[BLOCK_LOW] ? "low" : "high";
    b.vx = 0;
    return;
  }
  const move = press >= 0 ? BUTTON_MOVE[press] : null;
  if (move || special) {
    b.queue = { press: -1, special: false, left: 0 };
    const own = ROSTER[b.id].special;
    // One wave or board of each fighter's at a time.
    if ((special || (move === "highPunch" && quarterCircle(b))) && !shots.some((s) => s.owner === b.who)) {
      b.motion.length = 0;
      return beginMove(b, own);
    }
    return beginMove(b, move ?? "highPunch");
  }
  if (pad.y > 0) {
    b.action = "jump";
    b.vy = JUMP;
    b.vx = pad.x * WALK * 1.25 * ROSTER[b.id].speed;
    b.y = FLOOR - 0.01;
    dust(b.x, 4);
    cue("jump");
    return;
  }
  if (pad.y < 0) {
    b.action = "crouch";
    b.vx = 0;
    return;
  }
  b.vx = pad.x * WALK * ROSTER[b.id].speed * (fwd < 0 ? 0.8 : 1);
  b.action = pad.x ? "walk" : "stand";
}

/** A CPU opponent that reads distance and reacts, with deliberate gaps so it can be beaten. */
function think(b: Body, other: Body): Pad {
  const pad: Pad = { x: 0, y: 0, held: Array(6).fill(false), pressed: Array(6).fill(false), start: false, startPressed: false, special: false };
  if (practising()) return pad;
  const { guard, attack, special } = skill();
  const own = ROSTER[b.id].special;
  const dist = Math.abs(other.x - b.x);
  const r = hash(frame * 3.1 + b.who * 17);
  if (frame >= aiPlan.until) {
    const far = dist > 70;
    aiPlan = { until: frame + 14 + Math.floor(r * 26), dir: far ? 1 : r < 0.45 ? -1 : r < 0.75 ? 1 : 0, crouch: !far && r > 0.88 };
  }
  pad.x = aiPlan.dir * b.face;
  if (aiPlan.crouch) pad.y = -1;
  // Sees a shot coming from further off than a swing, and guards it more often: throwing them all day is no plan.
  const shot = shots.find((s) => s.owner !== b.who && Math.abs(s.x - b.x) < 58);
  const swing = other.action === "attack" && other.move && dist < 60 ? MOVES[other.move] : null;
  const threat = shot ? { low: shot.board } : swing;
  // One decision per shot (by when it was thrown), or per third of a second of swinging
  const moment = shot ? Math.floor((frame + shot.life) / 3) : Math.floor(frame / 20);
  if (threat && hash(moment + b.who) < guard + (shot ? 0.22 : 0)) {
    const right = hash(moment * 7.3) < 0.55 + guard * 0.35 + (shot ? 0.2 : 0);
    pad.held[!!threat.low === right ? BLOCK_LOW : BLOCK_HIGH] = true;
  }
  if (!busy(b) && grounded(b)) {
    // Each special has its moment: waves and boards from afar, the rush from mid-range, the rising kick under a jump.
    const when = own === "rush" ? dist > 58 && dist < 120 : own === "rise" ? dist < 46 && !grounded(other) : dist > 105;
    if (when && r < special * (own === "rise" ? 9 : 1) && !shots.some((s) => s.owner === b.who)) pad.special = true;
    else if (dist < 44 && r < attack) pad.pressed[[0, 2, 3, 5][Math.floor(hash(frame) * 4)]] = true;
    else if (dist < 90 && dist > 50 && r > 0.985) pad.y = 1;
  } else if (!grounded(b) && dist < 50 && r < 0.2) pad.pressed[5] = true;
  return pad;
}

function hurt(victim: Body, attacker: Body, dmg: number, push: number, low: boolean, knockdown: boolean, at: { x: number; y: number }) {
  // A block only works at the attack's height; a blocked hit still chips.
  const blocked = victim.action === "block" && (victim.guard === "low") === low;
  const dir = attacker.x < victim.x ? 1 : -1;
  if (blocked) {
    victim.hp = Math.max(1, victim.hp - Math.ceil(dmg * 0.12));
    victim.stun = 10;
    victim.vx = dir * push * 0.6;
    sparks.push({ ...at, t: 0, block: true });
    freeze = 3;
    for (let i = 0; i < 5; i++) bits.add({ ...at, vx: -dir * (0.5 + Math.random() * 1.6), vy: Math.random() * 2.4 - 1.6, g: 0.1, life: 12, size: 1, color: "#9fd0ff" });
    cue("block");
    return;
  }
  // A run of hits ends on the floor, so a corner is not a trap.
  attacker.combo = victim.action === "hit" ? attacker.combo + 1 : 1;
  attacker.comboT = 60;
  if (attacker.combo >= 4) knockdown = true;
  const byCpu = cpu && attacker.who === 1;
  victim.hp = Math.max(0, victim.hp - Math.max(1, Math.round(dmg * ROSTER[attacker.id].power * (byCpu ? skill().power : 1))));
  if (practising()) victim.hp = Math.max(1, victim.hp);
  const heavy = dmg >= 12 || knockdown;
  freeze = victim.hp <= 0 ? 14 : heavy ? 7 : 4;
  for (let i = 0; i < (heavy ? 12 : 7); i++)
    bits.add({ ...at, vx: dir * (0.4 + Math.random() * 3), vy: Math.random() * 4 - 2.8, g: 0.14, life: 14 + Math.random() * 10, size: 1 + Math.random() * 2, color: ["#ffffff", "#f0c541", "#ff8a4c"][i % 3] });
  cue(heavy ? "heavy" : "hit");
  victim.flash = 6;
  victim.move = null;
  victim.t = 0;
  shake = Math.min(6, 2 + dmg / 4);
  sparks.push({ ...at, t: 0, block: false });
  if (victim.hp <= 0 || knockdown || !grounded(victim)) {
    victim.action = "down";
    victim.vy = -3.2;
    victim.vx = dir * 2.2;
    victim.y = Math.min(victim.y, FLOOR - 0.01);
    victim.stun = 46;
  } else {
    victim.action = "hit";
    victim.stun = 12 + Math.floor(dmg * 0.8);
    victim.vx = dir * push;
  }
}

function simulate(b: Body, other: Body) {
  b.t++;
  if (b.flash) b.flash--;
  if (b.comboT) b.comboT--;
  if (b.trail > b.hp) b.trail = Math.max(b.hp, b.trail - (b.action === "hit" || b.action === "down" ? 0.15 : 0.9));
  else b.trail = b.hp;
  if (b.action === "thrown") {
    // Off the roof: a flat arc with no floor and no walls to stop it.
    b.x += b.vx;
    b.y += b.vy;
    b.vy += 0.22;
    return;
  }
  if (b.action === "attack" && b.move) {
    const m = MOVES[b.move];
    const total = m.startup + m.active + m.recovery;
    const striking = b.t > m.startup && b.t <= m.startup + m.active;
    if (b.move === "rush" && striking) {
      b.vx = b.landed ? b.vx * 0.8 : b.face * 4.3;
      if (b.t % 3 === 0) dust(b.x - b.face * 8, 2, 0.6);
    } else if (grounded(b)) b.vx *= 0.7;
    if (b.move === "rise" && b.t === m.startup) {
      b.vy = -6.4;
      b.vx = b.face * 1.5;
      b.y = FLOOR - 0.01;
      dust(b.x, 6);
    }
    if ((b.move === "throwFire" || b.move === "board") && b.t === m.startup) {
      const board = b.move === "board";
      shots.push({ x: b.x + b.face * 22, y: board ? FLOOR : b.y - 40, vx: b.face * (board ? 3.6 : 3.1), owner: b.who, life: 120, board });
      cue(board ? "board" : "wave");
    }
    if (striking && !b.landed && m.reach) {
      const gap = (other.x - b.x) * b.face;
      const height = b.move === "air" || b.move === "rise" ? Math.abs(other.y - b.y) < 46 : m.low ? grounded(other) : other.y > FLOOR - 30 || b.move === "highKick";
      if (gap > -6 && gap < m.reach && height && other.action !== "down" && other.action !== "dizzy" && other.action !== "thrown") {
        b.landed = true;
        hurt(other, b, m.dmg, m.push, !!m.low, !!m.knockdown, { x: b.x + b.face * (m.reach - 6), y: b.y - (m.low ? 12 : b.move === "highKick" ? 52 : 38) });
      }
    }
    if (b.t >= total && ((b.move !== "air" && b.move !== "rise") || grounded(b))) {
      b.action = grounded(b) ? "stand" : "jump";
      b.move = null;
    }
  } else if (b.action === "hit") {
    b.vx *= 0.82;
    if (--b.stun <= 0) b.action = "stand";
  } else if (b.action === "block") {
    b.vx *= 0.82;
    if (b.stun > 0) b.stun--;
    // Held by the player during the fight; let go once the round is over.
    else if (phase !== "fight") b.action = "stand";
  } else if (b.action === "down") {
    if (grounded(b)) b.vx *= 0.8;
    if (--b.stun <= 0 && b.hp > 0) b.action = "stand";
  }

  // Physics
  if (!grounded(b)) {
    b.vy += GRAVITY;
    b.y += b.vy;
    if (b.y >= FLOOR) {
      b.y = FLOOR;
      b.vy = 0;
      dust(b.x, b.action === "down" ? 9 : 5, b.action === "down" ? 1.6 : 1);
      cue("land");
      if (b.action === "down") shake = Math.max(shake, 3);
      if (b.action === "jump" || (b.action === "attack" && (b.move === "air" || (b.move === "rise" && b.t > MOVES.rise.startup + 4)))) {
        b.action = "stand";
        b.move = null;
        b.vx = 0;
      }
    }
  }
  b.x += b.vx;
  b.x = Math.max(14, Math.min(W - 14, b.x));
  // Fighters don't walk through each other.
  if (grounded(b) && grounded(other) && Math.abs(b.x - other.x) < 20) {
    const push = (20 - Math.abs(b.x - other.x)) / 2;
    const side = b.x < other.x || (b.x === other.x && b.who === 0) ? -1 : 1;
    b.x += side * push;
  }
  if (!busy(b) && grounded(b)) b.face = other.x >= b.x ? 1 : -1;
}

function poseOf(b: Body): Pose {
  const cycle = Math.floor(frame / 8) % 2;
  switch (b.action) {
    case "walk":
      return cycle ? POSES.walk1 : POSES.walk2;
    case "crouch":
      return POSES.crouch;
    case "jump":
      return POSES.jump;
    case "attack": {
      const m = MOVES[b.move!];
      // Wind up from idle, hold the strike, then recover.
      if (b.t <= m.startup) return lerpPose(m.low ? POSES.crouch : POSES.idle, POSES[m.pose], b.t / m.startup);
      if (b.t <= m.startup + m.active + 2) return POSES[m.pose];
      return lerpPose(POSES[m.pose], POSES.idle, Math.min(1, (b.t - m.startup - m.active - 2) / Math.max(1, m.recovery - 2)));
    }
    case "hit":
      return POSES.hit;
    case "block":
      return b.guard === "low" ? POSES.blockLow : POSES.block;
    case "down":
      return grounded(b) ? POSES.down : POSES.hit;
    case "win":
      return POSES.win;
    case "dizzy":
      return Math.floor(frame / 14) % 2 ? POSES.hit : POSES.idle2;
    case "thrown":
      return Math.floor(frame / 5) % 2 ? POSES.hit : POSES.jump;
    default:
      return Math.floor(frame / 22) % 2 ? POSES.idle : POSES.idle2;
  }
}

function step(pads: [Pad, Pad], players: 1 | 2) {
  frame++;
  if (phase === "fight") {
    remember(bodies[0], pads[0]);
    if (!cpu) remember(bodies[1], pads[1]);
  }
  // Hold on a hit, then crawl after a knockout: only every third step moves.
  if (freeze > 0) {
    freeze--;
    return;
  }
  if (slow > 0 && --slow % 3) return;
  phaseT++;
  bits.step();
  if (shake > 0) shake -= 0.5;
  sparks = sparks.filter((s) => ++s.t < 12);

  if (phase === "title") {
    if (pads[0].startPressed || pads[1].startPressed) {
      cpu = players === 1;
      phase = "menu";
      cue("confirm");
    }
    return;
  }
  if (phase === "menu") {
    cpu = players === 1;
    if (menu.step(pads[0]) || (!cpu && pads[1].startPressed)) {
      round = 1;
      cue("confirm");
      startRound(false);
    }
    return;
  }
  if (phase === "match") {
    // The verdict is in: a fight against the CPU counts for the player's record.
    if (phaseT === 1) {
      const won = bodies[0].wins > bodies[1].wins;
      if (cpu) reportResult({ game: "rumble", won });
      cue(won || !cpu ? "win" : "lose");
    }
    if (phaseT > 60 && (pads.some((p) => p.startPressed || p.pressed.some(Boolean)))) phase = "menu";
    else if (phaseT > 900) phase = "title";
    return;
  }

  const [a, b] = bodies;
  if (phase === "fight") {
    control(a, pads[0]);
    const rival = cpu ? think(b, a) : pads[1];
    if (cpu) remember(b, rival);
    control(b, rival);
    if (practising()) {
      // Nobody loses: whoever is left alone gets their breath back.
      for (const body of bodies) if (!busy(body) && body.hp < MAX_HP) body.hp = Math.min(MAX_HP, body.hp + 0.5);
    } else if (clock > 0) clock--;
  }
  simulate(a, b);
  simulate(b, a);
  for (const body of bodies) body.pose = lerpPose(body.pose, poseOf(body), 0.45);

  for (const s of shots) {
    s.x += s.vx;
    s.life--;
    const target = bodies[1 - s.owner];
    if (s.board && s.life % 5 === 0) dust(s.x, 1, 0.4);
    // A wave passes over a crouch and under a jump; a board only under a jump.
    const ducked = target.action === "crouch" && s.y <= target.y - 34;
    const meets = s.board ? target.y > FLOOR - 12 : !ducked && target.y - 62 < s.y && target.y > s.y - 2;
    if (Math.abs(s.x - target.x) < 13 && meets && target.action !== "down" && target.action !== "thrown") {
      hurt(target, bodies[s.owner], 11, 3, s.board, s.board, { x: s.x, y: s.board ? s.y - 6 : s.y });
      s.life = 0;
    }
  }
  shots = shots.filter((s) => s.life > 0 && s.x > -10 && s.x < W + 10);

  if (phase === "intro" && phaseT === 60) cue("go");
  if (phase === "intro" && phaseT > 100) {
    phase = "fight";
    phaseT = 0;
  }
  if (phase === "fight" && (a.hp <= 0 || b.hp <= 0 || clock <= 0)) {
    phaseT = 0;
    const winner = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
    if (a.hp <= 0 || b.hp <= 0) {
      slow = 66;
      cue("ko");
    }
    banner = a.hp <= 0 || b.hp <= 0 ? (winner?.hp === MAX_HP ? "PERFECT" : "K.O.") : winner ? "TIME UP" : "DRAW";
    if (winner) winner.wins++;
    const loser = winner ? bodies[1 - winner.who] : null;
    if (winner && loser && loser.hp <= 0 && winner.wins >= 2) {
      // Match-winning knockout: the loser stays up, dizzy, for the finisher.
      phase = "finish";
      shots = [];
      Object.assign(loser, { action: "dizzy", y: FLOOR, vx: 0, vy: 0, stun: 0, move: null });
      finish = { winner, loser, stage: "dizzy", t: 0 };
    } else phase = "ko";
  }
  if (phase === "finish" && finish) stepFinish(finish, pads);
  if (phase === "ko") {
    const winner = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
    if (phaseT === 70 && winner && grounded(winner)) {
      winner.action = "win";
      winner.vx = 0;
    }
    if (phaseT > 190) {
      if (a.wins >= 2 || b.wins >= 2) {
        phase = "match";
        phaseT = 0;
      } else {
        round++;
        startRound(true);
      }
    }
  }
}

function stepFinish(f: NonNullable<typeof finish>, pads: [Pad, Pad]) {
  const { winner: w, loser: l } = f;
  f.t++;
  if (f.stage === "dizzy") {
    const dist = Math.abs(l.x - w.x);
    // The CPU walks over and does it itself.
    const pad = w.who === 0 || !cpu ? pads[w.who] : null;
    if (!busy(w) && grounded(w)) {
      const x = pad ? pad.x : dist > 40 ? Math.sign(l.x - w.x) : 0;
      const go = pad ? pad.pressed.some(Boolean) : dist <= 40 && f.t > 50;
      w.vx = x * WALK;
      w.action = x ? "walk" : "stand";
      if (go && dist < 52) {
        beginMove(w, "highPunch");
        w.vx = 0;
        f.stage = "shove";
        f.t = 0;
      }
    }
    if (f.stage === "dizzy" && f.t > FINISH_WINDOW) {
      // Too slow: they drop where they stand and the match ends as usual.
      l.action = "down";
      l.stun = 999;
      finish = null;
      phase = "ko";
      phaseT = 69;
    }
  } else if (f.stage === "shove") {
    if (f.t >= MOVES.highPunch.startup) {
      const dir = l.x >= w.x ? 1 : -1;
      Object.assign(l, { action: "thrown", vx: dir * 6, vy: -5, flash: 6 });
      l.y = FLOOR - 0.01;
      shake = 6;
      sparks.push({ x: l.x, y: l.y - 38, t: 0, block: false });
      freeze = 10;
      cue("heavy");
      f.stage = "fly";
      f.t = 0;
    }
  } else if (f.stage === "fly") {
    if (l.x < -30 || l.x > W + 30 || f.t > 70) {
      f.stage = "fall";
      f.t = 0;
      cue("falling");
      w.action = "win";
      w.vx = 0;
    }
  } else if (f.stage === "fall") {
    if (f.t > 110) {
      f.stage = "land";
      f.t = 0;
    }
  } else {
    if (f.t === LAND_AT) {
      shake = 6;
      cue("clang");
    }
    if (f.t > 170) {
      finish = null;
      phase = "match";
      phaseT = 0;
    }
  }
}
/** Step of the landing scene at which the loser hits the dumpster. */
const LAND_AT = 20;

// ----------------------------------------------------------------
// Drawing
// ----------------------------------------------------------------
function drawFighter(ctx: Ctx, b: Body, shadow = true) {
  const { look } = ROSTER[b.id];
  const alt = b.who === 1 && bodies[0].id === b.id;
  const lying = b.action === "down" && grounded(b);
  if (shadow && b.action !== "thrown") {
    // Smaller the higher they are
    const w = Math.max(10, (lying ? 52 : 30 * look.build) - (FLOOR - b.y) * 0.3);
    rect(ctx, b.x - w / 2, FLOOR + 1, w, 3, "rgba(0,0,0,0.4)");
    rect(ctx, b.x - w / 2 + 3, FLOOR, w - 6, 5, "rgba(0,0,0,0.3)");
  }
  const fin = { alt, frame, rim: roof().rim, lying };
  // The specials that travel leave themselves behind
  if (b.action === "attack" && (b.move === "rush" || b.move === "rise") && b.t > MOVES[b.move].startup)
    for (const k of [3, 1.5]) drawFigure(ctx, look, b.pose, b.face, b.x - b.vx * k * 1.6, b.y - b.vy * k, { ...fin, ghost: look.trim });
  const hurting = b.action === "hit" || b.action === "down" || b.action === "dizzy" || b.action === "thrown";
  // A shiver while the picture holds on a hit
  const jolt = freeze > 0 && b.flash ? (freeze % 2 ? 1 : -1) : 0;
  drawFigure(ctx, look, b.pose, b.face, b.x + jolt, b.y, { ...fin, flash: b.flash > 3, hurt: hurting });
}

function drawHud(ctx: Ctx) {
  const [a, b] = bodies;
  const bar = (x: number, { hp, trail }: Body, flip: boolean) => {
    rect(ctx, x - 1, 13, 98, 9, PAL.ink);
    rect(ctx, x, 14, 96, 7, "#5b1418");
    const w = Math.round((hp / MAX_HP) * 96);
    const lost = Math.round((trail / MAX_HP) * 96);
    rect(ctx, flip ? x + 96 - lost : x, 14, lost, 7, PAL.ivory);
    rect(ctx, flip ? x + 96 - w : x, 14, w, 7, hp > 30 ? "#f0c541" : PAL.red);
    rect(ctx, flip ? x + 96 - w : x, 14, w, 2, "#fff3b0");
  };
  bar(8, a, true);
  bar(W - 104, b, false);
  shadowText(ctx, ROSTER[a.id].name, 8, 5, PAL.ivory);
  shadowText(ctx, cpu ? `${ROSTER[b.id].name} CPU` : ROSTER[b.id].name, W - 8, 5, PAL.ivory, 1, 1);
  rect(ctx, 114, 9, 28, 17, PAL.ink);
  shadowText(ctx, practising() ? "--" : String(Math.ceil(clock / 60)).padStart(2, "0"), 128, 12, clock < 600 ? PAL.red : PAL.ivory, 2, 0.5);
  for (const f of bodies) {
    if (!f.comboT || f.combo < 2) continue;
    const left = f.who === 0;
    shadowText(ctx, `${f.combo} HITS`, left ? 8 : W - 8, 40, "#f0c541", 2, left ? 0 : 1);
  }
  if (practising()) {
    const tips = [`DOWN, FORWARD + HIGH PUNCH: ${ROSTER[a.id].call}`, "A BLOCK ONLY STOPS ITS OWN HEIGHT", "WIN BY K.O. TO THROW THEM OFF THE ROOF"];
    text(ctx, tips[Math.floor(frame / 260) % tips.length], 128, H - 9, PAL.ivory, 1, 0.5);
    return;
  }
  for (let i = 0; i < 2; i++) {
    rect(ctx, 92 - i * 9, 25, 6, 6, a.wins > i ? PAL.cobalt : "#2a2d38");
    rect(ctx, W - 98 + i * 9, 25, 6, 6, b.wins > i ? PAL.cobalt : "#2a2d38");
  }
}

/** The finisher's cut-scene: the loser tumbling past the building, then into the dumpster in the alley. */
function drawFall(ctx: Ctx, f: NonNullable<typeof finish>) {
  const landing = f.stage === "land";
  const scroll = landing ? 0 : f.t * 7;
  rect(ctx, 0, 0, W, H, "#0a0c1c");
  for (let i = 0; i < 26; i++) {
    const y = ((hash(i + 5) * 260 - scroll * 0.25) % 260 + 260) % 260;
    rect(ctx, i < 13 ? hash(i) * 44 : 212 + hash(i) * 44, y, 1, 1, "#8f9ad0");
  }
  // Facade
  rect(ctx, 44, 0, 168, H, "#151829");
  rect(ctx, 44, 0, 3, H, "#22263c");
  rect(ctx, 209, 0, 3, H, "#0c0e1a");
  for (let k = 0; k < 10; k++) {
    const y = (((k * 26 - scroll) % 260) + 260) % 260 - 26;
    rect(ctx, 44, y + 20, 168, 2, "#0f1220");
    for (let c = 0; c < 6; c++) {
      const lit = hash(k * 13 + c * 7) > 0.55;
      rect(ctx, 54 + c * 26, y, 16, 14, lit ? (hash(k + c) > 0.75 ? PAL.cobalt : "#f0c987") : "#0c0e1a");
      rect(ctx, 54 + c * 26, y + 6, 16, 1, "#151829");
    }
  }
  const body: Body = { ...f.loser, x: 128, y: 118, face: f.loser.face, flash: 0 };
  if (!landing) {
    // Speed lines, and the fighter spinning as they go
    for (let i = 0; i < 9; i++) rect(ctx, 50 + hash(i + f.t) * 156, hash(i * 3 + f.t) * H, 1, 14 + hash(i) * 16, "rgba(247,247,243,0.35)");
    body.pose = Math.floor(f.t / 6) % 2 ? POSES.hit : POSES.jump;
    ctx.save();
    ctx.translate(128, 90);
    ctx.rotate(f.t * 0.22);
    ctx.translate(-128, -90);
    drawFighter(ctx, body, false);
    ctx.restore();
    if (f.t > 20 && Math.floor(f.t / 12) % 2) shadowText(ctx, "LONG WAY DOWN", 128, H - 22, PAL.ivory, 2, 0.5);
    return;
  }
  // The alley: pavement, and a dumpster full of bags to land in
  const ground = H - 22;
  rect(ctx, 0, ground, W, 22, "#1c1f2a");
  rect(ctx, 0, ground, W, 2, "#343846");
  const top = ground - 34;
  const hit = f.t >= LAND_AT;
  if (!hit) {
    body.y = -30 + (f.t / LAND_AT) * (top + 30);
    body.pose = POSES.hit;
    drawFighter(ctx, body, false);
  }
  const squash = hit ? Math.max(0, 4 - (f.t - LAND_AT) * 0.5) : 0;
  for (let i = 0; i < 5; i++) rect(ctx, 100 + i * 12, top - 6 + squash + (i % 2) * 2, 13, 10, i % 2 ? "#0c0e18" : "#191c28");
  rect(ctx, 92, top + squash, 72, 34 - squash, "#1f5a3a");
  rect(ctx, 92, top + squash, 72, 4, "#2c7a50");
  rect(ctx, 96, top + 12, 64, 2, "#174630");
  rect(ctx, 96, top + 22, 64, 2, "#174630");
  rect(ctx, 98, ground - 3, 8, 5, "#05060c");
  rect(ctx, 150, ground - 3, 8, 5, "#05060c");
  if (hit) {
    // A boot sticking out, stars going round, and the call
    rect(ctx, 132, top - 12 + squash, 6, 10, ROSTER[f.loser.id].look.pants);
    rect(ctx, 130, top - 15 + squash, 10, 4, PAL.ink);
    for (let i = 0; i < 4; i++) {
      const a = f.t * 0.12 + (i * Math.PI) / 2;
      rect(ctx, 128 + Math.cos(a) * 26 - 1, top - 24 + Math.sin(a) * 6, 3, 3, i % 2 ? PAL.ivory : "#f0c541");
    }
    if (f.t < LAND_AT + 18) shadowText(ctx, "CLANG!", 190, top - 18, "#f0c541", 2, 0.5);
    shadowText(ctx, "ROOFTOP", 128, 22, PAL.ivory, 5, 0.5, PAL.cobaltDark);
    shadowText(ctx, "K.O.", 128, 54, PAL.red, 7, 0.5, "#05060c");
  }
}

/** Who took the round, said to the player: "YOU WIN" against the CPU, "PLAYER n WINS" in versus. */
function verdict(who: number, what: string) {
  if (cpu) return who === 0 ? `YOU WIN ${what}` : `YOU LOSE ${what}`;
  return `PLAYER ${who + 1} WINS`;
}

function draw(ctx: Ctx) {
  ctx.save();
  if (shake > 0) ctx.translate(Math.round((hash(frame) - 0.5) * shake * 2), Math.round((hash(frame + 9) - 0.5) * shake));
  if (finish && (finish.stage === "fall" || finish.stage === "land")) {
    drawFall(ctx, finish);
    ctx.restore();
    return;
  }
  roof().draw(ctx, frame);
  if (phase === "title") {
    ctx.restore();
    // The roster takes turns squaring up under the title
    const turn = Math.floor(frame / 300);
    const breathe = Math.floor(frame / 22) % 2 ? POSES.idle : POSES.idle2;
    const fin = { frame, rim: roof().rim };
    drawFigure(ctx, ROSTER[turn % 4].look, breathe, 1, 34, FLOOR, fin);
    drawFigure(ctx, ROSTER[(turn + 1 + (Math.floor(turn / 4) % 3)) % 4].look, breathe, -1, W - 34, FLOOR, fin);
    rect(ctx, 0, 0, W, 132, "rgba(5,6,12,0.35)");
    shadowText(ctx, "ROOFTOP", 128, 26, PAL.ivory, 8, 0.5, PAL.cobaltDark);
    shadowText(ctx, "RUMBLE", 128, 72, PAL.cobalt, 8, 0.5, "#05060c");
    text(ctx, "WIN IT. THEN THROW THEM OFF.", 128, 120, PAL.ivory, 1, 0.5);
    if (Math.floor(frame / 30) % 2) shadowText(ctx, "PRESS START", 128, 150, PAL.ivory, 2, 0.5);
    text(ctx, "RECTANGLE'S ARCADE", 128, H - 9, "#8f9ad0", 1, 0.5);
    return;
  }
  if (phase === "menu") {
    ctx.restore();
    const breathe = Math.floor(frame / 22) % 2 ? POSES.idle : POSES.idle2;
    const [me, them] = [ROSTER[menu.picks[0]], ROSTER[menu.picks[1]]];
    rect(ctx, 0, 0, W, 130, "rgba(5,6,12,0.72)");
    shadowText(ctx, "PICK YOUR FIGHT", 128, 14, PAL.ivory, 3, 0.5, PAL.cobaltDark);
    menu.draw(ctx);
    drawFigure(ctx, me.look, breathe, 1, 44, FLOOR, { frame, rim: roof().rim });
    drawFigure(ctx, them.look, breathe, -1, W - 44, FLOOR, { frame, rim: roof().rim, alt: me === them });
    shadowText(ctx, "VS", 128, 140, PAL.red, 4, 0.5);
    for (const [f, y] of [[me, 172], [them, 181]] as const) {
      const w = textWidth(f.call);
      rect(ctx, 126 - w / 2, y - 2, w + 4, 10, "rgba(5,6,12,0.7)");
      text(ctx, f.call, 128, y, f === me ? "#7fb0ff" : "#ff9a9e", 1, 0.5);
    }
    if (Math.floor(frame / 30) % 2) shadowText(ctx, "PRESS START", 128, H - 14, PAL.ivory, 1, 0.5);
    return;
  }
  // The fighter who acted last is drawn in front.
  const order = bodies[0].action === "attack" ? [bodies[1], bodies[0]] : [bodies[0], bodies[1]];
  for (const b of order) drawFighter(ctx, b);
  for (const s of shots) {
    if (s.board) {
      drawBoard(ctx, s.x, s.y, Math.sign(s.vx), frame);
      continue;
    }
    const dir = Math.sign(s.vx);
    for (let i = 1; i < 5; i++) {
      const r = 6 - i;
      rect(ctx, s.x - dir * i * 7, s.y - r + Math.sin(frame * 0.6 + i) * 2, 6, r * 2, i % 2 ? PAL.cobalt : PAL.cobaltDark);
    }
    rect(ctx, s.x - 5, s.y - 8, 10, 16, PAL.cobalt);
    const flick = frame % 4 < 2;
    rect(ctx, s.x - 7, s.y - 5, 14, 10, flick ? PAL.cobalt : "#7fb0ff");
    rect(ctx, s.x - 4, s.y - 3, 8, 6, PAL.ivory);
  }
  for (const s of sparks) {
    const r = 3 + s.t;
    const c = s.block ? "#9fd0ff" : s.t < 5 ? "#ffffff" : "#f0c541";
    rect(ctx, s.x - r, s.y - 1, r * 2, 2, c);
    rect(ctx, s.x - 1, s.y - r, 2, r * 2, c);
    for (const k of [-1, 1]) for (let i = 2; i < r; i += 2) for (const m of [-1, 1]) rect(ctx, s.x + k * i * 0.7, s.y + m * i * 0.7, 2, 2, c);
  }
  bits.draw(ctx);
  ctx.restore();
  drawHud(ctx);

  if (phase === "intro") {
    if (phaseT < 60) shadowText(ctx, round >= 3 ? "LAST ROUND" : `ROUND ${round}`, 128, 84, PAL.ivory, round >= 3 ? 4 : 5, 0.5, PAL.cobaltDark);
    else shadowText(ctx, "FIGHT!", 128, 80, PAL.cobalt, 7, 0.5, "#05060c");
  } else if (phase === "ko") {
    if (phaseT < 70) shadowText(ctx, banner, 128, 78, PAL.red, banner.length > 4 ? 6 : 8, 0.5, "#05060c");
    else {
      const [a, b] = bodies;
      const w = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
      shadowText(ctx, w ? verdict(w.who, `ROUND ${round}`) : "DRAW", 128, 84, PAL.ivory, 4, 0.5, PAL.cobaltDark);
    }
  } else if (phase === "finish" && finish) {
    const { loser, stage, t } = finish;
    if (stage === "dizzy") {
      // Stars round the loser's head, and the invitation
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.14 + (i * Math.PI * 2) / 3;
        rect(ctx, loser.x + Math.cos(a) * 11 - 1, loser.y - 70 + Math.sin(a) * 3, 3, 3, i ? PAL.ivory : "#f0c541");
      }
      if (t < 40) shadowText(ctx, "K.O.", 128, 70, PAL.red, 8, 0.5, "#05060c");
      else {
        if (Math.floor(frame / 16) % 2) shadowText(ctx, "THROW THEM OFF!", 128, 58, PAL.ivory, 3, 0.5, PAL.cobaltDark);
        shadowText(ctx, "GET CLOSE - PRESS ANY BUTTON", 128, 82, "#8f9ad0", 1, 0.5);
        const left = Math.max(0, 1 - t / FINISH_WINDOW);
        rect(ctx, 78, 92, 100, 3, PAL.ink);
        rect(ctx, 78, 92, 100 * left, 3, PAL.cobalt);
      }
    }
  } else if (phase === "match") {
    rect(ctx, 0, 0, W, H, "rgba(5,6,12,0.6)");
    const w = bodies[0].wins > bodies[1].wins ? 0 : 1;
    // One player: it's about you. Two players: say who.
    const [big, small] = cpu ? (w === 0 ? ["YOU WIN!", "THE ROOFTOP IS YOURS"] : ["YOU LOSE", `${ROSTER[bodies[1].id].name} KEEPS THE ROOFTOP`]) : [`PLAYER ${w + 1}`, "WINS THE FIGHT"];
    shadowText(ctx, big, 128, 62, w === 0 || !cpu ? PAL.cobalt : PAL.red, 7, 0.5, "#05060c");
    shadowText(ctx, small, 128, 112, PAL.ivory, 2, 0.5);
    if (Math.floor(frame / 30) % 2) text(ctx, "PRESS START", 128, 160, PAL.ivory, 2, 0.5);
  }
}

export const fighter: Game = {
  title: "Rooftop Rumble",
  controls: {
    stick: "Blocks are held, and only stop attacks at their own height. Down, then forward + high punch is each fighter's special move. Win the fight by K.O., then get close and press any button to throw them off the roof.",
    stickShort: "Move, jump, crouch",
    buttons: ["High punch", "High block", "High kick", "Low punch", "Low block", "Low kick"],
  },
  reset() {
    phase = "title";
    phaseT = 0;
    shake = 0;
    freeze = 0;
    slow = 0;
    finish = null;
  },
  stage: () => (phase === "title" || phase === "menu" ? phase : phase === "match" ? "over" : "play"),
  menu,
  step,
  draw,
};
