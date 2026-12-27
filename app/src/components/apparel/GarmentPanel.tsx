"use client";

import { useEffect, useState } from "react";
import { useDialogFocus } from "@/components/dialogFocus";
import { BackToShop } from "@/components/skate/BackToShop";
import { COMPACT, SIDEWAYS, useDisplayFrame, useTurnDrag, viewCartOnImac } from "@/components/skate/displayControls";
import { DisplayControls } from "@/components/skate/TurnPad";
import { keyOf, productById, useCheckout } from "@/stores/checkout";
import { standUp } from "@/stores/deckViewer";
import {
  COLOR_LABEL,
  garmentProduct,
  garmentSpecs,
  garmentVariant,
  useGarmentViewer,
  type GarmentColor,
  type GarmentSize,
} from "@/stores/garmentViewer";

/**
 * What is laid over the scene while a garment from the apparel wall is on
 * display (scenes/store/Apparel): the same layout as the deck display
 * (components/skate/DeckPanel, whose `.deck-*` styles it uses) — name
 * above, fabric and fit on either side, price / "Add to cart" below — plus
 * the two choices a garment needs: colour (shown on the garment itself)
 * and size.
 *
 * The whole screen is a drag surface that turns the garment. Esc or the
 * close button hangs it back on its peg.
 */

const SWATCH: Record<GarmentColor, string> = { "off-white": "#ece8df", black: "#111214" };
const SPLIT = 3;

export function GarmentPanel() {
  const item = useGarmentViewer((s) => s.item);
  const shown = useGarmentViewer((s) => s.shown);
  const color = useGarmentViewer((s) => s.color);
  const size = useGarmentViewer((s) => s.size);
  const close = useGarmentViewer((s) => s.close);
  const setColor = useGarmentViewer((s) => s.setColor);
  const setSize = useGarmentViewer((s) => s.setSize);
  const isOpen = item !== null;
  const product = productById(garmentProduct(shown.collection, shown.kind))!;
  const info = { title: product.title, blurb: product.tagline, specs: garmentSpecs(shown.collection, shown.kind) };
  const variant = garmentVariant(color, size);
  const inCart = useCheckout((s) => s.cart.find((c) => c.key === keyOf(product.id, variant))?.qty ?? 0);
  const cartItems = useCheckout((s) => s.cart.reduce((n, c) => n + c.qty, 0));
  const addToCart = useCheckout((s) => s.addToCart);
  /** Small screens: the specs open on request instead of flanking the garment. */
  const [specsOpen, setSpecsOpen] = useState(false);
  const turnDrag = useTurnDrag();
  const { view, head, foot } = useDisplayFrame("garment");
  useDialogFocus(view, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  const specs = (items: typeof info.specs) =>
    items.map(([label, value]) => (
      <div key={label} className="deck-spec">
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ));
  const tab = isOpen ? 0 : -1;
  const sizes = (product.sizes ?? []) as GarmentSize[];
  const colors = (product.colors ?? []).map((c) => c.id as GarmentColor);

  return (
    <div
      ref={view}
      role="dialog"
      tabIndex={-1}
      aria-label={product.title}
      aria-hidden={!isOpen}
      className="deck-view garment-view fixed inset-0 z-50 outline-none"
      style={{
        opacity: isOpen ? 1 : 0,
        visibility: isOpen ? "visible" : "hidden",
        pointerEvents: isOpen ? "auto" : "none",
        transition: isOpen ? "opacity 420ms ease 480ms, visibility 0s" : "opacity 200ms ease, visibility 0s 200ms",
      }}
      // Drag surface: turn the garment from anywhere that is not a control.
      {...turnDrag}
    >
      <button type="button" onClick={close} tabIndex={tab} aria-label="Hang the garment back on the wall" className="deck-close" data-cursor="hover">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
          <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      <BackToShop isOpen={isOpen} choice={{ productId: product.id, color, size }} close={close} />

      <DisplayControls piece="garment" tabIndex={tab} onStraighten={() => standUp(0)} />

      <header ref={head} className="deck-head">
        <h2 className="deck-title">{info.title}</h2>
        <p className="deck-sub">
          {COLOR_LABEL[color]} · Size {size}
        </p>
        <p className="deck-blurb">{info.blurb}</p>
        <div className="deck-actions">
          <button type="button" className="deck-action" data-cursor="hover" tabIndex={tab} aria-expanded={specsOpen} onClick={() => setSpecsOpen((o) => !o)}>
            {specsOpen ? "Hide details" : "Details"}
          </button>
        </div>
      </header>

      <div className="deck-specs-wrap" data-open={specsOpen || undefined}>
        <dl className="deck-specs deck-specs-left">{specs(info.specs.slice(0, SPLIT))}</dl>
        <dl className="deck-specs deck-specs-right">{specs(info.specs.slice(SPLIT))}</dl>
      </div>

      <footer ref={foot} className="deck-foot">
        {/* Colour and size: the variant that goes into the cart. */}
        <div className="garment-options">
          <div className="garment-option" role="radiogroup" aria-label="Colour">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={c === color}
                aria-label={COLOR_LABEL[c]}
                title={COLOR_LABEL[c]}
                className="garment-swatch"
                data-cursor="hover"
                tabIndex={tab}
                style={{ backgroundColor: SWATCH[c] }}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
          <span className="garment-rule" aria-hidden />
          <div className="garment-option" role="radiogroup" aria-label="Size">
            {sizes.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={s === size} className="garment-size" data-cursor="hover" tabIndex={tab} onClick={() => setSize(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="deck-pill" data-added={inCart > 0 || undefined} data-cursor="hover" tabIndex={tab} onClick={() => addToCart(product.id, variant)}>
          <span className="deck-price">${product.price}</span>
          <span className="deck-add">{inCart > 0 ? `Add another · ${inCart} in cart` : "Add to cart"}</span>
        </button>
        <p className="deck-status" role="status">
          {inCart > 0 ? `${inCart} × ${product.shortTitle}, ${variant}, in your cart.` : `${COLOR_LABEL[color]}, size ${size}.`}
        </p>
        <div className="deck-links">
          {cartItems > 0 && (
            <button type="button" className="deck-link" data-cursor="hover" tabIndex={tab} onClick={() => viewCartOnImac(close)}>
              <span className="deck-wide">View cart</span>
              <span className="deck-compact">Cart</span> ({cartItems}) →
            </button>
          )}
          <span className="deck-hint">
            Drag to turn it<span className="deck-esc"> · Esc to hang it back</span>
          </span>
        </div>
      </footer>

      <style>{`
.garment-view .deck-specs-left{right:calc(50% + max(350px,30vh + 130px))}
.garment-view .deck-specs-right{left:calc(50% + max(350px,30vh + 130px))}
.garment-view .deck-side{left:calc(50% + max(210px,30vh))}
.garment-options{display:flex;align-items:center;gap:14px;height:44px;padding:0 14px;border-radius:22px;
  border:1px solid rgba(247,247,243,.28);background:rgba(12,13,15,.55);backdrop-filter:blur(6px)}
.garment-option{display:flex;align-items:center;gap:8px}
.garment-rule{width:1px;height:20px;background:rgba(247,247,243,.28)}
.garment-swatch{width:24px;height:24px;border-radius:12px;border:1.5px solid rgba(247,247,243,.55);outline:2px solid transparent;outline-offset:2px;transition:outline-color 160ms ease}
.garment-swatch[aria-checked="true"]{outline-color:#165dfa}
.garment-size{min-width:32px;height:28px;padding:0 6px;border-radius:14px;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.06em;
  color:#c9ccd0;transition:background 160ms ease,color 160ms ease}
.garment-size:hover{color:#f7f7f3}
.garment-size[aria-checked="true"]{background:#f7f7f3;color:#101113}
@media ${COMPACT}{
  .garment-view .deck-title{font-size:clamp(24px,6.7vw,44px)}
  .garment-options{height:48px;gap:6px;padding:0 6px;border-radius:24px}
  .garment-option{gap:0}
  .garment-swatch{width:44px;height:44px;border-radius:22px;border:8px solid transparent;background-clip:padding-box;outline-offset:-6px;box-shadow:inset 0 0 0 1px rgba(247,247,243,.45)}
  .garment-size{min-width:42px;height:38px;border-radius:19px;font-size:13px}
  /* It overlaps the sleeve: smaller, and the cloth shows through. */
  .garment-view .deck-side{left:auto;right:6px}
  .garment-view .deck-zoom{width:104px;background:rgba(12,13,15,.4);backdrop-filter:none}
  .garment-view .deck-pad{grid-template:34px/repeat(3,34px);background:rgba(12,13,15,.4);backdrop-filter:none}
}
@media ${SIDEWAYS}{
  .garment-view .deck-title{font-size:26px}
  .garment-view .deck-side{bottom:14px;right:calc(50% - 60px)}
}
`}</style>
    </div>
  );
}
