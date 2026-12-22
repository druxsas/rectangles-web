import type { Controls } from "@/components/games/arcadeInput";
import { GAMES } from "@/games";
import { H, W, createRunner } from "@/games/engine";
import { useArcade, type CabinetId } from "@/stores/arcade";

/**
 * What runs inside a cabinet: its game and the picture it draws. There is one
 * per cabinet for the whole visit, shared by the 3D screen (useGameScreen.ts)
 * and, on a phone, the full-screen view (components/games/ArcadePlay.tsx).
 */
function build(cabinet: CabinetId) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  const game = GAMES[cabinet];
  const runner = createRunner(game);
  return {
    canvas,
    game,
    runner,
    paint() {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      runner.draw(ctx);
    },
    /** One frame of somebody playing; tells the interface where the game is. */
    play(dt: number, live: [Controls, Controls], players: 1 | 2) {
      runner.advance(dt, live, players);
      const { stage, paused, setStage } = useArcade.getState();
      if (stage !== game.stage() || paused !== runner.paused) setStage(game.stage(), runner.paused);
    },
  };
}

const machines: Partial<Record<CabinetId, ReturnType<typeof build>>> = {};
export const machine = (cabinet: CabinetId) => (machines[cabinet] ??= build(cabinet));

// Test aid, like `window.__checkout`: a whole match takes minutes at its own pace.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  (window as unknown as { __machine: unknown }).__machine = machine;
