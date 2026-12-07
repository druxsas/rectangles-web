"use client";

import { useEffect, useMemo } from "react";
import { AdditiveBlending, CanvasTexture, SRGBColorSpace } from "three";

/**
 * Backlight on the wall behind something hung on it: LED strip hidden
 * behind the object's edges, washing the wall around it. Painted light
 * (an additive, soft-edged rectangle), not a real light, so it costs
 * nothing per pixel lit and never shines at the visitor.
 *
 * Lies in its parent's XY plane facing +Z; put it just off the wall,
 * behind the object, which covers its bright middle. It sits millimetres
 * from the wall, so it is drawn with a depth offset to stay in front of
 * it from across the room.
 */

function haloTexture(width: number, height: number, spread: number) {
  const scale = 96; // px per metre
  const c = document.createElement("canvas");
  c.width = Math.round((width + spread * 2) * scale);
  c.height = Math.round((height + spread * 2) * scale);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#fff";
  // Layered blurs: a wide faint spill and a tighter, brighter rim.
  for (const [blur, alpha] of [[spread * scale * 0.9, 0.8], [spread * scale * 0.3, 0.5]] as const) {
    ctx.filter = `blur(${blur / 2.2}px)`;
    ctx.globalAlpha = alpha;
    ctx.fillRect(spread * scale, spread * scale, width * scale, height * scale);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function BackHalo({
  width,
  height,
  spread = 0.9,
  color = "#ffdcb4",
  opacity = 0.85,
}: {
  /** Size of the object in front, m. */
  width: number;
  height: number;
  /** How far the light spills past its edges, m. */
  spread?: number;
  color?: string;
  opacity?: number;
}) {
  const halo = useMemo(() => haloTexture(width, height, spread), [width, height, spread]);
  useEffect(() => () => halo.dispose(), [halo]);
  return (
    <mesh>
      <planeGeometry args={[width + spread * 2, height + spread * 2]} />
      <meshBasicMaterial map={halo} color={color} transparent opacity={opacity} blending={AdditiveBlending} depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-40} />
    </mesh>
  );
}
