"use client";

import { useEffect } from "react";
import { live, padFor } from "@/components/games/arcadeInput";
import { duckEffects, play, playMusic, setEngine, setMuted, sleep, unlock } from "@/games/audio";
import { onCue, setCues } from "@/games/cues";
import { feel } from "@/games/haptics";
import { machine } from "@/games/machine";
import { useArcade } from "@/stores/arcade";
import { useListening } from "@/stores/listening";

/**
 * Sound and vibration of the cabinet being played. The game's tune starts
 * once it is past its title, and stays quiet while the shop's playlist is
 * on: then only the effects are heard, lower.
 */
export function useArcadeSound(touch: boolean) {
  const cabinet = useArcade((s) => s.cabinet);
  const muted = useArcade((s) => s.muted);

  useEffect(() => setMuted(muted), [muted]);

  useEffect(() => {
    if (cabinet === null) return;
    const { game, runner } = machine(cabinet);
    setCues(true);
    unlock();
    const off = onCue((cue) => {
      play(cue);
      const { players, inputs, pads } = useArcade.getState();
      feel(cue, touch, ([0, 1] as const).flatMap((p) => padFor(p, players, inputs, pads)?.index ?? []));
    });
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const quiet = useArcade.getState().muted || runner.paused;
      const record = useListening.getState().playing;
      duckEffects(record);
      const tune = !quiet && game.stage() !== "title" && !record;
      playMusic(tune ? (cabinet === 0 ? "rumble" : "drive") : null);
      const engine = quiet ? null : (game.engine?.() ?? null);
      setEngine(engine?.speed ?? null, engine?.boost);
    };
    tick();
    // A phone call or another tab: the game waits, and stays silent.
    const hide = () => {
      if (!document.hidden) return;
      runner.pause();
      live.forEach((c) => c.buttons.fill(false));
      sleep();
    };
    const wake = () => unlock();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      cancelAnimationFrame(raf);
      off();
      setCues(false);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      sleep();
    };
  }, [cabinet, touch]);
}

/** Speaker button, for both the setup window and the full-screen view. */
export function useMute() {
  const muted = useArcade((s) => s.muted);
  const toggle = useArcade((s) => s.toggleMuted);
  return { muted, toggle, label: muted ? "Turn the sound on" : "Turn the sound off" };
}
