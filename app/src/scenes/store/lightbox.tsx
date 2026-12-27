"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";
import { displayFont, sansFont, whenBrandReady, type LogoKey } from "@/scenes/store/brandCanvas";
import { useTexture } from "@/scenes/store/useTexture";
import { productById } from "@/stores/checkout";

/** What the shop's product panels share (SkateParts.tsx, MusicParts.tsx): the lit frame, its cards and its pins. */

export type Logos = Record<LogoKey, HTMLImageElement>;

/** A canvas texture, drawn again once the brand's faces and logos are in. */
export function useDrawn(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, logos?: Logos) => void) {
  const [texture] = useState(() => {
    const c = document.createElement("canvas");
    [c.width, c.height] = [width, height];
    draw(c.getContext("2d")!);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
  useLayoutEffect(() => {
    let live = true;
    whenBrandReady(["framed-black"], (logos) => {
      if (!live) return;
      draw((texture.image as HTMLCanvasElement).getContext("2d")!, logos);
      texture.needsUpdate = true;
    });
    return () => {
      live = false;
    };
    // Drawn once: what is on it does not change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texture]);
  return texture;
}

/** A shelf card: name and price, from the store's catalog, and what it is for where that is not plain to see. */
export function Tag({ id, note, position }: { id: string; note?: string; position: [number, number, number] }) {
  const p = productById(id)!;
  const map = useDrawn(640, 176, (ctx) => {
    ctx.fillStyle = "#17181b";
    ctx.fillRect(0, 0, 640, 176);
    ctx.fillStyle = "#165dfa";
    ctx.fillRect(0, 0, 14, 176);
    ctx.fillStyle = "#ece8df";
    ctx.textBaseline = "middle";
    ctx.font = `600 50px ${sansFont()}`;
    ctx.fillText(p.shortTitle, 44, note ? 66 : 90, 420);
    if (note) {
      ctx.fillStyle = "#a9adb2";
      ctx.font = `500 34px ${sansFont()}`;
      ctx.fillText(note, 44, 122, 420);
      ctx.fillStyle = "#ece8df";
    }
    ctx.textAlign = "right";
    ctx.font = `400 92px ${displayFont()}`;
    ctx.fillText(`$${p.price}`, 612, 94);
    ctx.textAlign = "left";
  });
  return (
    <mesh position={position} rotation={[-0.06, 0, 0]}>
      <boxGeometry args={[0.25, 0.0688, 0.002]} />
      <meshStandardMaterial map={map} roughness={0.7} />
    </mesh>
  );
}

/** A steel pin a sheet or a deck rests on. */
export function Pin({ at, length }: { at: [number, number]; length: number }) {
  return (
    <mesh position={[at[0], at[1], length / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.005, 0.005, length, 12]} />
      <meshStandardMaterial color="#141516" roughness={0.5} metalness={0.85} />
    </mesh>
  );
}

/** For anything printed: true colours, and sharp when seen at an angle. */
export function configurePrint(t: Texture | Texture[]) {
  for (const tex of Array.isArray(t) ? t : [t]) {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
  }
}

/** How far the face of the print is from the wall, m. */
export const PRINT_FACE = 0.076;

/**
 * A black frame with a lit print, like the skate wall's (Store.tsx SkateZone).
 * `position` is the middle of the frame, on the wall, and `yaw` where it
 * faces. Inside, z = 0 is the face of the print and y is the height from the floor.
 */
export function Lightbox({ print: url, width, height, position: [x, y, z], yaw, glow = 0.1, children }: { print: string; width: number; height: number; position: [number, number, number]; yaw: number; glow?: number; children: ReactNode }) {
  const print = useTexture(url, configurePrint);
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <mesh position={[0, y, 0.04]} castShadow>
        <boxGeometry args={[width, height, 0.06]} />
        <meshStandardMaterial color="#0b0c0d" roughness={0.5} />
      </mesh>
      <mesh position={[0, y, 0.075]} receiveShadow>
        <planeGeometry args={[width - 0.14, height - 0.14]} />
        <meshStandardMaterial map={print} color="#f4f4f4" emissiveMap={print} emissive="#ffffff" emissiveIntensity={glow} roughness={0.85} />
      </mesh>
      <group position={[0, 0, PRINT_FACE]}>{children}</group>
    </group>
  );
}
