"use client";

import { useCallback, useEffect, useRef } from "react";
import { H, W, type Ctx } from "@/games/engine";
import { drawEnding, type EndingLook } from "@/games/ending";
import { drawFinisher, drawMove, type MoveId } from "@/games/fighter";
import { ROOFS } from "@/games/fighterArt";
import { drawPostcard } from "@/games/racer";
import { carSprite, drawFlames } from "@/games/racerArt";

/**
 * Pieces of the cabinet games for the styleguide, drawn by the games' own
 * code: a change there shows here by itself. Each runs only while it is on
 * screen, and stands still for visitors who prefer less motion.
 */

/** `still`: the step shown when nothing moves. */
function Pixels({ w, h, label, still, moving = true, paint }: { w: number; h: number; label: string; still: number; moving?: boolean; paint: (ctx: Ctx, clock: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    const show = (clock: number) => {
      ctx.clearRect(0, 0, w, h);
      paint(ctx, clock);
    };
    show(still);
    if (!moving || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let from = 0;
    let last = -1;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      from ||= now;
      // The games' own 60 steps a second, painted at half that
      const clock = Math.floor((now - from) / 33) * 2;
      if (clock !== last) show(clock);
      last = clock;
    };
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      if (e.isIntersecting) raf = requestAnimationFrame(tick);
    });
    seen.observe(canvas);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [w, h, still, moving, paint]);
  return <canvas ref={ref} width={w} height={h} role="img" aria-label={label} className="block w-full border border-line rounded-xs" style={{ aspectRatio: `${w} / ${h}`, imageRendering: "pixelated", background: "#12162b" }} />;
}

export function MoveArt({ fighter, move, label, still = 20 }: { fighter: number; move: MoveId | null; label: string; still?: number }) {
  const paint = useCallback((ctx: Ctx, clock: number) => drawMove(ctx, fighter, move, 44, 90, clock), [fighter, move]);
  return <Pixels w={100} h={100} label={label} still={still} paint={paint} />;
}
export function RoofArt({ roof }: { roof: number }) {
  const paint = useCallback((ctx: Ctx, clock: number) => ROOFS[roof].draw(ctx, clock), [roof]);
  return <Pixels w={W} h={H} label={`${ROOFS[roof].name} rooftop`} still={90} paint={paint} />;
}
export function FinisherArt({ roof, loser }: { roof: number; loser: number }) {
  const paint = useCallback((ctx: Ctx, clock: number) => drawFinisher(ctx, roof, loser, clock % 300), [roof, loser]);
  return <Pixels w={W} h={H} label={`The finisher from the ${ROOFS[roof].name} rooftop`} still={250} paint={paint} />;
}
export function CarArt({ shell, color, label, nitro = false }: { shell: number; color: string; label: string; nitro?: boolean }) {
  const paint = useCallback((ctx: Ctx, clock: number) => {
    ctx.drawImage(carSprite(shell, color, 0, false, nitro), 12, 8);
    // A shot of nitro every few seconds
    const left = 1 - (clock % 260) / 80;
    if (nitro && left > 0) drawFlames(ctx, shell, 40, 42, 56, left, clock);
  }, [shell, color, nitro]);
  return <Pixels w={80} h={50} label={label} still={200} moving={nitro} paint={paint} />;
}
export function RaceArt({ circuit, rain, car, label }: { circuit: number; rain: boolean; car: number; label: string }) {
  const paint = useCallback((ctx: Ctx) => drawPostcard(ctx, circuit, rain, car), [circuit, rain, car]);
  return <Pixels w={W} h={H} label={label} still={0} moving={false} paint={paint} />;
}
/** The screens after a game, with made-up scores. */
const AFTER: Record<"name" | "board", EndingLook> = {
  name: { screen: "name", letters: "DAN", slot: 1, choice: 0, heading: "YOUR TIME 1:21.40", standing: null, note: "", clock: 0 },
  board: {
    screen: "board", letters: "DAN", slot: 0, choice: 0, heading: "NIGHT DRIVE - FASTEST RACE", note: "", clock: 0,
    standing: {
      rows: [["IVY", "1:14.02"], ["night_owl", "1:15.66"], ["KOB", "1:17.31"], ["MAX", "1:18.90"], ["ollie", "1:19.24"], ["ZED", "1:20.08"]].map(([name, score]) => ({ name, score })),
      place: 9, of: 31, mine: { name: "DAN", score: "1:21.40" },
    },
  },
};
export function AfterArt({ screen, label }: { screen: "name" | "board"; label: string }) {
  const paint = useCallback((ctx: Ctx, clock: number) => drawEnding(ctx, { ...AFTER[screen], clock }), [screen]);
  return <Pixels w={W} h={H} label={label} still={40} paint={paint} />;
}
