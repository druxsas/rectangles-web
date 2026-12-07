import { useMemo, useRef, type PointerEvent } from "react";
import { scrollToSection } from "@/components/smooth-scroll";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { useCheckout } from "@/stores/checkout";
import { deckSpin } from "@/stores/deckViewer";
import { useScroll } from "@/stores/scroll";

/**
 * Shared by the panels laid over a piece on display (DeckPanel for the
 * skate wall, apparel/GarmentPanel for the apparel wall).
 */

/** Radians per pixel dragged. */
const TURN = 0.011;
const MAX_PITCH = 1.1;
const SHOP = KEYFRAMES.findIndex((k) => k.id === "shop");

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
        deckSpin.spin = 0;
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (d.id !== e.pointerId) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        const dt = Math.max(e.timeStamp - d.t, 1) / 1000;
        deckSpin.yaw += dx * TURN;
        deckSpin.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, deckSpin.pitch + dy * TURN));
        // Speed of the last move: what the piece keeps when released.
        deckSpin.spin = Math.min(9, Math.max(-9, (dx * TURN) / dt));
        drag.current = { id: d.id, x: e.clientX, y: e.clientY, t: e.timeStamp };
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        if (drag.current.id !== e.pointerId) return;
        // A pause before letting go means "leave it there".
        if (e.timeStamp - drag.current.t > 90) deckSpin.spin = 0;
        drag.current.id = -1;
        deckSpin.dragging = false;
      },
      onPointerCancel: () => {
        drag.current.id = -1;
        deckSpin.dragging = false;
        deckSpin.spin = 0;
      },
    }),
    [],
  );
}

/** The cart lives on the counter iMac: put the piece back, walk there and open it on the cart. */
export function viewCartOnImac(close: () => void) {
  close();
  useCheckout.getState().goTo("cart");
  // The walkthrough scroll is released a frame after the display closes.
  window.setTimeout(() => {
    scrollToSection(SHOP);
    const unsubscribe = useScroll.subscribe((s) => {
      if (Math.abs(s.stop - SHOP) > 0.01) return;
      unsubscribe();
      useCheckout.getState().open();
    });
    window.setTimeout(unsubscribe, 7000);
  }, 120);
}
