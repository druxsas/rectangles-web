import type { Controls } from "@/components/games/arcadeInput";
import { cue } from "@/games/cues";
import type { Ending } from "@/games/ending";

/**
 * Tiny engine for the cabinet games.
 *
 * Every game draws into a 256 × 216 canvas (16-bit console resolution, in
 * the proportions of the cabinet's screen) and advances in fixed 1/60 s steps, so
 * it plays the same at any display refresh rate. A game is a plain object:
 * add one by implementing `Game` and listing it in games/index.ts.
 */

export const W = 256;
/** 256 × 216: the proportions of the cabinet's screen opening. */
export const H = 216;
export const STEP = 1 / 60;

export type Ctx = CanvasRenderingContext2D;

/** One player's controls for this step, with "just pressed" edges. */
export type Pad = {
  x: number;
  y: number;
  /** Top row left→right (0–2), bottom row left→right (3–5). */
  held: boolean[];
  pressed: boolean[];
  start: boolean;
  startPressed: boolean;
  /** A special move asked for with one button (touch controls); with a stick it takes a motion. */
  special: boolean;
};

/** Where a game is: its title, choosing what to play, playing (can be paused), or showing how it went. */
export type Stage = "title" | "menu" | "play" | "over";

export type Game = {
  title: string;
  /** For the setup window: how to play, what the stick does, and what the six buttons do (top row, then bottom row; "—" = unused). */
  controls: { stick: string; stickShort: string; buttons: string[] };
  /** Back to the title screen. */
  reset(): void;
  stage(): Stage;
  /** The choices on screen while `stage()` is "menu". */
  menu: Menu;
  /** Initials, ranking and another go, after a game against the CPU. */
  over: Ending;
  /** Advance one 1/60 s step. `players` is how many humans are playing. */
  step(pads: [Pad, Pad], players: 1 | 2): void;
  /** Draw the current frame. */
  draw(ctx: Ctx): void;
  /** Whether player 1's special can be used now, for its button on touch controls. */
  special?(): boolean;
  /** The player's engine, for its sound: speed 0–1, or null when there is none running. */
  engine?(): { speed: number; boost: boolean } | null;
};

const blankPad = (): Pad => ({ x: 0, y: 0, held: Array(6).fill(false), pressed: Array(6).fill(false), start: false, startPressed: false, special: false });

/** Turns the raw live controls into per-step pads with edges, at a fixed timestep. */
export function createRunner(game: Game) {
  const pads: [Pad, Pad] = [blankPad(), blankPad()];
  let acc = 0;
  let paused = false;
  const pauseMenu = createMenu([{ label: "RESUME" }, { label: "QUIT" }], 92);
  const setPaused = (value: boolean) => {
    if (paused === value || (value && game.stage() !== "play")) return;
    paused = value;
    pauseMenu.row = 0;
    cue("pause");
  };
  const pick = () => {
    if (pauseMenu.row === 1) game.reset();
    setPaused(false);
  };
  return {
    get paused() {
      return paused;
    },
    pause: () => setPaused(true),
    /** Someone has walked away: back to the title. */
    reset() {
      paused = false;
      game.reset();
    },
    /** A finger on the picture, in its own pixels. */
    tap(x: number, y: number, live: Controls) {
      if (paused) {
        if (pauseMenu.tap(x, y)) pick();
      } else if (game.stage() === "menu") {
        if (game.menu.tap(x, y)) live.tapped[6] = true;
      } else if (game.over.active()) game.over.tap(x, y);
      else if (game.stage() !== "play") live.tapped[6] = true;
    },
    draw(ctx: Ctx) {
      game.draw(ctx);
      if (!paused) return;
      rect(ctx, 0, 0, W, H, "rgba(5,6,12,0.72)");
      shadowText(ctx, "PAUSED", 128, 44, PAL.cobalt, 6, 0.5, "#05060c");
      pauseMenu.draw(ctx);
    },
    /** Feed real time; runs as many fixed steps as fit (capped, so a stalled tab doesn't fast-forward). */
    advance(dt: number, live: [Controls, Controls], players: 1 | 2) {
      acc = Math.min(acc + dt, STEP * 5);
      while (acc >= STEP) {
        acc -= STEP;
        for (const p of [0, 1] as const) {
          const src = live[p];
          const pad = pads[p];
          pad.x = src.x;
          pad.y = src.y;
          for (let i = 0; i < 6; i++) {
            pad.pressed[i] = src.tapped[i] || (src.buttons[i] && !pad.held[i]);
            pad.held[i] = src.buttons[i];
          }
          pad.startPressed = src.tapped[6] || (src.start && !pad.start);
          pad.start = src.start;
          pad.special = src.special;
          src.special = false;
          src.tapped.fill(false);
        }
        if (paused) {
          if (pads[0].startPressed || pads[1].startPressed) setPaused(false);
          else if (pauseMenu.step(pads[0])) pick();
          continue;
        }
        if (game.stage() === "play" && (pads[0].startPressed || pads[1].startPressed)) {
          setPaused(true);
          continue;
        }
        game.step(pads, players);
      }
    },
    /** Idle step with nobody at the controls (title / attract screen). */
    idle(dt: number) {
      acc = Math.min(acc + dt, STEP * 5);
      const none: [Pad, Pad] = [blankPad(), blankPad()];
      while (acc >= STEP) {
        acc -= STEP;
        game.step(none, 1);
      }
    },
  };
}

// ----------------------------------------------------------------
// Menus
// ----------------------------------------------------------------
export type MenuRow = {
  label: string;
  /** What it can be; a row without values is just picked. */
  values?: string[];
  /** Left out of the menu for now. */
  hidden?: () => boolean;
};

/**
 * The stick as a way of choosing: one step per push. Until it lets go nothing
 * across it counts, so changing a value does not slip to the row above; held
 * on, it repeats.
 */
export function createStick() {
  let lock: { axis: "x" | "y"; way: number; time: number } | null = null;
  return (pad: Pad): { x: number; y: number } => {
    if (lock && pad[lock.axis] !== lock.way) lock = null;
    if (lock) {
      lock.time++;
      if (lock.time <= 28 || lock.time % 9) return { x: 0, y: 0 };
      return lock.axis === "x" ? { x: lock.way, y: 0 } : { x: 0, y: lock.way };
    }
    // One way or the other: a corner says neither
    if (!pad.x === !pad.y) return { x: 0, y: 0 };
    lock = pad.x ? { axis: "x", way: pad.x, time: 0 } : { axis: "y", way: pad.y, time: 0 };
    return { x: pad.x, y: pad.y };
  };
}

/**
 * A list of choices: up and down pick a row, left and right change it, any
 * button or Start goes on. Fingers tap the rows themselves.
 */
export function createMenu(rows: MenuRow[], top: number, gap = 18) {
  const stick = createStick();
  const menu = {
    row: 0,
    /** Index of the value chosen in each row. */
    picks: rows.map(() => 0),
    shown: () => rows.map((r, i) => i).filter((i) => !rows[i].hidden?.()),
    change(i: number, by: number) {
      const n = rows[i].values?.length ?? 0;
      if (n < 2) return;
      menu.picks[i] = (menu.picks[i] + by + n) % n;
      cue("move");
    },
    /** True when the choice is made. */
    step(pad: Pad) {
      const shown = menu.shown();
      if (!shown.includes(menu.row)) menu.row = shown[0];
      const { x: dx, y: dy } = stick(pad);
      if (dy) {
        const k = shown.indexOf(menu.row);
        menu.row = shown[(k - dy + shown.length) % shown.length];
        cue("move");
      } else if (dx) menu.change(menu.row, dx);
      return pad.startPressed || pad.pressed.some(Boolean);
    },
    tap(x: number, y: number) {
      const shown = menu.shown();
      const k = Math.floor((y - top + gap / 2 - 5) / gap);
      if (k < 0) return false;
      // Under the last row: go.
      if (k >= shown.length) return true;
      menu.row = shown[k];
      if (!rows[menu.row].values) return true;
      menu.change(menu.row, x < 150 ? -1 : 1);
      return false;
    },
    draw(ctx: Ctx) {
      menu.shown().forEach((i, k) => {
        const y = top + k * gap;
        const on = i === menu.row;
        const { label, values } = rows[i];
        if (on) rect(ctx, 20, y - 5, 216, 15, "rgba(22,93,250,0.45)");
        if (!values) return text(ctx, label, 128, y - 1, on ? PAL.ivory : "#8f9ad0", 1, 0.5);
        text(ctx, label, 28, y - 1, on ? PAL.ivory : "#8f9ad0");
        text(ctx, values[menu.picks[i]], 163, y - 1, on ? PAL.ivory : "#c5cbea", 1, 0.5);
        if (values.length > 1) {
          text(ctx, "<", 104, y - 1, on ? "#7fb0ff" : "#5a628a");
          text(ctx, ">", 222, y - 1, on ? "#7fb0ff" : "#5a628a");
        }
      });
    },
  };
  return menu;
}
export type Menu = ReturnType<typeof createMenu>;

/** A drawing surface of its own, made on first use (there is no document on the server). */
export function surface(w: number, h: number) {
  let made: Ctx | null = null;
  return () => {
    if (!made) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      made = c.getContext("2d")!;
      made.imageSmoothingEnabled = false;
    }
    return made;
  };
}

/** `hex` made darker (under 1) or lighter (over 1). */
const shades = new Map<string, string>();
export function shade(hex: string, by: number) {
  const key = hex + by;
  let made = shades.get(key);
  if (!made) {
    const n = parseInt(hex.slice(1), 16);
    // Back to hex, so a shade can be shaded again.
    const c = (v: number) => Math.round(by <= 1 ? v * by : v + (255 - v) * (by - 1)).toString(16).padStart(2, "0");
    made = `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
    shades.set(key, made);
  }
  return made;
}

/** 4 × 4 ordered dither: how 16-bit art blends two colours without a third. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** A vertical gradient through `stops`, dithered. Slow: for layers drawn once onto a `surface`. */
export function gradient(ctx: Ctx, y: number, h: number, stops: string[]) {
  const w = ctx.canvas.width;
  const rgb = stops.map((c) => parseInt(c.slice(1), 16));
  const img = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    const at = (j / h) * (stops.length - 1);
    const k = Math.floor(at);
    for (let i = 0; i < w; i++) {
      const c = rgb[at - k > (BAYER[(j % 4) * 4 + (i % 4)] + 0.5) / 16 ? k + 1 : k];
      img.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (j * w + i) * 4);
    }
  }
  ctx.putImageData(img, 0, y);
}

/** Bits that fly off things: dust, shards, smoke, sparks. */
export type Bit = { x: number; y: number; vx: number; vy: number; g: number; life: number; size: number; color: string };
export function createBits(max = 140) {
  let bits: Bit[] = [];
  return {
    add: (b: Bit) => void (bits.length < max && bits.push(b)),
    step() {
      for (const b of bits) {
        b.x += b.vx;
        b.y += b.vy;
        b.vy += b.g;
        b.life--;
      }
      bits = bits.filter((b) => b.life > 0);
    },
    draw(ctx: Ctx) {
      for (const b of bits) {
        const s = b.life < 6 ? Math.max(1, b.size - 1) : b.size;
        rect(ctx, b.x - s / 2, b.y - s / 2, s, s, b.color);
      }
    },
    clear: () => void (bits = []),
  };
}

// ----------------------------------------------------------------
// Pixel helpers
// ----------------------------------------------------------------
export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** 5 × 7 bitmap font, rows top to bottom: crisp at any integer scale (canvas text would blur at this size). */
const GLYPHS: Record<string, string> = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110", C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11110 10001 10001 10001 10001 10001 11110", E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001", I: "01110 00100 00100 00100 00100 00100 01110",
  J: "00111 00010 00010 00010 00010 10010 01100", K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 11001 10101 10011 10001 10001 10001", O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000", Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100", U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100", W: "10001 10001 10001 10101 10101 11011 10001", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
  "0": "01110 10001 10011 10101 11001 10001 01110", "1": "00100 01100 00100 00100 00100 00100 01110", "2": "01110 10001 00001 00010 00100 01000 11111",
  "3": "11110 00001 00001 01110 00001 00001 11110", "4": "00010 00110 01010 10010 11111 00010 00010", "5": "11111 10000 11110 00001 00001 10001 01110",
  "6": "00110 01000 10000 11110 10001 10001 01110", "7": "11111 00001 00010 00100 01000 01000 01000", "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00010 01100",
  ".": "00000 00000 00000 00000 00000 01100 01100", "!": "00100 00100 00100 00100 00100 00000 00100", "-": "00000 00000 00000 11111 00000 00000 00000",
  ":": "00000 01100 01100 00000 01100 01100 00000", "/": "00001 00010 00010 00100 01000 01000 10000", "'": "00100 00100 01000 00000 00000 00000 00000",
  ">": "01000 00100 00010 00001 00010 00100 01000", "<": "00010 00100 01000 10000 01000 00100 00010", "+": "00000 00100 00100 11111 00100 00100 00000",
  "_": "00000 00000 00000 00000 00000 00000 11111", "?": "01110 10001 00001 00010 00100 00000 00100", ",": "00000 00000 00000 00000 01100 00100 01000",
};
for (const k in GLYPHS) GLYPHS[k] = GLYPHS[k].replaceAll(" ", "");

/**
 * Type sizes → pixel scale of the 5 × 7 font. Sizes 1–2 are HUD text, 3–5
 * captions and calls, 7–10 titles (a size-8 title is 35 px tall).
 */
const SCALE: Record<number, number> = { 1: 1, 2: 2, 3: 2, 4: 3, 5: 3, 6: 4, 7: 5, 8: 5, 9: 6, 10: 7 };
const px = (size: number) => SCALE[size] ?? Math.max(1, Math.round(size * 0.65));

/** Pixel scale for a string at a size, stepped down until the line fits the screen. */
function fit(s: string, size: number) {
  let k = px(size);
  while (k > 1 && s.length * 6 * k - k > W - 8) k--;
  return k;
}

export function textWidth(s: string, size = 1) {
  const k = fit(s, size);
  return s.length * 6 * k - k;
}

/** Draw text; `align` 0 = left at x, 0.5 = centred on x, 1 = right-aligned to x. */
export function text(ctx: Ctx, s: string, x: number, y: number, color: string, size = 1, align = 0) {
  const str = s.toUpperCase();
  const k = fit(str, size);
  let cx = Math.round(x - textWidth(str, size) * align);
  ctx.fillStyle = color;
  for (const ch of str) {
    const g = GLYPHS[ch];
    if (g) for (let i = 0; i < 35; i++) if (g[i] === "1") ctx.fillRect(cx + (i % 5) * k, Math.round(y) + Math.floor(i / 5) * k, k, k);
    cx += 6 * k;
  }
}

/** Text with a small drop shadow, the way 16-bit HUDs keep type readable. */
export function shadowText(ctx: Ctx, s: string, x: number, y: number, color: string, size = 1, align = 0, shadow = "#000") {
  const d = Math.min(fit(s, size), 2);
  text(ctx, s, x + d, y + d, shadow, size, align);
  text(ctx, s, x, y, color, size, align);
}

/** Deterministic pseudo-random in [0, 1) from an integer (stable backgrounds without Math.random). */
export function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export const PAL = { ink: "#0d0e10", ivory: "#f7f7f3", cobalt: "#165dfa", cobaltDark: "#0b2f8f", warm: "#ffbc7a", red: "#e5484d", night: "#0a0b1a" };
