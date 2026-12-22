"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CanvasTexture, LinearFilter, NearestFilter, SRGBColorSpace } from "three";
import { live } from "@/components/games/arcadeInput";
import { machine } from "@/games/machine";
import { useArcade, type CabinetId } from "@/stores/arcade";

/** Draw the frame and flag the texture for upload (module-level: hook values aren't mutated in render scope). */
function show(m: ReturnType<typeof machine>, texture: CanvasTexture) {
  m.paint();
  texture.needsUpdate = true;
}

/**
 * The picture on one cabinet's screen: its game, drawn into a canvas
 * texture (shown on a flat plane in the bezel's window, see ArcadeArt.tsx).
 *
 * While the cabinet is being played the game runs on the players' input;
 * otherwise it idles on its title screen (redrawn at a third of the frame
 * rate — nobody is looking closely). Leaving the cabinet resets the game.
 * Played full screen on a phone, the game is run by ArcadePlay instead.
 */
export function useGameScreen(cabinet: CabinetId) {
  const { texture, m } = useMemo(() => {
    const m = machine(cabinet);
    const t = new CanvasTexture(m.canvas);
    t.magFilter = NearestFilter;
    t.minFilter = LinearFilter;
    t.colorSpace = SRGBColorSpace;
    return { texture: t, m };
  }, [cabinet]);

  const wasActive = useRef(false);
  const tick = useRef(0);
  useFrame((_, dt) => {
    const state = useArcade.getState();
    const active = state.cabinet === cabinet;
    if (active) {
      if (!state.fullscreen) m.play(dt, live, state.players);
    } else {
      if (wasActive.current) m.runner.reset();
      m.runner.idle(dt);
    }
    wasActive.current = active;
    if (!active && tick.current++ % 3) return;
    show(m, texture);
  });
  return texture;
}
