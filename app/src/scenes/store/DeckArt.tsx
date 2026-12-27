"use client";

import { useTexture } from "@/scenes/store/useTexture";
import { useLayoutEffect, useMemo, useRef } from "react";
import { SRGBColorSpace, type Group, type MeshStandardMaterial, type Texture } from "three";
import { deckParts } from "@/scenes/store/deckParts";
import { SkateHQ, type ModelProps } from "@/scenes/store/models";

/**
 * Deck-bottom graphics (art: /Images/Skate_Arts, optimized by
 * scripts/optimize-skate-arts.mjs into /public/textures/decks).
 *
 * The skate model's "Deck_Bottom" material samples a strip of its atlas,
 * u ∈ [0, 0.254] across the deck width and v ∈ [0, 1] along its length; the
 * texture transform stretches each 512×2048 art over exactly that strip.
 */
export const DECK_ARTS = [
  "01-classic-ivory",
  "02-classic-outline",
  "03-inverted-paper",
  "04-offset-label",
  "05-repeat-type",
  "06-nested-frames",
  "07-split-field",
  "08-blue-label",
  "09-editorial-type",
  "10-archive-stripes",
  "11-sticker-composition",
  "12-halftone-concrete",
  // No paint: bare wood (scripts/build-deck-wood.mjs).
  "13-natural-maple",
] as const;

export type DeckArtName = (typeof DECK_ARTS)[number];

/** The completes on the skate wall as the visitor sees them: top row first, left to right. */
export const WALL_DECKS: DeckArtName[][] = [
  ["02-classic-outline", "05-repeat-type", "12-halftone-concrete", "07-split-field", "03-inverted-paper"],
  ["10-archive-stripes", "06-nested-frames", "08-blue-label", "04-offset-label", "01-classic-ivory"],
];

/** Printed on paper white. Under the shop's lamps that is past the point where the picture starts to glow (canvas/PostProcessing), so their ink is taken down; the rest only a little. */
const PALE: DeckArtName[] = ["03-inverted-paper", "05-repeat-type", "07-split-field", "08-blue-label", "09-editorial-type", "11-sticker-composition"];
const INK = { pale: 0.56, dark: 0.85 };

const U_SPAN = 0.254;

function configure(t: Texture | Texture[]) {
  for (const tex of Array.isArray(t) ? t : [t]) {
    tex.colorSpace = SRGBColorSpace;
    tex.flipY = false; // glTF UV convention
    tex.anisotropy = 8;
    tex.repeat.set(1 / U_SPAN, 1);
  }
}

/** `maps` prop for <SkateHQ /> showing the given deck art. */
export function useDeckArt(name: DeckArtName) {
  const tex = useTexture(`/textures/decks/${name}.webp`, configure);
  return useMemo(() => ({ Deck_Bottom: tex }), [tex]);
}

/** A complete skateboard with the given bottom graphic and the shop's wheels, printed (deckParts.ts). */
export function Deck({ art, ...props }: { art: DeckArtName } & Omit<ModelProps, "maps">) {
  const maps = useDeckArt(art);
  const root = useRef<Group>(null);
  useLayoutEffect(() => {
    if (!root.current) return;
    for (const { mesh, name } of deckParts(root.current)) if (name === "Deck_Bottom") (mesh.material as MeshStandardMaterial).color.setScalar(PALE.includes(art) ? INK.pale : INK.dark);
  }, [maps, art]);
  return (
    <group ref={root}>
      <SkateHQ {...props} maps={maps} />
    </group>
  );
}

useTexture.preload(DECK_ARTS.map((name) => `/textures/decks/${name}.webp`));
