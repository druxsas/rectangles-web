"use client";

import "@/canvas/retryDownloads";
import { useLoader } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import { TextureLoader, type Texture } from "three";

/**
 * drei's `useTexture` without its immediate GPU upload. drei uploads every
 * texture in one go as the store mounts, which freezes the page for about a
 * second; here the upload is left to canvas/SceneWarmup.tsx, which spreads
 * it over many frames (or to the first render, for art that arrives later).
 *
 * `configure` runs before anything is drawn, again for each new address.
 */
export function useTexture(input: string, configure?: (t: Texture | Texture[]) => void): Texture;
export function useTexture(input: string[], configure?: (t: Texture | Texture[]) => void): Texture[];
export function useTexture(input: string | string[], configure?: (t: Texture | Texture[]) => void) {
  const textures = useLoader(TextureLoader, input as string) as Texture | Texture[];
  const key = Array.isArray(input) ? input.join("|") : input;
  useLayoutEffect(() => {
    configure?.(textures);
    // `textures` is a new array on every render; its address is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, configure]);
  return textures;
}

/** Starts the download with the page, instead of when the component first renders. */
useTexture.preload = (url: string | string[]) => useLoader.preload(TextureLoader, url as string);
