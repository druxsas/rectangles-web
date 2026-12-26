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

type Lit = { at: number; width: number; height: number };

function haloTexture(objects: Lit[], left: number, w: number, h: number, spread: number) {
  const scale = 96; // px per metre
  const canvas = () => {
    const c = document.createElement("canvas");
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    return c;
  };
  const c = canvas();
  const all = c.getContext("2d")!;
  all.fillStyle = "#000";
  all.fillRect(0, 0, c.width, c.height);
  // Side by side, the brighter of the two lights wins: added up, they burn out the gap between them.
  all.globalCompositeOperation = "lighten";
  for (const { at, width, height } of objects) {
    const one = canvas();
    const ctx = one.getContext("2d")!;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, one.width, one.height);
    ctx.fillStyle = "#fff";
    // Layered blurs: a wide faint spill and a tighter, brighter rim.
    for (const [blur, alpha] of [[spread * scale * 0.9, 0.8], [spread * scale * 0.3, 0.5]] as const) {
      ctx.filter = `blur(${blur / 2.2}px)`;
      ctx.globalAlpha = alpha;
      ctx.fillRect((at - width / 2 - left) * scale, ((h - height) / 2) * scale, width * scale, height * scale);
    }
    all.drawImage(one, 0, 0);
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
  beside,
}: {
  /** Size of the object in front, m. */
  width: number;
  height: number;
  /** How far the light spills past its edges, m. */
  spread?: number;
  color?: string;
  opacity?: number;
  /** Another lit object on the same wall, close by: `at` is how far its middle is along x, m. */
  beside?: Lit;
}) {
  const [at, otherWidth, otherHeight] = beside ? [beside.at, beside.width, beside.height] : [0, width, height];
  const left = Math.min(-width / 2, at - otherWidth / 2) - spread;
  const w = Math.max(width / 2, at + otherWidth / 2) + spread - left;
  const h = Math.max(height, otherHeight) + spread * 2;
  const halo = useMemo(
    () => haloTexture([{ at: 0, width, height }, ...(at ? [{ at, width: otherWidth, height: otherHeight }] : [])], left, w, h, spread),
    [width, height, at, otherWidth, otherHeight, left, w, h, spread],
  );
  useEffect(() => () => halo.dispose(), [halo]);
  return (
    <mesh position={[left + w / 2, 0, 0]}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={halo} color={color} transparent opacity={opacity} blending={AdditiveBlending} depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-40} />
    </mesh>
  );
}
