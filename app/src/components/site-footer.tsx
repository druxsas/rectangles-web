"use client";

import Link from "next/link";
import { isInside } from "@/canvas/lookAround";
import { useScroll } from "@/stores/scroll";
import overlay from "@/lib/overlay.json";
import { SiteCredit } from "@/components/site-credit";
import { SITE_VERSION } from "@/lib/version";

/**
 * The site footer: credit (the author's name leads to their site) and the link to the styleguide.
 *
 * It belongs to the street. It sits at the bottom of the view while the
 * visitor is outside the store (the facade, and the way out after a
 * purchase) and fades away once they walk through the door, so nothing but
 * the shop is on screen inside.
 */
export function SiteFooter() {
  const outside = useScroll((s) => !isInside(s.stop));
  return (
    <footer
      // The loading line keeps clear of the footer only while it shows (components/scene-skeleton).
      data-site-footer={outside || undefined}
      aria-hidden={!outside}
      className="fixed bottom-0 left-0 right-0 z-30 px-6 md:px-12 py-3 md:py-6 font-mono text-mono-sm uppercase tracking-wide flex items-center justify-between gap-4"
      style={{
        background: "rgba(10,11,13,0.72)",
        color: overlay.text.muted,
        backdropFilter: "blur(4px)",
        opacity: outside ? 1 : 0,
        transform: outside ? "none" : "translateY(12px)",
        pointerEvents: outside ? "auto" : "none",
        visibility: outside ? "visible" : "hidden",
        transition: outside
          ? "opacity 360ms ease, transform 360ms ease, visibility 0s"
          : "opacity 240ms ease, transform 240ms ease, visibility 0s 240ms",
      }}
    >
      {/* Phones: one short line, so the footer stays below the caption's buttons. */}
      <span className="whitespace-nowrap">
        <SiteCredit focusable={outside} />
        <span className="md:hidden"> · Fictional</span>
        <span className="hidden md:inline"> · Rectangle&apos;s — fictional portfolio project · {SITE_VERSION}</span>
      </span>
      <Link href="/styleguide" data-cursor="hover" tabIndex={outside ? 0 : -1} className="underline-offset-4 hover:underline shrink-0" style={{ color: "#f7f7f3" }}>
        Styleguide
      </Link>
    </footer>
  );
}
