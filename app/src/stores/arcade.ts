import { create } from "zustand";
import type { Stage } from "@/games/engine";

/**
 * "Playing at a cabinet": clicking an arcade moves the camera onto it and
 * opens the setup window (components/games/ArcadePanel) — one or two
 * players, and what each one plays with. While it is open the cabinet's
 * joysticks and buttons follow the players' keyboard / controller input.
 * On a touch screen the game fills the screen instead (ArcadePlay).
 */

export type CabinetId = 0 | 1;
export type InputKind = "keyboard" | "gamepad";
export type PadFamily = "playstation" | "xbox" | "generic";
export type ConnectedPad = { index: number; id: string; family: PadFamily; standard: boolean };

/** The two cabinets (Store.tsx GamesZone): where they stand and the game each runs (games/index.ts). */
export const CABINETS: { z: number; title: string }[] = [
  { z: 2.55, title: "Rooftop Rumble" },
  { z: 1.7, title: "Night Drive" },
];

type ArcadeState = {
  /** Cabinet being played, or null while walking the shop. */
  cabinet: CabinetId | null;
  players: 1 | 2;
  inputs: [InputKind, InputKind];
  /** Controllers the browser currently reports, in connection order. */
  pads: ConnectedPad[];
  /** Where the game being played is, and whether it is on hold. */
  stage: Stage;
  paused: boolean;
  /** The game covers the whole screen (touch devices): the 3D store behind it rests. */
  fullscreen: boolean;
  muted: boolean;
  open: (cabinet: CabinetId) => void;
  close: () => void;
  setPlayers: (players: 1 | 2) => void;
  setInput: (player: 0 | 1, kind: InputKind) => void;
  setPads: (pads: ConnectedPad[]) => void;
  setStage: (stage: Stage, paused: boolean) => void;
  setFullscreen: (fullscreen: boolean) => void;
  toggleMuted: () => void;
  /** Takes up the choice made on an earlier visit. */
  recallMuted: () => void;
};

const MUTED = "rectangles:arcade-muted";
/** Private windows may refuse storage: the choice then lasts for the visit. */
function remembered() {
  try {
    return window.localStorage.getItem(MUTED) === "1";
  } catch {
    return false;
  }
}

export const useArcade = create<ArcadeState>((set, get) => ({
  cabinet: null,
  players: 1,
  inputs: ["keyboard", "keyboard"],
  pads: [],
  stage: "title",
  paused: false,
  fullscreen: false,
  muted: false,
  open: (cabinet) => set({ cabinet, stage: "title", paused: false, muted: get().muted || remembered() }),
  close: () => set({ cabinet: null, stage: "title", paused: false, fullscreen: false }),
  setPlayers: (players) => set({ players }),
  setInput: (player, kind) => set((s) => ({ inputs: player === 0 ? [kind, s.inputs[1]] : [s.inputs[0], kind] })),
  setPads: (pads) => set({ pads }),
  setStage: (stage, paused) => set({ stage, paused }),
  setFullscreen: (fullscreen) => set({ fullscreen }),
  recallMuted: () => set({ muted: get().muted || remembered() }),
  toggleMuted: () => {
    const muted = !get().muted;
    set({ muted });
    try {
      window.localStorage.setItem(MUTED, muted ? "1" : "0");
    } catch {}
  },
}));
