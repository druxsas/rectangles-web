"use client";

import { create } from "zustand";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { useScroll } from "@/stores/scroll";

/**
 * Desktop "look around" inside the store.
 *
 * The left / right arrows (components/look-arrows, also the ← → keys) step
 * the view ±ARROW_DEG to reveal what sits to the sides of a stop; it comes
 * back to the front when the visitor moves to another stop.
 *
 * The view never follows the mouse: it used to turn as the mouse neared the
 * window's edges, which slid buttons away from the cursor on its way to them.
 *
 * Only active once the camera has walked through the door and while not
 * shopping on the iMac. Touch devices never use it.
 */

export const ARROW_DEG = 50;
export const MAX_DEG = 80;

/** Camera position (in stops) past which it is inside the shop. */
const INSIDE_AT = 0.8;

/**
 * …and past which it is back on the street: the last stop is outside, and
 * the camera crosses the door line a little after the middle of the way there.
 */
const OUTSIDE_AT = KEYFRAMES.length - 1 - 0.5;

export function isInside(stop: number) {
  return stop >= INSIDE_AT && stop < OUTSIDE_AT;
}

type LookState = {
  /** -1 = looking right, 0 = front, 1 = looking left (arrow steps). */
  step: -1 | 0 | 1;
  left: () => void;
  right: () => void;
  reset: () => void;
};

export const useLook = create<LookState>((set) => ({
  step: 0,
  left: () => set((s) => ({ step: Math.min(1, s.step + 1) as LookState["step"] })),
  right: () => set((s) => ({ step: Math.max(-1, s.step - 1) as LookState["step"] })),
  reset: () => set({ step: 0 }),
}));

/** `active` is true on fine-pointer (desktop) devices, the only ones with the arrows; set by CameraRig. */
export const pointer = { active: false };

// Return to the front whenever the visitor reaches a different stop.
if (typeof window !== "undefined") {
  let last = -1;
  useScroll.subscribe((s) => {
    const stop = Math.round(s.stop);
    if (stop !== last) {
      last = stop;
      useLook.getState().reset();
    }
  });
}
