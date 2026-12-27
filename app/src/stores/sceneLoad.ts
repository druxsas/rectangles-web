import { create } from "zustand";

/** Share of the bar given to downloads; the rest is building the store and handing it to the GPU, the longer half on a phone. */
const DOWNLOAD_SHARE = 0.6;

type SceneLoadState = {
  /** 0–100. Never goes back, and only reaches 100 once the store is on screen. */
  progress: number;
  /** The store has rendered. */
  ready: boolean;
  /** There is no 3D scene: the browser cannot draw it, or lost it (components/store/FlatStore). */
  flat: boolean;
  goFlat: () => void;
  /** Files loaded out of those known so far. */
  setDownloaded: (loaded: number, total: number) => void;
  /** Building and GPU preparation, 0–1 (canvas/SceneWarmup.tsx). */
  setWarm: (share: number) => void;
  setReady: () => void;
};

/** How far the 3D store is from being on screen: what the loader shows. */
export const useSceneLoad = create<SceneLoadState>((set) => {
  const advance = (to: number) => set((s) => (to > s.progress ? { progress: to } : s));
  return {
    progress: 0,
    ready: false,
    flat: false,
    goFlat: () => set({ flat: true, ready: true, progress: 100 }),
    setDownloaded: (loaded, total) => {
      if (total > 0) advance((loaded / total) * DOWNLOAD_SHARE * 100);
    },
    setWarm: (share) => advance(Math.min(99, (DOWNLOAD_SHARE + share * (1 - DOWNLOAD_SHARE)) * 100)),
    setReady: () => set({ ready: true, progress: 100 }),
  };
});
