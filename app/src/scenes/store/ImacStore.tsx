"use client";

import { C } from "@/components/store/storeColors";
import { Html } from "@react-three/drei";
import { useCallback } from "react";
import { useAtShop, useCompactStore } from "@/components/store/MobileStore";
import { setMorphShell, useStoreMorph } from "@/components/store/storeMorph";
import { STORE_H, STORE_W, StorePage } from "@/components/store/StorePage";
import { SCREEN } from "@/scenes/store/imacPose";
import { useShopScreenTexture } from "@/scenes/store/ShopScreen";
import { useCheckout } from "@/stores/checkout";

/**
 * The counter iMac's display.
 *
 *  - Idle (walking through the store): a canvas texture of the store home,
 *    so the screen reads as a live website from anywhere in the room.
 *  - Open (the visitor clicked the iMac and the camera zoomed in): the real,
 *    interactive store page (StorePage) is laid onto the display with a CSS
 *    3D transform. It is still the iMac — bezel, chin and keyboard stay in
 *    frame — but the page is crisp HTML you can scroll, click and type in.
 *    On phones the display is too small for that: the page opens full screen
 *    instead (components/store/MobileStore) and the screen keeps its preview.
 *
 * Must be mounted inside the iMac's group so it inherits its transform.
 */

/** drei <Html transform>: 1 CSS px = distanceFactor / 400 world units. */
const DISTANCE_FACTOR = (400 * SCREEN.width) / STORE_W;

export function ImacScreen() {
  const isOpen = useCheckout((s) => s.isOpen);
  const texture = useShopScreenTexture();
  const compact = useCompactStore();
  const atShop = useAtShop();
  const { active, arrived } = useStoreMorph();
  // Built while the visitor stands at the iMac, before the click, so the way
  // in has nothing to wait for. storeMorph.ts brings it into focus.
  const mounted = !compact && (isOpen || active || atShop);
  const page = useCallback((el: HTMLDivElement | null) => setMorphShell(el, true), []);

  return (
    <>
      {/* Trim over the bezel/chin seam: the model's two front panels meet on
          the same plane there and the join renders as a bright dashed line. */}
      <mesh position={[0, 0.1338, -0.0318]} rotation={[SCREEN.tilt, 0, 0]}>
        <planeGeometry args={[0.619, 0.0036]} />
        <meshStandardMaterial color="#050506" roughness={0.6} />
      </mesh>
    <group position={SCREEN.offset} rotation={[SCREEN.tilt, 0, 0]}>
      <mesh visible={compact || !arrived}>
        <planeGeometry args={[SCREEN.width, SCREEN.height]} />
        <meshBasicMaterial map={texture} color="#c9c9c9" toneMapped={false} />
      </mesh>
      {mounted && (
        <Html
          transform
          distanceFactor={DISTANCE_FACTOR}
          position={[0, 0, 0.0015]}
          zIndexRange={[20, 0]}
          pointerEvents="none"
          style={{ width: STORE_W, height: STORE_H, pointerEvents: "none" }}
        >
          {/* No styles here: storeMorph.ts writes (and clears) them. */}
          <div ref={page} inert={!isOpen}>
            <div style={{ position: "relative", width: STORE_W, height: STORE_H, pointerEvents: isOpen && arrived ? "auto" : "none" }}>
              <StorePage />
              {/* Laid in 3D, the edge of the page falls between two pixels, and in Safari what scrolls under the bar
                  showed in a line above it. This is more of the bar, from outside the part that scrolls. */}
              <div aria-hidden style={{ position: "absolute", top: -2, left: 0, width: STORE_W, height: 6, background: C.ink, pointerEvents: "none" }} />
            </div>
          </div>
        </Html>
      )}
    </group>
    </>
  );
}
