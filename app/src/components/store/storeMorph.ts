import { create } from "zustand";
import { MathUtils } from "three";
import { useQuality } from "@/canvas/quality";

/**
 * The way into the iMac, shared by both layouts.
 *
 * The camera first centres the display, then flies straight at it. The swap
 * from the rendered preview to the live page happens on the move, under a
 * blur that peaks mid-flight and is gone on arrival. Everything follows the
 * camera's progress, with no timers: nothing ever waits in a blur.
 *   - desktop: the page comes into focus on the display (scenes/store/ImacStore);
 *   - phones: the camera goes on until the display covers the screen, and the
 *     one-column page (MobileStore) comes into focus in place, full screen.
 * On phones it is a plain fade: two blurs the size of the screen, on top of
 * the scene, are memory an iPhone may not have (Safari closes the page).
 * Closing plays it backwards. canvas/CameraRig.tsx drives it every frame.
 */

/** Seconds onto the display and back, on every screen. */
export const ZOOM_SECONDS = 0.95;
export const UNZOOM_SECONDS = 0.8;
/** Phones: the display ends a little larger than the screen, so no bezel is left. */
export const DIVE_FILL = 1.04;

const SCENE_BLUR = 10;
const PAGE_BLUR = 8;
/**
 * The preview goes through the scene's tone mapping and comes out darker than
 * the live page (its white reads 204, the page's 244). The page starts at the
 * preview's level and brightens as it comes into focus.
 */
const PREVIEW_LEVEL = 0.84;
const { smoothstep } = MathUtils;
const plain = () => useQuality.getState().tier === "low";

/** `active`: on the way in or out, or in the store. `arrived`: in the store. */
export const useStoreMorph = create<{ active: boolean; arrived: boolean }>(() => ({ active: false, arrived: false }));

/** Phones: the full-screen page. Desktop: the page laid on the display. */
let shell: HTMLElement | null = null;
let onDisplay = false;
export function setMorphShell(next: HTMLElement | null, display = false) {
  shell = next;
  onDisplay = display;
  if (shell) rest(shell);
}

/** Invisible, but drawn: at 0 the browser would put off painting the page until mid-dive, and stall there. */
const UNSEEN = "0.001";
function rest(el: HTMLElement) {
  el.style.cssText = `opacity:${UNSEEN};pointer-events:none`;
}

/** Styles the live page for `progress` 0 (in the shop) → 1 (in the store). It never moves by itself, only comes into focus. */
export function applyStorePage(progress: number) {
  const active = progress > 0;
  const arrived = progress >= 1;
  const now = useStoreMorph.getState();
  if (now.active !== active || now.arrived !== arrived) useStoreMorph.setState({ active, arrived });
  if (!shell) return;
  if (!active) {
    if (shell.style.opacity !== UNSEEN || shell.style.filter) rest(shell);
  } else if (arrived) {
    // No leftover styles (a filter would break the page's sticky bars).
    if (shell.style.cssText) shell.style.cssText = "";
  } else {
    const focus = smoothstep(progress, 0.6, 1);
    const blur = `blur(${((1 - focus) * PAGE_BLUR).toFixed(1)}px)`;
    shell.style.opacity = String(Math.max(0.001, smoothstep(progress, 0.58, 0.78)));
    shell.style.pointerEvents = "none";
    shell.style.filter =
      progress < 0.55 || (plain() && !onDisplay) ? "" : onDisplay ? `${blur} brightness(${MathUtils.lerp(PREVIEW_LEVEL, 1, focus).toFixed(3)})` : blur;
  }
}

/** Blur on the 3D scene, px: up as the camera gathers speed, gone as it arrives. */
export function sceneBlur(progress: number) {
  if (plain()) return 0;
  return SCENE_BLUR * smoothstep(progress, 0.28, 0.58) * (1 - smoothstep(progress, 0.72, 1));
}
