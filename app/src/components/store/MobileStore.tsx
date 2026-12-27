"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { StorePage } from "@/components/store/StorePage";
import { setMorphShell, useStoreMorph } from "@/components/store/storeMorph";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { useCheckout } from "@/stores/checkout";
import { useSceneLoad } from "@/stores/sceneLoad";
import { useScroll } from "@/stores/scroll";

/**
 * The store on a phone.
 *
 * On a desktop the page runs on the iMac's display. A phone screen is too
 * narrow for that 1280-wide page, so there the camera flies into the iMac and
 * the store comes into focus full screen, in its one-column layout (StorePage
 * `compact`). storeMorph.ts drives that transition. "Back to the
 * space" stays in the bar at the top.
 */

const QUERY = "(max-width: 767px)";

function useMedia(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** True on phone-width screens, where the store opens full screen instead of on the iMac. */
export const useCompactStore = () => useMedia(QUERY);

/** True where the iMac's own layout fits the window: without the 3D scene, computers get that one (FlatStore). */
export const useWideStore = () => useMedia("(min-width: 1024px)");

const SHOP = KEYFRAMES.findIndex((k) => k.id === "shop");
/** Time standing in front of the iMac before the page is prepared, ms. */
const SETTLE = 500;

/**
 * True once the visitor has stopped at the iMac. The page is built then, out
 * of sight: building it on the tap stalled the way in.
 */
export function useAtShop() {
  const near = useScroll((s) => Math.abs(s.stop - SHOP) < 0.1);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setReady(near), near ? SETTLE : 0);
    return () => window.clearTimeout(t);
  }, [near]);
  return near && ready;
}

export function MobileStore() {
  const isOpen = useCheckout((s) => s.isOpen);
  const diving = useStoreMorph((s) => s.active);
  const compact = useCompactStore();
  const atShop = useAtShop();
  const shell = useRef<HTMLDivElement>(null);
  // Without the 3D scene there is no camera to bring it in: FlatStore opens its own.
  const flat = useSceneLoad((s) => s.flat);
  const mounted = compact && !flat && (isOpen || diving || atShop);

  // Before the first paint: the page stays hidden until the camera gets to it.
  useLayoutEffect(() => {
    if (!mounted) return;
    setMorphShell(shell.current);
    return () => setMorphShell(null);
  }, [mounted]);

  if (!mounted) return null;
  return (
    <div ref={shell} role="dialog" aria-label="Rectangle's store" aria-hidden={!isOpen} inert={!isOpen} className="mobile-store">
      <StorePage compact />
      <style>{`
.mobile-store{position:fixed;inset:0;z-index:60;height:100dvh}
.mobile-store ::-webkit-scrollbar{display:none}
`}</style>
    </div>
  );
}
