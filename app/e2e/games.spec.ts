import { expect, test } from "@playwright/test";
import type { Controls } from "@/components/games/arcadeInput";
import { STEP, createRunner, type Game } from "@/games/engine";
import { fighter } from "@/games/fighter";
import { racer } from "@/games/racer";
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
    racer.menu.picks = [circuit, 0, 0];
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
