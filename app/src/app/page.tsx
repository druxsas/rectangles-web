import type { Viewport } from "next";
import { SceneCanvas } from "@/canvas/SceneCanvas";
import { CustomCursor } from "@/components/custom-cursor";
import { EditorialSections, ScrollProgress } from "@/components/editorial-sections";
import { LoadingReveal } from "@/components/loading-reveal";
import { LookArrows } from "@/components/look-arrows";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { HideWhenShopping } from "@/components/store/HideWhenShopping";
import { ReceiptPanel } from "@/components/store/ReceiptPanel";
import { ProfilePanel } from "@/components/profile/ProfilePanel";
import { ShopSound } from "@/components/shop-sound";
import { ShoppingMode } from "@/components/store/ShoppingMode";
import { MobileStore } from "@/components/store/MobileStore";
import { ListeningPanel } from "@/components/music/ListeningPanel";
import { Arcade } from "@/components/games/Arcade";
import { GarmentPanel } from "@/components/apparel/GarmentPanel";
import { DeckPanel } from "@/components/skate/DeckPanel";
import { PartPanel } from "@/components/skate/PartPanel";

/**
 * The walkthrough always fits the screen: zoomed in, even slightly, its fixed
 * layers (nav, footer, loader) are cut at the edges. iOS ignores this for
 * pinches, which globals.css covers. The styleguide still zooms.
 */
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1 };

/**
 * Home — immersive 3D walkthrough of the Rectangle's store.
 *
 * Scroll drives a cinematic camera path through seven stops from the
 * brandbook §15 storyboard. Chrome layered on top: intro reveal, custom
 * cursor, nav with section jumps + theme toggle, scroll progress bar,
 * minimal DOM captions. Clicking the iMac zooms onto its display, where the
 * online store runs live (scenes/store/ImacStore + components/store).
 */
export default function Home() {
  return (
    <>
      <LoadingReveal />
      <CustomCursor />
      <ShoppingMode />
      <MobileStore />
      <ListeningPanel />
      <Arcade />
      <ShopSound />
      <DeckPanel />
      <PartPanel />
      <GarmentPanel />
      <LookArrows />
      <HideWhenShopping>
        <ScrollProgress />
        <SiteNav />
        <ReceiptPanel />
        <ProfilePanel />
      </HideWhenShopping>

      {/* 3D world — fills the viewport, drives the whole experience */}
      <SceneCanvas />

      {/* Minimal DOM overlay — seven scroll anchors with captions */}
      <HideWhenShopping className="relative z-10 pointer-events-none">
        <main>
          <h1 className="sr-only">Rectangle&apos;s — skate, music, video games and retro computing store</h1>
          <EditorialSections />
        </main>
      </HideWhenShopping>


      {/* Credit and styleguide link — on the street only */}
      <HideWhenShopping>
        <SiteFooter />
      </HideWhenShopping>
    </>
  );
}
