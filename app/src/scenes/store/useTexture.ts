"use client";

import { want } from "@/canvas/downloads";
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
export function useTexture(input: string | string[], configure?: (t: Texture | Texture[]) => void): Texture | Texture[] {
  // One by one, never as a group: a group is another entry in the loader's
  // cache, so the same picture asked for in two ways came twice.
  // eslint-disable-next-line react-hooks/rules-of-hooks -- useLoader only reads that cache
  const textures = Array.isArray(input) ? input.map((url) => useLoader(TextureLoader, url)) : useLoader(TextureLoader, input);
  const key = Array.isArray(input) ? input.join("|") : input;
  useLayoutEffect(() => {
    configure?.(textures);
    // `textures` is a new array on every render; its address is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, configure]);
  return textures;
}

/** Starts the download with the page, and has the store wait for it before it is built (canvas/downloads.ts). Every picture on show from the start needs it. */
useTexture.preload = (input: string | string[]) => {
  for (const url of Array.isArray(input) ? input : [input]) {
    useLoader.preload(TextureLoader, url);
    want(url, () => useLoader(TextureLoader, url));
  }
};
