"use client";

import { useEffect, useState } from "react";
import { useTurnDrag, viewCartOnImac } from "@/components/skate/displayControls";
import { scrollToSection } from "@/components/smooth-scroll";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { keyOf, productById, useCheckout } from "@/stores/checkout";
import { DECK_ARTS } from "@/scenes/store/DeckArt";
import {
  COMPLETE_ID,
  DECK_INFO,
  DECK_SPECS,
  DECK_TOPS,
  GRIP_MARKS,
  MARK_LABEL,
  sameSetup,
  setupVariant,
  shareUrl,
  SWATCH,
  TRUCK_FINISHES,
  useDeckViewer,
  WHEEL_COLORS,
  type Finish,
  type Setup,
} from "@/stores/deckViewer";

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
 *
 * The `.deck-*` styles below also dress the garment display
 * (components/apparel/GarmentPanel), which is why this panel stays mounted.
 */

const display = "var(--font-display), Anton, Impact, sans-serif";
const COBALT = "#165dfa";
/** Specs to the left of the deck (the board itself) and to its right (what is bolted on). */
const SPLIT = 3;
const SKATE = KEYFRAMES.findIndex((k) => k.id === "skate");

export function DeckPanel() {
  const art = useDeckViewer((s) => s.art);
  const close = useDeckViewer((s) => s.close);
  // The setup chosen on display: graphic, trucks, wheels, and whether it is taken apart.
  const graphic = useDeckViewer((s) => s.graphic);
  const trucks = useDeckViewer((s) => s.trucks);
  const wheels = useDeckViewer((s) => s.wheels);
  const top = useDeckViewer((s) => s.top);
  const mark = useDeckViewer((s) => s.mark);
  const setup: Setup = { graphic, trucks, wheels, top, mark };
  const exploded = useDeckViewer((s) => s.exploded);
  const isOpen = art !== null;
  const name = useDeckViewer((s) => s.name);
  const mine = useDeckViewer((s) => (s.art ? s.saved[s.art] : undefined));
  const { setGraphic, setTrucks, setWheels, setTop, setMark, setExploded, setName, save, reset } = useDeckViewer.getState();
  // Saved setups live in this browser; read them once the page is up.
  useEffect(() => {
    // Opened from a shared setup link: walk to the skate wall, where it hangs.
    if (!useDeckViewer.getState().restore()) return;
    const timer = window.setTimeout(() => scrollToSection(SKATE), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  /** The setup on screen is exactly what is saved for this deck. */
  const isSaved = !!mine && sameSetup(mine, setup, name);
  /** Changed since it was opened (from the saved setup, or from the stock complete) and not saved. */
  const dirty =
    isOpen && !isSaved && (!!mine || name.trim() !== "" || graphic !== art || trucks !== TRUCK_FINISHES[0] || wheels !== WHEEL_COLORS[0] || top !== DECK_TOPS[0] || mark !== "none");
  /** What the visitor was leaving to do when asked about unsaved changes. */
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const leave = (then: () => void) => (dirty ? setLeaving(() => then) : then());
  const requestClose = () => leave(close);
  const link = isSaved && art ? shareUrl(art, mine) : "";
  const shareText = `${mine?.name ? `"${mine.name}" — ` : ""}my Rectangle's complete: ${setupVariant(setup)}`;
  const share = async () => {
    // Phones and tablets have their own share sheet.
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: "Rectangle's", text: shareText, url: link });
      } catch {
        // Dismissed.
      }
      return;
    }
    setShareOpen((o) => !o);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the links above still work.
    }
  };
  const info = DECK_INFO[graphic];
  const product = productById(COMPLETE_ID)!;
  const variant = setupVariant(setup, name);
  const inCart = useCheckout((s) => s.cart.find((c) => c.key === keyOf(COMPLETE_ID, variant))?.qty ?? 0);
  const cartItems = useCheckout((s) => s.cart.reduce((n, c) => n + c.qty, 0));
  const addToCart = useCheckout((s) => s.addToCart);
  /** Small screens: the specs open on request instead of flanking the deck. */
  const [specsOpen, setSpecsOpen] = useState(false);
  const turnDrag = useTurnDrag();

  useEffect(() => {
    const root = document.documentElement;
    if (isOpen) root.dataset.deck = "";
    else delete root.dataset.deck;
    if (!isOpen) return;
    // Esc: out of the question if it is up, otherwise out of the viewer (asking first if there are changes).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (leaving) setLeaving(null);
      else if (dirty) setLeaving(() => close);
      else close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close, dirty, leaving]);

  const viewCart = () => leave(() => viewCartOnImac(close));

  const specs = (items: typeof DECK_SPECS) =>
    items.map(([label, value]) => (
      <div key={label} className="deck-spec">
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ));
  const tab = isOpen ? 0 : -1;
  // The spec sheet follows the chosen trucks and wheels.
  const sheet = DECK_SPECS.map<[string, string]>(([label, value]) =>
    label === "Trucks"
      ? [label, `${trucks.label} · pair`]
      : label === "Wheels"
        ? [label, `${wheels.label} 53 mm · set of 4`]
        : label === "Grip tape" && mark !== "none"
          ? [label, `${value} · ${mark} mark`]
          : label === "Deck" && top !== DECK_TOPS[0]
            ? [label, `${value} · ${top.label.toLowerCase()} top`]
            : [label, value],
  );
  const step = (by: number) => setGraphic(DECK_ARTS[(DECK_ARTS.indexOf(graphic) + by + DECK_ARTS.length) % DECK_ARTS.length]);
  const swatches = (label: string, list: Finish[], chosen: Finish, pick: (f: Finish) => void) => (
    <div className="deck-option" role="radiogroup" aria-label={label}>
      <span className="deck-option-label">{label}</span>
      {list.map((f) => (
        <button
          key={f.id}
          type="button"
          role="radio"
          aria-checked={f === chosen}
          aria-label={f.label}
          title={f.label}
          className="deck-swatch"
          data-cursor="hover"
          tabIndex={tab}
          style={{ background: SWATCH[f.id] ?? f.color }}
          onClick={() => pick(f)}
        />
      ))}
    </div>
  );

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
      {...turnDrag}
    >
      <button type="button" onClick={requestClose} tabIndex={tab} aria-label="Hang the deck back on the wall" className="deck-close" data-cursor="hover">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
          <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      {/* Name above the deck: heavy title, light subtitle. */}
      <header className="deck-head">
        <h2 className="deck-title">{name.trim() || info.title}</h2>
        <p className="deck-sub">{name.trim() ? `${info.title} · ${product.title}` : product.title}</p>
        <p className="deck-blurb">{info.blurb}</p>
      </header>

      {/* What it is made of, either side of the deck. */}
      <div className="deck-specs-wrap" data-open={specsOpen || undefined}>
        <dl className="deck-specs deck-specs-left">{specs(sheet.slice(0, SPLIT))}</dl>
        <dl className="deck-specs deck-specs-right">{specs(sheet.slice(SPLIT))}</dl>
      </div>

      {/* Price and cart below it. */}
      <footer className="deck-foot">
        {/* Make it yours: take it apart, change the graphic, the trucks and the wheels. */}
        <div className="deck-options">
          <button type="button" className="deck-apart" aria-pressed={exploded} data-cursor="hover" tabIndex={tab} onClick={() => setExploded(!exploded)}>
            {exploded ? "Assemble" : "Exploded view"}
          </button>
          <span className="deck-rule" aria-hidden />
          <div className="deck-option">
            <span className="deck-option-label">Graphic</span>
            <button type="button" className="deck-step" aria-label="Previous graphic" data-cursor="hover" tabIndex={tab} onClick={() => step(-1)}>
              ‹
            </button>
            <span className="deck-count">
              {DECK_ARTS.indexOf(graphic) + 1}/{DECK_ARTS.length}
            </span>
            <button type="button" className="deck-step" aria-label="Next graphic" data-cursor="hover" tabIndex={tab} onClick={() => step(1)}>
              ›
            </button>
          </div>
          <span className="deck-rule" aria-hidden />
          {swatches("Trucks", TRUCK_FINISHES, trucks, setTrucks)}
          <span className="deck-rule" aria-hidden />
          {swatches("Wheels", WHEEL_COLORS, wheels, setWheels)}
          <span className="deck-rule" aria-hidden />
          {/* The face under the grip tape: seen taken apart, and through a mark in the grip. */}
          {swatches("Top", DECK_TOPS, top, setTop)}
          <span className="deck-rule" aria-hidden />
          <div className="deck-option" role="radiogroup" aria-label="Grip mark">
            <span className="deck-option-label">Grip mark</span>
            {GRIP_MARKS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={m === mark} className="deck-mark" data-cursor="hover" tabIndex={tab} onClick={() => setMark(m)}>
                {MARK_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
        {/* Name the setup and keep it: it stays on the wall and goes into the cart under that name. */}
        <form
          className="deck-save"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            className="deck-name"
            type="text"
            value={name}
            maxLength={24}
            placeholder="Name your setup"
            aria-label="Name your setup"
            tabIndex={tab}
            onChange={(e) => setName(e.target.value)}
            // Typing must not walk the shop or close the viewer.
            onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
          />
          <button type="submit" className="deck-apart" data-cursor="hover" tabIndex={tab} disabled={isSaved} aria-pressed={isSaved}>
            {isSaved ? "Saved" : "Save setup"}
          </button>
          {isSaved && (
            <button type="button" className="deck-link" data-cursor="hover" tabIndex={tab} aria-expanded={shareOpen} onClick={share}>
              Share
            </button>
          )}
          {mine && (
            <button type="button" className="deck-link" data-cursor="hover" tabIndex={tab} onClick={reset}>
              Reset
            </button>
          )}
        </form>
        {/* Share a saved setup: a link that shows it on the wall, with the usual places to post it. */}
        {isSaved && shareOpen && (
          <div className="deck-share">
            <a href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer" data-cursor="hover">
              X
            </a>
            <a href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${link}`)}`} target="_blank" rel="noopener noreferrer" data-cursor="hover">
              WhatsApp
            </a>
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer" data-cursor="hover">
              Facebook
            </a>
            <button type="button" className="deck-link" data-cursor="hover" onClick={copy}>
              {copied ? "Link copied" : "Copy link"}
            </button>
          </div>
        )}
        <button type="button" className="deck-pill" data-added={inCart > 0 || undefined} data-cursor="hover" tabIndex={tab} onClick={() => addToCart(COMPLETE_ID, variant)}>
          <span className="deck-price">${product.price}</span>
          <span className="deck-add">{inCart > 0 ? `Add another · ${inCart} in cart` : "Add to cart"}</span>
        </button>
        <p className="deck-status" role="status">
          {inCart > 0 ? `${inCart} × ${variant} in your cart.` : "Complete — deck, trucks, wheels and bearings."}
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

      {/* Leaving with changes: ask before they are lost. */}
      {leaving && (
        <div className="deck-ask" role="alertdialog" aria-label="Save your changes?">
          <div className="deck-ask-box">
            <p className="deck-ask-title">Save your changes?</p>
            <p className="deck-ask-text">This setup is not saved. Saved, it stays on the wall{name.trim() ? ` as “${name.trim()}”` : ""}.</p>
            <div className="deck-ask-actions">
              <button
                type="button"
                className="deck-apart"
                aria-pressed="true"
                data-cursor="hover"
                onClick={() => {
                  save();
                  setLeaving(null);
                  leaving();
                }}
              >
                Save
              </button>
              <button
                type="button"
                className="deck-apart"
                data-cursor="hover"
                onClick={() => {
                  setLeaving(null);
                  leaving();
                }}
              >
                Discard
              </button>
              <button type="button" className="deck-link" data-cursor="hover" onClick={() => setLeaving(null)}>
                Keep editing
              </button>
            </div>
          </div>
        </div>
      )}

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
.deck-options{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px 14px;min-height:44px;padding:6px 14px;border-radius:22px;
  border:1px solid rgba(247,247,243,.28);background:rgba(12,13,15,.55);backdrop-filter:blur(6px);pointer-events:auto}
.deck-option{display:flex;align-items:center;gap:8px}
.deck-option-label,.deck-count{font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#a9adb2}
.deck-count{min-width:38px;text-align:center;color:#f7f7f3}
.deck-rule{width:1px;height:20px;background:rgba(247,247,243,.28)}
.deck-swatch{width:22px;height:22px;border-radius:11px;border:1.5px solid rgba(247,247,243,.55);outline:2px solid transparent;outline-offset:2px;transition:outline-color 160ms ease}
.deck-swatch[aria-checked="true"]{outline-color:${COBALT}}
.deck-mark{height:24px;padding:0 9px;border-radius:12px;border:1px solid rgba(247,247,243,.4);font-family:var(--font-mono),ui-monospace,monospace;font-size:10px;
  letter-spacing:.08em;text-transform:uppercase;color:#f7f7f3}
.deck-mark:hover{background:rgba(247,247,243,.14)}
.deck-mark[aria-checked="true"]{background:#f7f7f3;color:#101113;border-color:#f7f7f3}
.deck-step{width:26px;height:26px;border-radius:13px;border:1px solid rgba(247,247,243,.4);font-size:16px;line-height:1;color:#f7f7f3}
.deck-step:hover{background:rgba(247,247,243,.14)}
.deck-apart{height:30px;padding:0 14px;border-radius:15px;border:1px solid rgba(247,247,243,.55);font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;
  letter-spacing:.08em;text-transform:uppercase;color:#f7f7f3;transition:background 160ms ease,color 160ms ease}
.deck-apart:hover{background:rgba(247,247,243,.14)}
.deck-apart[aria-pressed="true"]{background:#f7f7f3;color:#101113}
.deck-save{display:flex;align-items:center;gap:10px;pointer-events:auto;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.06em}
.deck-name{width:200px;height:30px;padding:0 12px;border-radius:15px;border:1px solid rgba(247,247,243,.4);background:rgba(12,13,15,.55);color:#f7f7f3;
  font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.04em;cursor:text;user-select:text;-webkit-user-select:text;outline:none}
.deck-name::placeholder{color:#8d9196}
.deck-name:focus{border-color:${COBALT}}
.deck-share{display:flex;align-items:center;gap:16px;pointer-events:auto;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
.deck-share a{color:#f7f7f3;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.deck-ask{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(6,7,8,.6);cursor:default}
.deck-ask-box{max-width:380px;padding:24px;text-align:center;background:rgba(12,13,15,.94);border:1px solid rgba(247,247,243,.2);backdrop-filter:blur(8px)}
.deck-ask-title{margin:0;font-family:${display};font-size:26px;letter-spacing:.02em;text-transform:uppercase}
.deck-ask-text{margin:10px 0 18px;font-size:14px;line-height:1.45;color:#c9ccd0}
.deck-ask-actions{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px}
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
  .deck-rule{display:none}
  .deck-options{border-radius:16px;max-width:340px}
  .deck-specs-wrap{display:none;position:absolute;left:12px;right:12px;bottom:340px;gap:16px;padding:14px;pointer-events:none;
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
