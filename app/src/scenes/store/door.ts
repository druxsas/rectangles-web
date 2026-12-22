import { SECTION_COUNT } from "@/scenes/store/keyframes";

const EXIT = SECTION_COUNT - 1;

/**
 * Door opening driven by scroll, 0 shut to 1 open: closed while lingering on
 * the facade, fully open before the camera reaches the threshold (it crosses
 * the door line at roughly 75% of the facade → entrance segment). The leaves
 * turn by it (Exterior.tsx) and its air is heard by it (components/shop-sound).
 */
export function doorOpenAmount(stop: number) {
  // 0 = facade, 1 = entrance … EXIT = back on the street: the doors close
  // behind the visitor once the camera is clear of their swing (it crosses
  // the door line a little after the middle of the last segment).
  const opening = (stop - 0.12) / 0.4;
  const closing = (EXIT - 0.05 - stop) / 0.33;
  const t = Math.min(Math.max(Math.min(opening, closing), 0), 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
