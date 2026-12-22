"use client";

import { HokasuTrack } from "@/scenes/store/models";
import { AimedSpot, LightBeam } from "@/scenes/store/LightFixtures";
import { useQuality } from "@/canvas/quality";
import { useEffect, useMemo } from "react";
import { AdditiveBlending, CanvasTexture } from "three";

/**
 * Ceiling track lighting (HOKASU Tube Clip modules), replacing the old
 * pendants — storyboard 03/07/12 show black tracks with clip spots.
 *
 * Each module = 3 rails along Z with one head per rail aiming toward -X.
 * Modules on the left keep that heading (skate wall, arcades, posters);
 * modules on the right are turned 180° to wash the music wall. Each module
 * carries one real spotLight aimed at its wall; a soft warm fill keeps the
 * centre aisle readable.
 *
 * The spots are accents, kept soft: the room's general light is indirect,
 * from LED strips in diffuser profiles along the top of the walls
 * (LedStrips) together with the ambient light in SceneCanvas. The strips
 * are emissive profiles with a painted wash on the wall below them, not
 * real lights, so they cost nothing per pixel lit.
 */

const CEILING = 4.2;
const MODULE_H = 0.31; // normalized height of the module (rail top → head)
const MOUNT_Y = CEILING - MODULE_H;

type ModuleSpec = { x: number; z: number; side: -1 | 1; target: [number, number, number]; intensity?: number; angle?: number };

const MODULES: ModuleSpec[] = [
  // Skate wall: a pale print with white decks on it, right under the head —
  // at full power the whites clip and bloom into a haze.
  { x: -3.4, z: -1.6, side: -1, target: [-6, 1.6, -1.8], intensity: 5 },
  { x: -3.4, z: 1.9, side: -1, target: [-6, 1.8, 2.1] }, // arcades + games poster
  { x: 3.4, z: -1.6, side: 1, target: [6, 1.5, -1.0] }, // speakers + music poster
  // Apparel wall: a 3.5 m panel, so the cone opens wider than the others.
  { x: 3.4, z: 1.9, side: 1, target: [6, 1.5, 1.65], intensity: 9, angle: 0.9 },
];

function TrackSpot({
  from,
  to,
  intensity = 11,
  angle = 0.6,
}: {
  from: [number, number, number];
  to: [number, number, number];
  intensity?: number;
  angle?: number;
}) {
  return (
    <>
      <AimedSpot from={from} to={to} intensity={intensity} distance={10} angle={angle} penumbra={1} />
      {/* Visible beam so the spot reads as light in the air */}
      <LightBeam from={from} to={to} spread={1.15} opacity={0.05} />
    </>
  );
}

const LED = "#ffe3c2";
/** Height of the strips, and how far their wash reaches down the wall. */
const STRIP_Y = CEILING - 0.22;
const WASH = 2.3;
/** The washes stop where they meet, a hair off each wall: crossing, they add up to a bright line down the corner. */
const CORNER = 0.03;

/** Vertical falloff of a strip's light on the wall under it (white = lit). */
function washTexture() {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.18, "#8a8a8a");
  g.addColorStop(0.5, "#2e2e2e");
  g.addColorStop(1, "#000000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  return new CanvasTexture(c);
}

/** One run of LED strip in its diffuser profile, `length` long, on a wall facing `yaw`. */
function LedStrip({ position, yaw, length, wash }: { position: [number, number, number]; yaw: number; length: number; wash: CanvasTexture }) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      {/* Aluminium channel against the wall, opal diffuser on its face */}
      <mesh position={[0, 0, 0.012]}>
        <boxGeometry args={[length, 0.03, 0.024]} />
        <meshStandardMaterial color="#1b1c1e" roughness={0.5} metalness={0.7} />
      </mesh>
      <mesh position={[0, -0.004, 0.026]}>
        <boxGeometry args={[length, 0.026, 0.012]} />
        <meshBasicMaterial color={LED} />
      </mesh>
      {/* Its light on the wall: above to the ceiling, and a longer wash below */}
      <mesh position={[0, -WASH / 2 - 0.015, 0.004]}>
        <planeGeometry args={[length - CORNER, WASH]} />
        <meshBasicMaterial map={wash} color={LED} transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.11, 0.004]} rotation={[0, 0, Math.PI]}>
        <planeGeometry args={[length - CORNER, 0.2]} />
        <meshBasicMaterial map={wash} color={LED} transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Indirect light: one line of diffused LED along the top of the side and back walls, meeting in the corners and running up to the pillars of the shopfront (inner face at z = 4.9). */
export function LedStrips() {
  const wash = useMemo(() => washTexture(), []);
  useEffect(() => () => wash.dispose(), [wash]);
  return (
    <group>
      <LedStrip position={[-5.99, STRIP_Y, -0.05]} yaw={Math.PI / 2} length={9.9} wash={wash} />
      <LedStrip position={[5.99, STRIP_Y, -0.05]} yaw={-Math.PI / 2} length={9.9} wash={wash} />
      <LedStrip position={[0, STRIP_Y, -4.99]} yaw={0} length={12} wash={wash} />
    </group>
  );
}

export function TrackLighting() {
  const high = useQuality((s) => s.tier) === "high";
  return (
    <group>
      {MODULES.map((m, i) => (
        <group key={i}>
          <HokasuTrack position={[m.x, MOUNT_Y, m.z]} rotation={[0, m.side === -1 ? 0 : Math.PI, 0]} />
          <TrackSpot from={[m.x + m.side * 0.9, MOUNT_Y, m.z]} to={m.target} intensity={m.intensity} angle={m.angle} />
        </group>
      ))}
      {/* Warm fill for the centre aisle (no visible fixture) — high tier only */}
      {high && (
        <>
          <pointLight position={[0, 3.6, 0.2]} color="#ffbc7a" intensity={2.2} distance={9} decay={1.5} />
          <pointLight position={[0, 3.6, -2.6]} color="#ffbc7a" intensity={1.4} distance={6} decay={1.6} />
        </>
      )}
    </group>
  );
}
