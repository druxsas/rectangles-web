"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, type ReactNode } from "react";
import { MathUtils, type Group } from "three";
import { isInside } from "@/canvas/lookAround";
import { sideOf } from "@/scenes/store/deckPose";
import { busy, useDisplayMotion } from "@/scenes/store/WallDeck";
import { panelParts, partKey, usePartViewer, type PartId } from "@/stores/partViewer";
import { useScroll } from "@/stores/scroll";

/** What the pieces of the shop's product panels share (SkateParts.tsx, MusicParts.tsx): coming off to be looked at (stores/partViewer.ts), and going back. */

export type Vec3 = [number, number, number];
/** Where something stands inside its piece, m, and how it is turned. */
export type Spot = { at: Vec3; yaw?: number; pitch?: number; roll?: number };

/** One piece in stock: hangs or stands at `place` (in the shop; keep the array stable) until it is clicked, then floats in front of the camera (WallDeck.tsx `useDisplayMotion`). */
export function Piece({ kind, id, unit = 0, place, box, children }: { kind: "part" | "music"; id: PartId; unit?: number; place: Vec3; box: Vec3; children: ReactNode }) {
  const outer = useRef<Group>(null);
  const turn = useRef<Group>(null);
  const setHovered = useDisplayMotion(outer, turn, place, kind, () => {
    const s = usePartViewer.getState();
    return s.item === id && s.unit === unit;
  });
  useEffect(() => {
    const key = partKey(id, unit);
    if (outer.current) panelParts.set(key, outer.current);
    return () => void panelParts.delete(key);
  }, [id, unit]);
  return (
    <group ref={outer} position={place} rotation={[0, (Math.PI / 2) * sideOf(kind), 0]}>
      <group ref={turn}>
        {children}
        {/* Click target: a plain box instead of ray-testing the model. */}
        <mesh
          visible={false}
          onClick={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            setHovered(false);
            usePartViewer.getState().open(id, unit);
          }}
          onPointerOver={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <boxGeometry args={box} />
        </mesh>
      </group>
    </group>
  );
}

/** Moves what it holds from how it stands on the shelf to how it is shown on display, or, once asked for, `out` of its sleeve; and back. `pace` is how fast it comes out and goes back in: a lid is out of the way first, and shuts last. */
export function Settle({ id, unit = 0, home, display, out = display, pace = [5, 5], children }: { id: PartId; unit?: number; home: Spot; display: Spot; out?: Spot; pace?: [out: number, back: number]; children: ReactNode }) {
  const ref = useRef<Group>(null);
  useFrame((state, dt) => {
    const g = ref.current;
    const s = usePartViewer.getState();
    const target = s.item !== id || s.unit !== unit ? home : s.out ? out : display;
    if (!g) return;
    const [x, y, z] = target.at;
    const [yaw, pitch, roll] = [target.yaw ?? 0, target.pitch ?? 0, target.roll ?? 0];
    const left = Math.max(Math.abs(g.position.x - x), Math.abs(g.position.y - y), Math.abs(g.position.z - z), Math.abs(g.rotation.y - yaw), Math.abs(g.rotation.x - pitch), Math.abs(g.rotation.z - roll));
    if (left === 0) return;
    const done = left < 2e-4;
    const go = (from: number, to: number) => (done ? to : MathUtils.damp(from, to, pace[target === out && out !== display ? 0 : 1], dt));
    g.position.set(go(g.position.x, x), go(g.position.y, y), go(g.position.z, z));
    g.rotation.set(go(g.rotation.x, pitch), go(g.rotation.y, yaw), go(g.rotation.z, roll));
    // The shadow map is only refreshed on demand (SceneCanvas StaticShadows).
    if (!state.gl.shadowMap.autoUpdate) state.gl.shadowMap.needsUpdate = true;
  });
  return (
    <group ref={ref} position={home.at} rotation={[home.pitch ?? 0, home.yaw ?? 0, home.roll ?? 0]}>
      {children}
    </group>
  );
}
