"use client";

import { useEffect, useRef } from "react";
import { useDialogFocus } from "@/components/dialogFocus";
import { useWideStore } from "@/components/store/MobileStore";
import { StorePage } from "@/components/store/StorePage";
import overlay from "@/lib/overlay.json";
import { useCheckout } from "@/stores/checkout";

/**
 * The site without its 3D scene, for browsers that cannot draw it (WebGL
 * turned off, an old graphics card) or lost it halfway: a picture of the
 * facade, and the same online store the iMac runs, full screen, in the layout
 * that fits: the iMac's on a computer, the phone's on anything narrower. It is the
 * whole page: the menu and the captions are about places in the scene.
 */
export function FlatStore() {
  const isOpen = useCheckout((s) => s.isOpen);
  const open = useCheckout((s) => s.open);
  const wide = useWideStore();
  const shop = useRef<HTMLDivElement>(null);
  useDialogFocus(shop, isOpen, true);

  // The walkthrough's length is still there to scroll, behind this.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, []);

  const button = { height: 44, padding: "0 20px", borderRadius: 22 };
  return (
    <div data-walkthrough data-flat className="fixed inset-0 z-40" style={{ background: overlay.grounds.scene, color: overlay.text.paper }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/og/facade.jpg" alt="Rectangle's storefront at night, seen from the street" className="absolute inset-x-0 top-0 w-full h-[62%] md:h-full object-cover" />
      <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(to top, #0a0b0d 28%, rgba(10,11,13,0) 72%)" }} />
      <div role="status" inert={isOpen} className="absolute left-6 right-6 md:left-12 bottom-10 md:bottom-12 md:max-w-md">
        <h1 className="font-display uppercase text-5xl md:text-6xl leading-[0.95]">The shop is still open</h1>
        <p className="mt-4 text-body-md" style={{ color: overlay.text.caption }}>
          This browser could not show the store in 3D. Everything on the shelves is in the online store.
        </p>
        <div className="mt-6 flex flex-wrap gap-3 font-mono text-mono-sm uppercase tracking-wide">
          <button type="button" onClick={open} style={{ ...button, background: "#165dfa" }}>
            Browse the store
          </button>
          <button type="button" onClick={() => window.location.reload()} style={{ ...button, border: "1.5px solid rgba(247,247,243,.55)" }}>
            Try 3D again
          </button>
        </div>
      </div>
      {isOpen && (
        <div ref={shop} tabIndex={-1} role="dialog" aria-label="Rectangle's store" className="absolute inset-0 flex justify-center outline-none" style={{ background: overlay.grounds.scene }}>
          <div className={`w-full h-dvh ${wide ? "" : "max-w-160"}`}>
            <StorePage compact={!wide} wide={wide} />
          </div>
        </div>
      )}
    </div>
  );
}
