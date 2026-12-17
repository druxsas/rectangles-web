"use client";

import type { ReactNode } from "react";
import { scrollToSection } from "@/components/smooth-scroll";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { useCheckout } from "@/stores/checkout";
import { useProfile } from "@/stores/profile";
import { useSceneLoad } from "@/stores/sceneLoad";
import { useReachableStops, useScroll } from "@/stores/scroll";
import { useTravel } from "@/stores/travel";

/**
 * Minimal DOM overlay for the immersive walkthrough.
 *
 * Stacked anchors, one screen each (svh: on phones 100vh runs on behind the
 * browser bar, and took the captions with it). One per reachable keyframe —
 * the handoff joins after the demo checkout. They give Lenis something to
 * scroll and the camera rig its progress. Each anchor shows a small
 * caption with the keyframe's title + body that fades based on how
 * centered the camera is on that stop.
 *
 * The last two stops close the purchase: at the handoff the caption carries
 * the order and the "Take your bag" action (the only way to take it on
 * touch devices, which have no hotspots); once the bag is in hand it offers
 * the receipt and the way out.
 */

const PAPER = "#f7f7f3";
const MUTED = "#a9acb1";
const COBALT = "#165dfa";

const ENTRANCE = KEYFRAMES.findIndex((k) => k.id === "entrance");
const EXIT = KEYFRAMES.findIndex((k) => k.id === "exit");

function CaptionButton({ children, onClick, primary, enabled }: { children: ReactNode; onClick: () => void; primary?: boolean; enabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      tabIndex={enabled ? 0 : -1}
      data-cursor="hover"
      className="font-mono text-mono-sm uppercase tracking-wide transition-opacity hover:opacity-85"
      style={{
        height: 44,
        padding: "0 20px",
        borderRadius: 22,
        border: `1.5px solid ${primary ? COBALT : "rgba(247,247,243,.55)"}`,
        background: primary ? COBALT : "rgba(12,13,15,.72)",
        color: PAPER,
      }}
    >
      {children}
    </button>
  );
}

/** Body text and actions of the two stops that follow a purchase. */
function usePurchaseCaption(id: string, enabled: boolean): { body: string; actions: ReactNode } | null {
  const order = useCheckout((s) => s.order);
  const pickedUp = useCheckout((s) => s.pickedUp);
  const pickUp = useCheckout((s) => s.pickUp);
  const toggleReceipt = useCheckout((s) => s.toggleReceipt);
  const receiptOut = useCheckout((s) => s.receiptOpen);
  const signedIn = useProfile((s) => s.profile !== null);
  const openProfile = useProfile((s) => s.openPanel);
  if (!order) return null;
  const receipt = (
    <CaptionButton onClick={toggleReceipt} enabled={enabled}>
      {receiptOut ? "Put receipt away" : "View receipt"}
    </CaptionButton>
  );
  if (id === "handoff") {
    if (!pickedUp)
      return {
        body: `${order.name ? `${order.name}, order` : "Order"} ${order.number} is ready. William has your bag on the counter.`,
        actions: (
          <CaptionButton primary onClick={pickUp} enabled={enabled}>
            Take your bag
          </CaptionButton>
        ),
      };
    return {
      body: "Bag in hand. Your receipt lists everything in it. Head out whenever you like.",
      actions: (
        <>
          <CaptionButton primary onClick={() => scrollToSection(EXIT)} enabled={enabled}>
            Leave the store
          </CaptionButton>
          {receipt}
        </>
      ),
    };
  }
  if (id === "exit")
    return {
      body: signedIn
        ? `Out the door with order ${order.number} in your bag. It is on your profile, with your arcade records.`
        : `Out the door with order ${order.number} in your bag. Create a profile to keep your purchases and arcade records.`,
      actions: (
        <>
          {receipt}
          <CaptionButton primary={!signedIn} onClick={openProfile} enabled={enabled}>
            {signedIn ? "Your profile" : "Create your profile"}
          </CaptionButton>
          <CaptionButton onClick={() => scrollToSection(ENTRANCE)} enabled={enabled}>
            Back inside
          </CaptionButton>
        </>
      ),
    };
  return null;
}

function Caption({ id, title, body, index, total, opacity, shift, active }: { id: string; title: string; body: string; index: number; total: number; opacity: number; shift: number; active: boolean }) {
  const purchase = usePurchaseCaption(id, active);
  return (
    <div
      className="max-w-xl mx-6 md:mx-12 mb-24 md:mb-28 transition-opacity duration-500 ease-out"
      style={{ opacity, transform: `translateY(${shift}px)` }}
    >
      <p className="font-mono text-mono-sm uppercase tracking-wide" style={{ color: MUTED }}>
        {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} · <span style={{ color: COBALT }}>{id}</span>
      </p>
      <h2
        className="font-display font-black uppercase leading-[0.9] tracking-tight text-5xl md:text-7xl mt-2"
        style={{ color: PAPER, textShadow: "0 2px 24px rgba(0,0,0,0.6)" }}
      >
        {title}
      </h2>
      <p className="mt-3 text-body-md max-w-md" style={{ color: "#dcdedf" }}>
        {purchase?.body ?? body}
      </p>
      {purchase && (
        <div className="mt-5 flex flex-wrap gap-3" style={{ pointerEvents: active ? "auto" : "none", visibility: opacity < 0.02 ? "hidden" : "visible" }}>
          {purchase.actions}
        </div>
      )}
    </div>
  );
}

/**
 * Darkens the bottom of the scene so the captions read over anything (the
 * rug, the counter, the deck wall). It stays put between stops. Eased stops:
 * no visible edge. Off while loading, where it would dim the progress line.
 */
function CaptionScrim() {
  const ready = useSceneLoad((s) => s.ready);
  const bagOut = useCheckout((s) => s.pickedUp && !s.bagAway);
  return (
    <div aria-hidden className="transition-opacity duration-700" style={{ opacity: ready ? 1 : 0 }}>
      {/* Phones: the caption spans the screen, so does the gradient. */}
      <div
        className="scrim-phone md:hidden fixed inset-x-0 bottom-0 h-[56svh]"
        data-bag={bagOut || undefined}
        style={{
          background:
            "linear-gradient(to top, rgba(10,11,13,.82) 0%, rgba(10,11,13,.74) 34%, rgba(10,11,13,.5) 60%, rgba(10,11,13,.2) 82%, rgba(10,11,13,0) 100%)",
        }}
      />
      {/* Desktop: only the corner the caption sits in; the rest of the store keeps its light. */}
      <div
        className="hidden md:block fixed left-0 bottom-0 w-[min(1100px,75vw)] h-[min(640px,80svh)]"
        style={{
          background:
            "radial-gradient(ellipse 100% 100% at 0% 100%, rgba(10,11,13,.88) 0%, rgba(10,11,13,.8) 30%, rgba(10,11,13,.52) 55%, rgba(10,11,13,.2) 78%, rgba(10,11,13,0) 100%)",
        }}
      />
      {/* Phones: the gradient opens up over the carried bag, or it would hide it. Registered so the opening can fade. */}
      <style>{`
@property --over-bag{syntax:"<number>";inherits:false;initial-value:1}
.scrim-phone{--over-bag:1;transition:--over-bag 500ms ease;
  -webkit-mask-image:radial-gradient(ellipse 56vw 17svh at 80% 100%,rgb(0 0 0/var(--over-bag)) 55%,#000 100%);
  mask-image:radial-gradient(ellipse 56vw 17svh at 80% 100%,rgb(0 0 0/var(--over-bag)) 55%,#000 100%)}
.scrim-phone[data-bag]{--over-bag:.22}
`}</style>
    </div>
  );
}

export function EditorialSections() {
  const stop = useScroll((s) => s.stop);
  const total = useReachableStops();
  const travel = useTravel();
  const section = travel.active ? travel.to : Math.round(stop);

  return (
    <div className="relative w-full pointer-events-none">
      <CaptionScrim />
      {KEYFRAMES.slice(0, total).map((k, i) => {
        // 1 when the camera sits on this stop, 0 half a stop away.
        // During a direct jump only the origin and destination captions show.
        const skipped = travel.active && i !== travel.to && i !== Math.round(travel.from);
        const closeness = skipped ? 0 : Math.max(0, 1 - Math.abs(stop - i) * 2);
        const active = i === section;

        return (
          <section
            key={k.id}
            id={`section-${k.id}`}
            aria-current={active ? "step" : undefined}
            className="relative h-svh w-full flex items-end"
          >
            <Caption
              id={k.id}
              title={k.title}
              body={k.body}
              index={i}
              total={total}
              opacity={closeness * 0.35 + (active ? 0.65 : 0)}
              shift={(1 - closeness) * 8}
              active={active}
            />
          </section>
        );
      })}
    </div>
  );
}

/** Progress bar pinned to the top. */
export function ScrollProgress() {
  const progress = useScroll((s) => s.progress);
  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2px] z-40 pointer-events-none"
      style={{ background: "rgba(214, 216, 213, 0.15)" }}
    >
      <div
        className="h-full origin-left"
        style={{ transform: `scaleX(${progress})`, background: COBALT }}
      />
    </div>
  );
}
