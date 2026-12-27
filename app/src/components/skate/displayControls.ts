import { useLayoutEffect, useMemo, useRef, type PointerEvent } from "react";
import { scrollToSection } from "@/components/smooth-scroll";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { displayFrame, type StageKind } from "@/scenes/store/deckPose";
import { useCheckout } from "@/stores/checkout";
import { deckSpin, rollDeck } from "@/stores/deckViewer";
import { useScroll } from "@/stores/scroll";

/**
 * Shared by the panels laid over a piece on display (DeckPanel for the
 * skate wall, PartPanel for the parts panel, apparel/GarmentPanel for the
 * apparel wall).
 */

/** Radians per pixel dragged. */
const TURN = 0.011;
const MAX_SPIN = 9;
const speed = (radians: number, dt: number) => Math.min(MAX_SPIN, Math.max(-MAX_SPIN, radians / dt));

/**
 * Pointer handlers that make an element a drag surface for the piece on
 * display: dragging turns it (stores/deckViewer.ts `deckSpin`), and it
 * keeps some of the speed it is released with. Presses on buttons and text fields
 * are left alone.
 */
export function useTurnDrag() {
  const drag = useRef({ id: -1, x: 0, y: 0, t: 0 });
  return useMemo(
    () => ({
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if ((e.target as HTMLElement).closest("button, input, a, [role=alertdialog]")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
        deckSpin.dragging = true;
        deckSpin.auto = false;
        deckSpin.goal = null;
        deckSpin.spin = 0;
        deckSpin.spinX = 0;
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (d.id !== e.pointerId) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        const dt = Math.max(e.timeStamp - d.t, 1) / 1000;
        rollDeck(dx * TURN, dy * TURN);
        // Speed of the last move: what the piece keeps when released.
        deckSpin.spin = speed(dx * TURN, dt);
        deckSpin.spinX = speed(dy * TURN, dt);
        drag.current = { id: d.id, x: e.clientX, y: e.clientY, t: e.timeStamp };
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        if (drag.current.id !== e.pointerId) return;
        // A pause before letting go means "leave it there".
        if (e.timeStamp - drag.current.t > 90) deckSpin.spin = deckSpin.spinX = 0;
        drag.current.id = -1;
        deckSpin.dragging = false;
      },
      onPointerCancel: () => {
        drag.current.id = -1;
        deckSpin.dragging = false;
        deckSpin.spin = deckSpin.spinX = 0;
      },
    }),
    [],
  );
}

/** Walks to a stop, and does something on arrival. Not if the visitor goes elsewhere on the way. */
export function walkTo(id: string, then: () => void, delay = 120) {
  const to = KEYFRAMES.findIndex((k) => k.id === id);
  // Already there.
  if (Math.abs(useScroll.getState().stop - to) < 0.01) return then();
  // The walkthrough scroll is released a frame after what was open closes.
  window.setTimeout(() => {
    scrollToSection(to);
    const unsubscribe = useScroll.subscribe((s) => {
      if (Math.abs(s.stop - to) > 0.01) return;
      unsubscribe();
      then();
    });
    window.setTimeout(unsubscribe, 7000);
  }, delay);
}

/** The cart lives on the counter iMac: put the piece back (`close`), walk there and open it on the cart. */
export function viewCartOnImac(close?: () => void) {
  close?.();
  useCheckout.getState().goTo("cart");
  walkTo("shop", () => useCheckout.getState().open());
}

/** Phones and portrait screens: the panels' tighter sizes. */
export const COMPACT = "(max-width: 899px), (max-aspect-ratio: 1/1), (max-height: 500px)";
/** A phone on its side: the piece on the left, the title and controls on the right. */
export const SIDEWAYS = "(max-height: 500px) and (min-aspect-ratio: 1/1)";

/**
 * Tells the camera what room a panel's title and controls leave, so the piece fills it (scenes/store/deckPose
 * `displayFrame`). Returns the refs for the panel, its title and its controls.
 */
export function useDisplayFrame(kind: StageKind) {
  const view = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const foot = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const [root, above, below] = [view.current, head.current, foot.current];
    if (!root || !above || !below) return;
    const frame = displayFrame[kind];
    const sideways = window.matchMedia(SIDEWAYS);
    const measure = () => {
      const h = root.clientHeight;
      if (!h) return;
      root.style.setProperty("--foot", `${h - below.offsetTop}px`);
      root.style.setProperty("--head", `${above.offsetTop + above.offsetHeight}px`);
      if (sideways.matches) {
        Object.assign(frame, { top: 0.03, bottom: 0.97, x: 0.25 });
        return;
      }
      frame.x = 0.5;
      frame.top = (above.offsetTop + above.offsetHeight + 8) / h;
      frame.bottom = (below.offsetTop - 10) / h;
    };
    const observer = new ResizeObserver(measure);
    for (const el of [root, above, below]) observer.observe(el);
    measure();
    return () => {
      observer.disconnect();
      frame.top = null;
    };
  }, [kind]);
  return { view, head, foot };
}
