"use client";

import { useEffect, useState } from "react";
import { useDialogFocus } from "@/components/dialogFocus";
import { BackToShop } from "@/components/skate/BackToShop";
import { COMPACT, useDisplayFrame, useTurnDrag, viewCartOnImac } from "@/components/skate/displayControls";
import { DisplayControls } from "@/components/skate/TurnPad";
import { keyOf, productById, useCheckout } from "@/stores/checkout";
import { standUp, SWATCH } from "@/stores/deckViewer";
import { isMusic, PART_FINISHES, PART_OUT, PART_SPECS, PART_VIEW, usePartViewer } from "@/stores/partViewer";

/**
 * What is laid over the scene while a part off the parts panel or a
 * record off the music panel is on display (scenes/store/SkateParts, MusicParts): the layout of the deck display
 * (components/skate/DeckPanel, whose `.deck-*` styles it uses), name
 * above, what it is on either side, price and "Add to cart" below, with the
 * colour of what comes in several (shown on the part itself). The whole screen is a drag surface that turns the part.
 */

const SPLIT = 2;

export function PartPanel() {
  const isOpen = usePartViewer((s) => s.item !== null);
  const shown = usePartViewer((s) => s.shown);
  const close = usePartViewer((s) => s.close);
  const product = productById(shown)!;
  const finishes = PART_FINISHES[shown];
  const finish = usePartViewer((s) => s.finish);
  const setFinish = usePartViewer((s) => s.setFinish);
  const out = usePartViewer((s) => s.out);
  const setOut = usePartViewer((s) => s.setOut);
  /** As the store's product page writes it. */
  const variant = finishes ? (finish ?? finishes[0]).label : undefined;
  /** The decks have more graphics than fit in a row: one after the other, as on the completes. */
  const at = finishes ? Math.max(0, finishes.findIndex((f) => f.label === variant)) : 0;
  const step = (by: number) => finishes && setFinish(finishes[(at + by + finishes.length) % finishes.length]);
  const inCart = useCheckout((s) => s.cart.find((c) => c.key === keyOf(product.id, variant))?.qty ?? 0);
  const cartItems = useCheckout((s) => s.cart.reduce((n, c) => n + c.qty, 0));
  const addToCart = useCheckout((s) => s.addToCart);
  /** Small screens: the specs open on request instead of flanking the part. */
  const [specsOpen, setSpecsOpen] = useState(false);
  const turnDrag = useTurnDrag();
  const { view, head, foot } = useDisplayFrame("part");
  useDialogFocus(view, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  const specs = (items: [string, string][]) =>
    items.map(([label, value]) => (
      <div key={label} className="deck-spec">
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ));
  const tab = isOpen ? 0 : -1;

  return (
    <div
      ref={view}
      role="dialog"
      tabIndex={-1}
      aria-label={product.title}
      aria-hidden={!isOpen}
      data-wide={(PART_OUT[shown] ?? PART_VIEW[shown]).width > PART_VIEW[shown].height || undefined}
      className="deck-view part-view fixed inset-0 z-50 outline-none"
      style={{
        opacity: isOpen ? 1 : 0,
        visibility: isOpen ? "visible" : "hidden",
        pointerEvents: isOpen ? "auto" : "none",
        transition: isOpen ? "opacity 420ms ease 480ms, visibility 0s" : "opacity 200ms ease, visibility 0s 200ms",
      }}
      {...turnDrag}
    >
      <button type="button" onClick={close} tabIndex={tab} aria-label={`Put the ${isMusic(shown) ? "piece" : "part"} back on the panel`} className="deck-close" data-cursor="hover">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
          <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      <BackToShop isOpen={isOpen} choice={{ productId: product.id, color: (finish ?? finishes?.[0])?.id }} close={close} />

      <DisplayControls piece={isMusic(shown) ? "music" : "part"} sideways={PART_VIEW[shown].sideways} tabIndex={tab} onStraighten={() => standUp(0)}>
        {PART_OUT[shown] && (
          <div className="deck-seg" role="radiogroup" aria-label="View">
            {PART_OUT[shown].views.map((label, i) => [label, i === 1] as const).map(([label, value]) => (
              <button key={label} type="button" role="radio" aria-checked={out === value} data-cursor="hover" tabIndex={tab} onClick={() => setOut(value)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </DisplayControls>

      <header ref={head} className="deck-head">
        <h2 className="deck-title">{product.shortTitle}</h2>
        {variant && <p className="deck-sub">{variant}</p>}
        <p className="deck-blurb">{product.tagline}</p>
        <div className="deck-actions">
          <button type="button" className="deck-action" data-cursor="hover" tabIndex={tab} aria-expanded={specsOpen} onClick={() => setSpecsOpen((o) => !o)}>
            {specsOpen ? "Hide details" : "Details"}
          </button>
        </div>
      </header>

      <div className="deck-specs-wrap" data-open={specsOpen || undefined}>
        <dl className="deck-specs deck-specs-left">{specs(PART_SPECS[shown].slice(0, SPLIT))}</dl>
        <dl className="deck-specs deck-specs-right">{specs(PART_SPECS[shown].slice(SPLIT))}</dl>
      </div>

      <footer ref={foot} className="deck-foot">
        {finishes && shown === "black-frame-deck" && (
          <div className="deck-options" data-part="graphic">
            <div className="deck-option" data-part="graphic">
              <button type="button" className="deck-step" aria-label="Previous graphic" data-cursor="hover" tabIndex={tab} onClick={() => step(-1)}>
                ‹
              </button>
              <span className="deck-count">
                {at + 1}/{finishes.length}
              </span>
              <button type="button" className="deck-step" aria-label="Next graphic" data-cursor="hover" tabIndex={tab} onClick={() => step(1)}>
                ›
              </button>
            </div>
          </div>
        )}
        {finishes && shown !== "black-frame-deck" && (
          <div className="garment-options">
            <div className="garment-option" role="radiogroup" aria-label="Colour">
              {finishes.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={f.label === variant}
                  aria-label={f.label}
                  title={f.label}
                  className="garment-swatch"
                  data-cursor="hover"
                  tabIndex={tab}
                  style={{ backgroundColor: SWATCH[f.id] ?? f.color }}
                  onClick={() => setFinish(f)}
                />
              ))}
            </div>
          </div>
        )}
        <button type="button" className="deck-pill" data-added={inCart > 0 || undefined} data-cursor="hover" tabIndex={tab} onClick={() => addToCart(product.id, variant)}>
          <span className="deck-price">${product.price}</span>
          <span className="deck-add">{inCart > 0 ? `Add another · ${inCart} in cart` : "Add to cart"}</span>
        </button>
        <p className="deck-status" role="status">
          {inCart > 0 ? `${inCart} × ${product.shortTitle}${variant ? `, ${variant},` : ""} in your cart.` : (variant ?? "")}
        </p>
        <div className="deck-links">
          {cartItems > 0 && (
            <button type="button" className="deck-link" data-cursor="hover" tabIndex={tab} onClick={() => viewCartOnImac(close)}>
              <span className="deck-wide">View cart</span>
              <span className="deck-compact">Cart</span> ({cartItems}) →
            </button>
          )}
          <span className="deck-hint">
            Drag to turn it<span className="deck-esc"> · Esc to put it back</span>
          </span>
        </div>
      </footer>

      <style>{`
.part-view .deck-specs-left{right:calc(50% + max(350px,30vh + 130px))}
.part-view .deck-specs-right{left:calc(50% + max(350px,30vh + 130px))}
.part-view .deck-side{left:calc(50% + max(210px,30vh))}
/* Wider than tall (a record half out of its sleeve): everything beside it moves out. */
.part-view[data-wide] .deck-specs-left{right:calc(50% + max(410px,46vh + 60px))}
.part-view[data-wide] .deck-specs-right{left:calc(50% + max(410px,46vh + 130px))}
.part-view[data-wide] .deck-side{left:calc(50% + max(280px,46vh))}
@media ${COMPACT}{
  .part-view .deck-side,.part-view[data-wide] .deck-side{left:auto}
}
`}</style>
    </div>
  );
}
