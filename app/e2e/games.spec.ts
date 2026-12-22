import { expect, test } from "@playwright/test";
import type { Controls } from "@/components/games/arcadeInput";
import { STEP, createRunner, type Game } from "@/games/engine";
import { onCue, setCues } from "@/games/cues";
import { demoState, fighter, fighterState } from "@/games/fighter";
import { racer, racerLine, racerState } from "@/games/racer";
import { onGameResult, type GameResult } from "@/games/results";

/** The cabinet games' rules, played step by step without a screen. */

const blank = (): Controls => ({ x: 0, y: 0, buttons: [false, false, false, false, false, false], start: false, tapped: Array(7).fill(false), special: false });

function seat(game: Game) {
  const runner = createRunner(game);
  runner.reset();
  const live: [Controls, Controls] = [blank(), blank()];
  const results: GameResult[] = [];
  onGameResult((r) => results.push(r));
  const steps = (n: number, hands?: (c: Controls, i: number) => void) => {
    for (let i = 0; i < n; i++) {
      hands?.(live[0], i);
      runner.advance(STEP * 1.0001, live, 1);
    }
  };
  const start = () => {
    live[0].tapped[6] = true;
    steps(2);
  };
  return { runner, live, results, steps, start };
}

for (const game of [fighter, racer])
  test(`${game.title}: title, menu, play, pause and quit`, () => {
    const { runner, steps, start } = seat(game);
    expect(game.stage()).toBe("title");
    // Nothing to hold before a game is under way
    runner.pause();
    expect(runner.paused).toBe(false);
    start();
    expect(game.stage()).toBe("menu");
    start();
    expect(game.stage()).toBe("play");
    steps(30);
    start();
    expect(runner.paused).toBe(true);
    start();
    expect(runner.paused).toBe(false);
    runner.pause();
    steps(2, (c) => (c.y = -1));
    steps(2, (c) => (c.y = 0));
    start();
    // Start always resumes; a button picks the row the stick went to
    expect(runner.paused).toBe(false);
    runner.pause();
    steps(2, (c) => (c.y = -1));
    steps(1, (c) => (c.tapped[0] = true));
    expect(game.stage()).toBe("title");
  });

test("the menu answers to a finger", () => {
  const { runner, live, steps, start } = seat(fighter);
  start();
  const before = fighter.menu.picks[2];
  runner.tap(222, 92, live[0]);
  expect(fighter.menu.picks[2]).toBe((before + 1) % 4);
  runner.tap(104, 92, live[0]);
  expect(fighter.menu.picks[2]).toBe(before);
  // Anywhere below the choices: go
  runner.tap(128, 180, live[0]);
  steps(1);
  expect(fighter.stage()).toBe("play");
});

test("a fight on easy can be won, and counts", () => {
  const { results, steps, start } = seat(fighter);
  start();
  fighter.menu.picks = [2, 0, 1, 0];
  start();
  for (let i = 0; i < 400 && !results.length; i++) steps(60, (c, k) => ((c.x = 1), k % 14 === 0 && (c.tapped[2] = true)));
  expect(results).toHaveLength(1);
  expect(results[0].game).toBe("rumble");
});

test("practice never ends and never counts", () => {
  const { results, steps, start } = seat(fighter);
  start();
  fighter.menu.picks = [0, 1, 0, 0];
  start();
  steps(60 * 90, (c, k) => ((c.x = 1), k % 14 === 0 && (c.tapped[2] = true), k % 200 === 0 && (c.special = true)));
  expect(fighter.stage()).toBe("play");
  expect(results).toHaveLength(0);
});

for (const [circuit, ranked] of [[0, true], [1, false]] as const)
  test(`circuit ${circuit + 1}: its time ${ranked ? "is" : "is not"} a record`, () => {
    const { results, steps, start } = seat(racer);
    start();
    racer.menu.picks = [circuit, 0, 0, 0, 1];
    start();
    // Flat out against the outside kerb still gets there
    for (let i = 0; i < 600 && !results.length; i++) steps(60, (c, k) => ((c.buttons[3] = true), (c.x = k % 2 ? 1 : 0)));
    expect(results).toHaveLength(1);
    const [r] = results;
    if (r.game !== "drive") throw new Error("not a race");
    expect(r.place).toBeGreaterThanOrEqual(1);
    if (ranked) expect(r.steps).toBeGreaterThan(20 * 60);
    else expect(r.steps).toBeNull();
  });

test("a punch from a crouch is an uppercut: it lifts them off the floor", () => {
  for (const button of [0, 3]) {
    const { runner, steps, start } = seat(fighter);
    start();
    fighter.menu.picks = [0, 1, 0, 0];
    start();
    // Walk up to a rival that only stands there, crouch, punch
    steps(110);
    steps(70, (c) => (c.x = 1));
    steps(6, (c) => ((c.x = 0), (c.y = -1)));
    const before = fighterState()[1];
    steps(1, (c) => (c.tapped[button] = true));
    let top = before.y;
    steps(60, () => (top = Math.min(top, fighterState()[1].y)));
    expect(before.y - top).toBeGreaterThan(50);
    expect(fighterState()[1].action).toBe("down");
    runner.reset();
  }
});

test("left alone, the cabinet plays demo fights that never count, on every rooftop", () => {
  const { runner, live, results, steps, start } = seat(fighter);
  const cues: string[] = [];
  setCues(true);
  const off = onCue((c) => cues.push(c));
  const seen = new Set<string>();
  for (let i = 0; i < 60 * 150; i++) {
    steps(1);
    const d = demoState();
    if (d) seen.add(`${d.roof} ${d.phase}`);
    expect(fighter.stage()).toBe("title");
  }
  off();
  setCues(false);
  for (const roof of ["DOWNTOWN", "HARBOUR"]) for (const phase of ["fight", "finish"]) expect(seen).toContain(`${roof} ${phase}`);
  expect(results).toHaveLength(0);
  expect(cues).toHaveLength(0);
  // Start, or a finger, cuts it short and goes to the choices
  for (let i = 0; i < 2000 && !demoState(); i++) steps(1);
  runner.tap(128, 100, live[0]);
  steps(1);
  expect(fighter.stage()).toBe("menu");
  expect(demoState()).toBeNull();
  start();
  expect(fighter.stage()).toBe("play");
});

test("three shots of nitro a race, one at a time", () => {
  const { live, steps, start } = seat(racer);
  start();
  racer.menu.picks = [0, 0, 0, 2, 1];
  start();
  steps(160, (c) => (c.buttons[3] = true));
  expect(racerState()[0]).toMatchObject({ shell: 2, nitro: 3 });
  const tap = () => {
    live[0].tapped[0] = true;
    steps(1);
  };
  for (const left of [2, 1, 0]) {
    tap();
    expect(racerState()[0]).toMatchObject({ nitro: left });
    // Again while it burns: nothing is wasted
    tap();
    expect(racerState()[0]).toMatchObject({ nitro: left });
    steps(90);
    expect(racerState()[0].boost).toBe(0);
  }
  tap();
  expect(racerState()[0]).toMatchObject({ nitro: 0, boost: 0 });
});

test("every car can win on normal", () => {
  // Traffic makes a single race a matter of luck: a dozen each, with the nitro spent at different moments
  for (let car = 0; car < 4; car++) {
    let wins = 0;
    for (let v = 0; v < 12; v++) {
      const { results, steps, start } = seat(racer);
      start();
      racer.menu.picks = [v % 2, (v >> 1) % 2, 1, car, 1];
      start();
      let n = 0;
      while (!results.length && n < 12000)
        steps(1, (c) => {
          c.buttons[3] = true;
          c.x = racerLine();
          if (++n % (200 + v * 37) === 0) c.tapped[0] = true;
        });
      const [r] = results;
      if (r?.game !== "drive") throw new Error("the race never ended");
      if (r.place === 1) wins++;
    }
    expect(wins, `car ${car}`).toBeGreaterThanOrEqual(6);
  }
});

test("kicks: high and low, from a crouch, and spinning with the stick back", () => {
  const thrown = (x: number, y: number, button: number) => {
    const { steps, start } = seat(fighter);
    start();
    fighter.menu.picks = [0, 1, 0, 0];
    start();
    steps(110);
    steps(3, (c) => ((c.x = x), (c.y = y)));
    steps(1, (c) => (c.tapped[button] = true));
    return fighterState()[0].move;
  };
  expect(thrown(0, 0, 2)).toBe("highKick");
  expect(thrown(0, 0, 5)).toBe("lowKick");
  for (const button of [2, 5]) {
    expect(thrown(-1, 0, button)).toBe("spinHigh");
    expect(thrown(0, -1, button)).toBe("crouchKick");
    expect(thrown(-1, -1, button)).toBe("spinLow");
  }
});

test("specials take stamina, and there are three a round", () => {
  const { steps, start } = seat(fighter);
  start();
  fighter.menu.picks = [0, 2, 1, 0];
  start();
  steps(110);
  const ask = () => {
    steps(1, (c) => (c.special = true));
    return fighterState()[0].move === "throwFire";
  };
  expect(ask()).toBe(true);
  expect(fighterState()[0].specials).toBe(2);
  expect(fighterState()[0].stamina).toBeLessThan(5);
  // Out of breath: nothing comes out, and nothing is spent
  steps(45);
  if (fighterState()[0].action !== "attack") expect(ask()).toBe(false);
  expect(fighterState()[0].specials).toBe(2);
});

test("the menu does not slip to another row while the stick is held across", () => {
  const { steps, start } = seat(fighter);
  start();
  fighter.menu.row = 1;
  fighter.menu.picks = [0, 1, 2, 0];
  steps(4, (c) => ((c.x = 1), (c.y = 0)));
  steps(4, (c) => ((c.x = 1), (c.y = 1)));
  steps(4, (c) => ((c.x = 0), (c.y = 0)));
  expect(fighter.menu.row).toBe(1);
  expect(fighter.menu.picks[1]).toBe(2);
  // Straight into a corner: neither
  steps(4, (c) => ((c.x = -1), (c.y = -1)));
  steps(2, (c) => ((c.x = 0), (c.y = 0)));
  expect([fighter.menu.row, fighter.menu.picks[1]]).toEqual([1, 2]);
  // Held on, it goes on
  steps(60, (c) => (c.x = 1));
  steps(2, (c) => (c.x = 0));
  expect(fighter.menu.picks[1]).not.toBe(3);
});
