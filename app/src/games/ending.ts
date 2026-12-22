import { cue } from "@/games/cues";
import { H, PAL, W, createStick, rect, shadowText, text, textWidth, type Ctx, type Pad } from "@/games/engine";
import { initialsOk } from "@/games/initials";
import { ranking, type GameResult, type Standing } from "@/games/results";

/**
 * What follows a game against the CPU, on the cabinet's own screen: sign it
 * with three initials (unless a profile signs it already), see the place it
 * gets in the ranking, and choose between another go and leaving.
 */

type Screen = "name" | "wait" | "board";
/** Left alone this long it gives up, in 1/60 s steps. */
const IDLE = 60 * 60;
/** How long the board waits for its answer before showing without it. */
const PATIENCE = 60 * 6;
/** Presses are not listened to right after a change of screen: they were meant for the one before. */
const SETTLE = 20;
const SHOWN = 6;

const CELL = 46;
const cellX = (i: number) => 128 + (i - 1) * CELL;

const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "TH" : (["TH", "ST", "ND", "RD"][n % 10] ?? "TH")}`;

export type EndingLook = { screen: Screen; letters: string; slot: number; refused?: boolean; choice: number; heading: string; standing: Standing | null; note: string; clock: number };

export function drawEnding(ctx: Ctx, l: EndingLook) {
  rect(ctx, 0, 0, W, H, "rgba(5,6,12,0.88)");
  if (l.screen === "name") {
    shadowText(ctx, "SIGN IT", 128, 14, PAL.cobalt, 5, 0.5, "#05060c");
    text(ctx, l.heading, 128, 44, "#c5cbea", 1, 0.5);
    for (let i = 0; i < 3; i++) {
      const x = cellX(i);
      const on = i === l.slot;
      rect(ctx, x - 19, 82, 38, 46, on ? "rgba(22,93,250,0.55)" : "rgba(143,154,208,0.16)");
      shadowText(ctx, l.letters[i], x + 1, 91, PAL.ivory, 6, 0.5, "#05060c");
      // The way up and down
      const c = on ? "#7fb0ff" : "#5a628a";
      for (let k = 0; k < 5; k++) {
        rect(ctx, x - k, 69 + k, k * 2 + 1, 1, c);
        rect(ctx, x - k, 140 - k, k * 2 + 1, 1, c);
      }
    }
    if (l.refused) text(ctx, "PICK OTHER INITIALS", 128, 158, PAL.red, 1, 0.5);
    else text(ctx, "UP / DOWN: LETTER - BUTTON: NEXT", 128, 158, "#8f9ad0", 1, 0.5);
    if (Math.floor(l.clock / 30) % 2) text(ctx, "START WHEN DONE", 128, 182, PAL.ivory, 2, 0.5);
    return;
  }
  shadowText(ctx, "RANKING", 128, 10, PAL.cobalt, 5, 0.5, "#05060c");
  text(ctx, l.heading, 128, 37, "#8f9ad0", 1, 0.5);
  if (l.screen === "wait") {
    text(ctx, "LOOKING FOR YOUR PLACE" + ".".repeat(Math.floor(l.clock / 20) % 4), 128 - textWidth("LOOKING FOR YOUR PLACE") / 2, 96, PAL.ivory);
    return;
  }
  const s = l.standing;
  if (s) {
    const row = (place: number, name: string, score: string, y: number, mine: boolean) => {
      if (mine) rect(ctx, 20, y - 4, 216, 15, "rgba(22,93,250,0.5)");
      text(ctx, String(place), 48, y, mine ? PAL.ivory : "#8f9ad0", 1, 1);
      text(ctx, name, 62, y, PAL.ivory);
      text(ctx, score, 226, y, mine ? PAL.ivory : "#c5cbea", 1, 1);
    };
    s.rows.slice(0, SHOWN).forEach((r, i) => row(i + 1, r.name, r.score, 56 + i * 15, s.place === i + 1));
    if (s.place && s.mine && s.place > SHOWN) row(s.place, s.mine.name, s.mine.score, 56 + SHOWN * 15, true);
    if (!s.rows.length) text(ctx, "NOBODY ON THE BOARD YET", 128, 90, "#c5cbea", 1, 0.5);
    if (s.place) shadowText(ctx, `YOU ARE ${ordinal(s.place)} OF ${s.of}`, 128, 163, PAL.ivory, 2, 0.5);
    else text(ctx, l.note, 128, 166, "#c5cbea", 1, 0.5);
  } else {
    text(ctx, "THE RANKING CANNOT BE REACHED", 128, 88, PAL.ivory, 1, 0.5);
    text(ctx, "YOUR GAME IS KEPT IN THIS BROWSER", 128, 104, "#8f9ad0", 1, 0.5);
  }
  ["PLAY AGAIN", "EXIT"].forEach((label, i) => {
    const x = i ? 134 : 20;
    rect(ctx, x, 186, 102, 20, l.choice === i ? PAL.cobalt : "rgba(143,154,208,0.18)");
    text(ctx, label, x + 51, 193, l.choice === i ? PAL.ivory : "#c5cbea", 1, 0.5);
  });
}

/** `title` heads the board; `note` says how to get on it, for a game that does not. */
export function createEnding({ title, note, score }: { title: string; note: string; score: (r: GameResult) => string }) {
  let screen: Screen | null = null;
  let result: GameResult | null = null;
  let letters = ["A", "A", "A"];
  let slot = 0;
  let choice = 0;
  let clock = 0;
  let quiet = 0;
  let refused = false;
  let standing: Standing | null = null;
  let picked = false;
  /** Which game an answer from the server is for: it may come after the visitor has moved on. */
  let turn = 0;
  let stick = createStick();

  const go = (to: Screen) => {
    screen = to;
    clock = 0;
    quiet = 0;
    stick = createStick();
  };
  const send = (name: string | null) => {
    const mine = ++turn;
    standing = null;
    go("wait");
    void ranking()!
      .submit(result!, name)
      .catch(() => null)
      .then((s) => {
        if (mine !== turn) return;
        standing = s;
        if (screen === "wait") {
          go("board");
          if (s?.place) cue("confirm");
        }
      });
  };
  const sign = () => {
    const name = letters.join("");
    refused = !initialsOk(name);
    if (refused) return cue("lose");
    cue("confirm");
    send(name);
  };
  const turnLetter = (i: number, by: number) => {
    letters[i] = String.fromCharCode(65 + ((letters[i].charCodeAt(0) - 65 + by + 26) % 26));
    refused = false;
    cue("move");
  };
  const press = () => {
    if (screen === "board") picked = true;
    else if (slot < 2) {
      slot++;
      cue("move");
    } else sign();
  };

  return {
    active: () => screen !== null,
    close() {
      screen = null;
      turn++;
    },
    /** Takes over once a game is done. False when there is no ranking to show, and the game just goes on. */
    open(r: GameResult) {
      const board = ranking();
      if (!board) return false;
      result = r;
      slot = 0;
      choice = 0;
      refused = false;
      picked = false;
      const before = board.last();
      if (before) letters = [...before];
      // Only what can get on the board is worth signing.
      const counts = r.game === "drive" ? r.steps !== null : r.won || before !== null;
      if (board.signed() || !counts) send(null);
      else go("name");
      return true;
    },
    /** "again" or "exit" when the visitor has chosen; "idle" when nobody is there. */
    step(pad: Pad): "again" | "exit" | "idle" | null {
      clock++;
      if (++quiet > IDLE) return "idle";
      if (screen === "wait") {
        if (clock > PATIENCE) go("board");
        return null;
      }
      const push = stick(pad);
      if (push.x || push.y || pad.pressed.some(Boolean)) quiet = 0;
      if (screen === "name") {
        if (push.y) turnLetter(slot, push.y);
        else if (push.x) {
          slot = Math.max(0, Math.min(2, slot + push.x));
          cue("move");
        } else if (clock > SETTLE && pad.startPressed) sign();
        else if (clock > SETTLE && pad.pressed.some(Boolean)) press();
        return null;
      }
      if (push.x || push.y) {
        choice = push.x ? (push.x > 0 ? 1 : 0) : 1 - choice;
        cue("move");
      }
      if (clock > SETTLE && (pad.startPressed || pad.pressed.some(Boolean))) press();
      if (!picked) return null;
      picked = false;
      cue("confirm");
      if (choice === 0) return "again";
      ranking()?.leave();
      return "exit";
    },
    /** A finger on the picture. */
    tap(x: number, y: number) {
      quiet = 0;
      if (screen === "name") {
        if (y > 150) return sign();
        const i = [0, 1, 2].find((k) => Math.abs(x - cellX(k)) < CELL / 2);
        if (i === undefined || y < 60) return;
        slot = i;
        turnLetter(i, y < 105 ? 1 : -1);
      } else if (screen === "board" && y > 176 && clock > SETTLE) {
        choice = x < 128 ? 0 : 1;
        press();
      }
    },
    /** A key of the keyboard: the initials can simply be typed. True when it was for this. */
    type(key: string, repeat = false) {
      if (screen !== "name") return false;
      const back = key === "Backspace";
      if (!back && !/^[a-z]$/i.test(key)) return false;
      if (repeat || clock <= SETTLE) return true;
      quiet = 0;
      refused = false;
      if (back) slot = Math.max(0, slot - 1);
      else {
        letters[slot] = key.toUpperCase();
        slot = Math.min(2, slot + 1);
      }
      cue("move");
      return true;
    },
    draw(ctx: Ctx) {
      if (screen) drawEnding(ctx, { screen, letters: letters.join(""), slot, refused, choice, heading: screen === "name" ? score(result!) : title, standing, note, clock });
    },
    /** For the tests. */
    state: () => ({ screen, letters: letters.join(""), slot, choice, standing, refused }),
  };
}
export type Ending = ReturnType<typeof createEnding>;
