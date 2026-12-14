"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { StorePage } from "@/components/store/StorePage";
import { ZOOM_SECONDS } from "@/scenes/store/imacPose";
import { useCheckout } from "@/stores/checkout";

/**
 * The store on a phone.
 *
 * On a desktop the page runs on the iMac's display. A phone screen is too
 * narrow for that 1280-wide page, so there the camera still moves in on the
 * iMac, and then the store takes the whole screen in its one-column layout
 * (StorePage `compact`). "Back to the space" stays in the bar at the top.
 */

const QUERY = "(max-width: 767px)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** True on phone-width screens, where the store opens full screen instead of on the iMac. */
export function useCompactStore() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/** Share of the camera's move onto the iMac that plays before the page comes up. */
const LEAD = 0.6;

export function MobileStore() {
  const isOpen = useCheckout((s) => s.isOpen);
  const compact = useCompactStore();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!isOpen || !compact) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(() => setShown(true), reduced ? 0 : ZOOM_SECONDS * 1000 * LEAD);
    return () => {
      window.clearTimeout(t);
      setShown(false);
    };
  }, [isOpen, compact]);

  if (!isOpen || !compact || !shown) return null;
  return (
    <div role="dialog" aria-label="Rectangle's store" className="mobile-store">
      <StorePage compact />
      <style>{`
.mobile-store{position:fixed;inset:0;z-index:60;height:100dvh;animation:mobile-store-in 320ms cubic-bezier(.2,.7,.2,1) both}
.mobile-store ::-webkit-scrollbar{display:none}
@keyframes mobile-store-in{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.mobile-store{animation:none}}
`}</style>
    </div>
  );
}
