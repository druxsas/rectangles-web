import type { Cue } from "@/games/cues";

/** Felt cues: how long (ms) and how strong (0–1). Phones only know how long; iPhones do not vibrate from the web at all. */
const FELT: Partial<Record<Cue, [ms: number, strength: number]>> = {
  hit: [18, 0.4], heavy: [34, 0.7], block: [10, 0.2], ko: [140, 1], clang: [120, 1], splash: [120, 0.8], crash: [60, 0.9], nitro: [40, 0.5], go: [40, 0.4], finish: [90, 0.6],
};

/** `touch`: on the phone in the visitor's hands; otherwise on the controllers in use (their indexes). */
export function feel(cue: Cue, touch: boolean, pads: number[]) {
  const felt = FELT[cue];
  if (!felt) return;
  const [duration, strength] = felt;
  if (touch) {
    navigator.vibrate?.(duration);
    return;
  }
  for (const index of pads) {
    const pad = navigator.getGamepads?.()[index];
    pad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: duration * 1.6, strongMagnitude: strength, weakMagnitude: strength * 0.7 })?.catch(() => {});
  }
}
