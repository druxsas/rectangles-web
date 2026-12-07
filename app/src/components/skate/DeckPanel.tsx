"use client";

import { useEffect, useRef, useState } from "react";
import { scrollToSection } from "@/components/smooth-scroll";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { keyOf, productById, useCheckout } from "@/stores/checkout";
import { COMPLETE_ID, DECK_INFO, DECK_SPECS, deckSpin, useDeckViewer } from "@/stores/deckViewer";
import { useScroll } from "@/stores/scroll";

/**
 * What is laid over the scene while a complete from the skate wall is on
 * display (scenes/store/WallDeck): the deck floats in the middle of the
 * screen, turning, with its name above it, what it is made of on either
 * side, and the price / "Add to cart" pill below — no window, the shop
 * stays in view behind.
 *
 * The whole screen is a drag surface: dragging turns the deck
 * (stores/deckViewer.ts `deckSpin`). Esc or the close button hangs it back
 * on the wall.
 */

const display = "var(--font-display), Anton, Impact, sans-serif";
const COBALT = "#165dfa";
/** Radians per pixel dragged. */
const TURN = 0.011;
const MAX_PITCH = 1.1;
const SHOP = KEYFRAMES.findIndex((k) => k.id === "shop");
/** Specs to the left of the deck (the board itself) and to its right (what is bolted on). */
const SPLIT = 3;

export function DeckPanel() {
  const art = useDeckViewer((s) => s.art);
  const shown = useDeckViewer((s) => s.shown);
  const close = useDeckViewer((s) => s.close);
  const isOpen = art !== null;
  const info = DECK_INFO[shown];
  const product = productById(COMPLETE_ID)!;
  const inCart = useCheckout((s) => s.cart.find((c) => c.key === keyOf(COMPLETE_ID, info.title))?.qty ?? 0);
  const cartItems = useCheckout((s) => s.cart.reduce((n, c) => n + c.qty, 0));
  const addToCart = useCheckout((s) => s.addToCart);
  /** Small screens: the specs open on request instead of flanking the deck. */
  const [specsOpen, setSpecsOpen] = useState(false);
  const drag = useRef({ id: -1, x: 0, y: 0, t: 0 });

  useEffect(() => {
    const root = document.documentElement;
    if (isOpen) root.dataset.deck = "";
    else delete root.dataset.deck;
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  // The cart lives on the counter iMac: walk there and open it on the cart.
  const viewCart = () => {
    close();
    useCheckout.getState().goTo("cart");
    // The walkthrough scroll is released a frame after the viewer closes.
    window.setTimeout(() => {
      scrollToSection(SHOP);
      const unsubscribe = useScroll.subscribe((s) => {
        if (Math.abs(s.stop - SHOP) > 0.01) return;
        unsubscribe();
        useCheckout.getState().open();
      });
      window.setTimeout(unsubscribe, 7000);
    }, 120);
  };

  const specs = (items: typeof DECK_SPECS) =>
    items.map(([label, value]) => (
      <div key={label} className="deck-spec">
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ));
  const tab = isOpen ? 0 : -1;

  return (
    <div
      role="dialog"
      aria-label={`${info.title} — ${product.title}`}
      aria-hidden={!isOpen}
      className="deck-view fixed inset-0 z-50"
      style={{
        opacity: isOpen ? 1 : 0,
        visibility: isOpen ? "visible" : "hidden",
        pointerEvents: isOpen ? "auto" : "none",
        transition: isOpen ? "opacity 420ms ease 480ms, visibility 0s" : "opacity 200ms ease, visibility 0s 200ms",
      }}
      // Drag surface: turn the deck from anywhere that is not a control.
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
        deckSpin.dragging = true;
        deckSpin.auto = false;
        deckSpin.spin = 0;
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d.id !== e.pointerId) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        const dt = Math.max(e.timeStamp - d.t, 1) / 1000;
        deckSpin.yaw += dx * TURN;
        deckSpin.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, deckSpin.pitch + dy * TURN));
        // Speed of the last move: what the deck keeps when released.
        deckSpin.spin = Math.min(9, Math.max(-9, (dx * TURN) / dt));
        drag.current = { id: d.id, x: e.clientX, y: e.clientY, t: e.timeStamp };
      }}
      onPointerUp={(e) => {
        if (drag.current.id !== e.pointerId) return;
        // A pause before letting go means "leave it there".
        if (e.timeStamp - drag.current.t > 90) deckSpin.spin = 0;
        drag.current.id = -1;
        deckSpin.dragging = false;
      }}
      onPointerCancel={() => {
        drag.current.id = -1;
        deckSpin.dragging = false;
        deckSpin.spin = 0;
      }}
    >
      <button type="button" onClick={close} tabIndex={tab} aria-label="Hang the deck back on the wall" className="deck-close" data-cursor="hover">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
          <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      {/* Name above the deck: heavy title, light subtitle. */}
      <header className="deck-head">
        <h2 className="deck-title">{info.title}</h2>
        <p className="deck-sub">{product.title}</p>
        <p className="deck-blurb">{info.blurb}</p>
      </header>

      {/* What it is made of, either side of the deck. */}
      <div className="deck-specs-wrap" data-open={specsOpen || undefined}>
        <dl className="deck-specs deck-specs-left">{specs(DECK_SPECS.slice(0, SPLIT))}</dl>
        <dl className="deck-specs deck-specs-right">{specs(DECK_SPECS.slice(SPLIT))}</dl>
      </div>

      {/* Price and cart below it. */}
      <footer className="deck-foot">
        <button type="button" className="deck-pill" data-added={inCart > 0 || undefined} data-cursor="hover" tabIndex={tab} onClick={() => addToCart(COMPLETE_ID, info.title)}>
          <span className="deck-price">${product.price}</span>
          <span className="deck-add">{inCart > 0 ? `Add another · ${inCart} in cart` : "Add to cart"}</span>
        </button>
        <p className="deck-status" role="status">
          {inCart > 0 ? `${inCart} × ${info.title} in your cart.` : "Complete — deck, trucks, wheels and bearings."}
        </p>
        <div className="deck-links">
          <button type="button" className="deck-link deck-specs-toggle" data-cursor="hover" tabIndex={tab} aria-expanded={specsOpen} onClick={() => setSpecsOpen((o) => !o)}>
            {specsOpen ? "Hide specs" : "Specs"}
          </button>
          {cartItems > 0 && (
            <button type="button" className="deck-link" data-cursor="hover" tabIndex={tab} onClick={viewCart}>
              View cart ({cartItems}) →
            </button>
          )}
          <span className="deck-hint">
            Drag to turn it<span className="deck-esc"> · Esc to hang it back</span>
          </span>
        </div>
      </footer>

      <style>{`
.deck-view{cursor:grab;touch-action:none;color:#f7f7f3;user-select:none;-webkit-user-select:none;
  background:linear-gradient(180deg,rgba(6,7,8,.55) 0%,rgba(6,7,8,0) 26%,rgba(6,7,8,0) 70%,rgba(6,7,8,.6) 100%)}
.deck-view:active{cursor:grabbing}
.deck-view button{cursor:pointer}
.deck-close{position:absolute;top:24px;right:24px;display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:20px;
  border:1.5px solid rgba(247,247,243,.6);background:rgba(12,13,15,.5)}
.deck-head{position:absolute;top:clamp(28px,6.5vh,64px);left:0;right:0;display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 72px;pointer-events:none}
.deck-title{margin:0;font-family:${display};font-size:clamp(34px,7vh,64px);line-height:.95;letter-spacing:.01em;text-transform:uppercase;text-shadow:0 2px 24px rgba(0,0,0,.6)}
.deck-sub{margin:8px 0 0;font-size:clamp(13px,2vh,18px);font-weight:300;letter-spacing:.24em;text-transform:uppercase;text-shadow:0 1px 12px rgba(0,0,0,.7)}
.deck-blurb{margin:10px 0 0;max-width:460px;font-size:14px;line-height:1.4;color:#c9ccd0;text-shadow:0 1px 10px rgba(0,0,0,.8)}
.deck-specs-wrap{display:contents}
.deck-specs{position:absolute;top:50%;transform:translateY(-50%);width:230px;margin:0;display:flex;flex-direction:column;gap:18px;pointer-events:none}
.deck-specs-left{right:calc(50% + 170px);text-align:right}
.deck-specs-right{left:calc(50% + 170px)}
.deck-spec dt{font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#a9adb2}
.deck-spec dd{margin:3px 0 0;font-size:16px;font-weight:300;letter-spacing:.02em;text-shadow:0 1px 10px rgba(0,0,0,.8)}
.deck-spec::after{content:"";display:block;width:28px;height:1px;margin-top:10px;background:rgba(247,247,243,.45)}
.deck-specs-left .deck-spec::after{margin-left:auto}
.deck-foot{position:absolute;left:0;right:0;bottom:clamp(20px,4.5vh,44px);display:flex;flex-direction:column;align-items:center;gap:10px;padding:0 20px;pointer-events:none}
.deck-foot button{pointer-events:auto}
.deck-pill{display:flex;align-items:center;gap:14px;height:52px;padding:0 6px 0 22px;border-radius:26px;border:2px solid #f7f7f3;background:rgba(12,13,15,.55);
  backdrop-filter:blur(6px);transition:background 180ms ease,border-color 180ms ease}
.deck-price{font-family:${display};font-size:26px;line-height:1}
.deck-add{display:flex;align-items:center;height:38px;padding:0 20px;border-radius:19px;background:#f7f7f3;color:#101113;
  font-family:${display};font-size:17px;letter-spacing:.03em;text-transform:uppercase;white-space:nowrap;transition:background 180ms ease,color 180ms ease}
.deck-pill:hover .deck-add,.deck-pill:focus-visible .deck-add,.deck-pill[data-added] .deck-add{background:${COBALT};color:#f7f7f3}
.deck-pill[data-added]{border-color:${COBALT}}
.deck-status{margin:0;font-family:${display};font-size:15px;letter-spacing:.04em;text-transform:uppercase;text-shadow:0 1px 10px rgba(0,0,0,.8)}
.deck-links{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 18px;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#a9adb2}
.deck-link{color:#f7f7f3;text-decoration:underline;text-underline-offset:3px;text-transform:uppercase;letter-spacing:.06em}
.deck-specs-toggle{display:none}
@media (max-width: 899px), (max-aspect-ratio: 1/1){
  .deck-close{top:14px;right:14px}
  .deck-head{padding:0 60px}
  .deck-title{font-size:clamp(28px,9vw,44px)}
  .deck-sub{font-size:12px;letter-spacing:.16em}
  .deck-blurb{display:none}
  .deck-specs-toggle{display:inline}
  .deck-specs-wrap{display:none;position:absolute;left:12px;right:12px;bottom:176px;gap:16px;padding:14px;pointer-events:none;
    background:rgba(12,13,15,.9);border:1px solid rgba(247,247,243,.16);backdrop-filter:blur(8px)}
  .deck-specs-wrap[data-open]{display:flex}
  .deck-specs{position:static;transform:none;flex:1;width:auto;gap:10px;text-align:left}
  .deck-spec dd{font-size:14px}
  .deck-spec::after{display:none}
  .deck-hint{flex-basis:100%;text-align:center}
}
@media (pointer: coarse){.deck-esc{display:none}}
`}</style>
    </div>
  );
}
