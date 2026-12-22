"use client";

import type { ReactNode } from "react";
import { useStoreMorph } from "@/components/store/storeMorph";
import { useCheckout } from "@/stores/checkout";
import { useArcade } from "@/stores/arcade";
import { useDeckViewer } from "@/stores/deckViewer";
import { useGarmentViewer } from "@/stores/garmentViewer";
import { useListening } from "@/stores/listening";
import { useSceneLoad } from "@/stores/sceneLoad";

/** Fades walkthrough chrome out while the visitor is shopping on the iMac, listening at the turntable, playing at a cabinet or looking at a deck. */
export function HideWhenShopping({ children, className }: { children: ReactNode; className?: string }) {
  // Until the camera is all the way back out of the iMac.
  const diving = useStoreMorph((s) => s.active);
  const shopping = useCheckout((s) => s.isOpen) || diving;
  const listening = useListening((s) => s.isOpen);
  const playing = useArcade((s) => s.cabinet !== null);
  const viewingGarment = useGarmentViewer((s) => s.item !== null);
  const viewingDeck = useDeckViewer((s) => s.art !== null) || viewingGarment;
  // Without the 3D scene FlatStore is the whole page.
  const flat = useSceneLoad((s) => s.flat);
  const isOpen = shopping || listening || playing || viewingDeck || flat;
  return (
    <div
      className={className}
      aria-hidden={isOpen || undefined}
      // Faded out, it is out of reach of the keyboard too.
      inert={isOpen}
      style={{ opacity: isOpen ? 0 : 1, transition: "opacity 320ms ease", pointerEvents: isOpen ? "none" : undefined }}
    >
      {children}
    </div>
  );
}
