"use client";

import { useEffect, useRef, useState } from "react";
import { useDialogFocus } from "@/components/dialogFocus";
import { DisplayControls } from "@/components/skate/TurnPad";
import { BackToShop } from "@/components/skate/BackToShop";
import { COMPACT, SIDEWAYS, useDisplayFrame, useTurnDrag, viewCartOnImac } from "@/components/skate/displayControls";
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
  toSaved,
  shareUrl,
  showPart,
  SWATCH,
  TRUCK_FINISHES,
  useDeckViewer,
  useZoom,
  WHEEL_COLORS,
  deckSpin,
  type DeckTab,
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
 * Phones and portrait screens: the parts are tabs, one open at a time, so the
 * controls stay under the deck instead of over it; choosing a tab turns the
 * deck to show that part, and the camera fits the deck to the room left
 * between the title and the controls (scenes/store/deckPose `displayFrame`).
 *
 * The `.deck-*` styles below also dress the garment display
 * (components/apparel/GarmentPanel), which is why this panel stays mounted.
 */

const display = "var(--font-display), Anton, Impact, sans-serif";
const COBALT = "#165dfa";
/** Specs to the left of the deck (the board itself) and to its right (what is bolted on). */
const SPLIT = 3;
const TABS: [DeckTab, string][] = [
  ["graphic", "Graphic"],
  ["trucks", "Trucks"],
  ["wheels", "Wheels"],
  ["top", "Top"],
  ["grip", "Grip"],
];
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
  const { setGraphic, setTrucks, setWheels, setTop, setMark, setExploded, setGripOff, setCloseUp, setName, save, reset, pick } = useDeckViewer.getState();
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
  // The picture of the board (app/s/[code]), fetched as soon as there is a link: a phone only opens its share sheet right after a tap.
  const picture = useRef<File | null>(null);
  useEffect(() => {
    picture.current = null;
    if (!link || !("share" in navigator) || !window.matchMedia("(pointer: coarse)").matches) return;
    const gone = new AbortController();
    fetch(`${link}/opengraph-image`, { signal: gone.signal })
      .then(async (res) => {
        if (res.ok) picture.current = new File([await res.blob()], "rectangles-setup.png", { type: "image/png" });
      })
      // Without it, the link is shared on its own.
      .catch(() => {});
    return () => gone.abort();
  }, [link]);
  const share = async () => {
    // Phones and tablets have their own share sheet.
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      const files = picture.current ? [picture.current] : [];
      const data = { title: "Rectangle's", text: shareText, url: link };
      try {
        await navigator.share(files.length > 0 && navigator.canShare?.({ ...data, files }) ? { ...data, files } : data);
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
  const zoom = useZoom((s) => s.zoom);

  // --- One part at a time
  const [part, setPart] = useState<DeckTab>("graphic");
  /** The name field is up, in place of the buttons under the title. */
  const [naming, setNaming] = useState(false);
  const openPart = (next: DeckTab) => {
    setNaming(false);
    setPart(next);
    showPart(next);
    // The top of the deck is under the grip tape, and shows through a cut in it: lift that off, and nothing else.
    setGripOff(next === "top" || next === "grip");
    setCloseUp(next === "trucks" || next === "wheels" ? next : null);
  };
  /** A choice on a deck still turning by itself: stop it on the side being changed. */
  const choose = (change: () => void) => {
    if (deckSpin.auto) showPart(part);
    change();
  };
  // Every deck comes off the wall with the first tab open.
  const [seenArt, setSeenArt] = useState(art);
  if (seenArt !== art) {
    setSeenArt(art);
    if (art) {
      setPart("graphic");
      setNaming(false);
      setSpecsOpen(false);
    }
  }

  const { view, head, foot } = useDisplayFrame("deck");
  useDialogFocus(view, isOpen);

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
          ? [label, `${value} · ${MARK_LABEL[mark].toLowerCase()}`]
          : label === "Deck" && top !== DECK_TOPS[0]
            ? [label, `${value} · ${top.label.toLowerCase()} top`]
            : [label, value],
  );
  const step = (by: number) => setGraphic(DECK_ARTS[(DECK_ARTS.indexOf(graphic) + by + DECK_ARTS.length) % DECK_ARTS.length]);
  const swatches = (id: DeckTab, label: string, list: Finish[], chosen: Finish, pick: (f: Finish) => void) => (
    <div className="deck-option" data-part={id} role="radiogroup" aria-label={label}>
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
          style={{ backgroundColor: SWATCH[f.id] ?? f.color }}
          onClick={() => choose(() => pick(f))}
        />
      ))}
    </div>
  );

  return (
    <div
      ref={view}
      role="dialog"
      tabIndex={-1}
      aria-label={`${info.title} — ${product.title}`}
      aria-hidden={!isOpen}
      data-near={(!exploded && (part === "trucks" || part === "wheels")) || zoom > 1 || undefined}
      className="deck-view deck-custom fixed inset-0 z-50 outline-none"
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

      {/* The setup goes back to its page as it is, so there is nothing to save first. */}
      <BackToShop isOpen={isOpen} choice={{ productId: COMPLETE_ID, setup: toSaved(setup, name) }} close={close} />

      <DisplayControls piece="deck" tabIndex={tab} onStraighten={() => showPart(part)}>
        <div className="deck-seg" role="radiogroup" aria-label="View">
          {([["Built", false], ["Exploded", true]] as const).map(([label, value]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={exploded === value}
              data-cursor="hover"
              tabIndex={tab}
              onClick={() => setExploded(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </DisplayControls>

      {/* Name above the deck: heavy title, light subtitle. */}
      <header ref={head} className="deck-head">
        <h2 className="deck-title">{name.trim() || info.title}</h2>
        <p className="deck-sub">{name.trim() ? `${info.title} · ${product.title}` : product.title}</p>
        <p className="deck-blurb">{info.blurb}</p>
        {/* Keep the setup, and what it is made of. Naming it takes the same line, so the deck never has to move. */}
        {naming ? (
          <form
            className="deck-actions"
            onSubmit={(e) => {
              e.preventDefault();
              save();
              setNaming(false);
            }}
          >
            <input
              className="deck-name"
              type="text"
              value={name}
              maxLength={24}
              placeholder="Name your setup"
              aria-label="Name your setup"
              autoFocus
              tabIndex={tab}
              onChange={(e) => setName(e.target.value)}
              // Typing must not walk the shop or close the viewer.
              onKeyDown={(e) => (e.key === "Escape" ? (e.stopPropagation(), setNaming(false)) : e.stopPropagation())}
            />
            <button type="submit" className="deck-action" data-main data-cursor="hover" tabIndex={tab}>
              Save setup
            </button>
            <button type="button" className="deck-action" aria-label="Cancel" data-cursor="hover" tabIndex={tab} onClick={() => setNaming(false)}>
              ✕
            </button>
          </form>
        ) : (
          <div className="deck-actions">
            <button type="button" className="deck-action" data-main data-cursor="hover" tabIndex={tab} onClick={() => setNaming(true)}>
              {isSaved ? "Saved ✓" : "Save"}
            </button>
            {isSaved && (
              <button type="button" className="deck-action" data-cursor="hover" tabIndex={tab} aria-expanded={shareOpen} onClick={share}>
                Share
              </button>
            )}
            {mine && (
              <button type="button" className="deck-action" data-cursor="hover" tabIndex={tab} onClick={reset}>
                Reset
              </button>
            )}
            <button type="button" className="deck-action" data-cursor="hover" tabIndex={tab} aria-expanded={specsOpen} onClick={() => setSpecsOpen((o) => !o)}>
              {specsOpen ? "Hide specs" : "Specs"}
            </button>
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
          </div>
        )}
      </header>

      {/* What it is made of, either side of the deck. */}
      <div className="deck-specs-wrap" data-open={specsOpen || undefined}>
        <dl className="deck-specs deck-specs-left">{specs(sheet.slice(0, SPLIT))}</dl>
        <dl className="deck-specs deck-specs-right">{specs(sheet.slice(SPLIT))}</dl>
      </div>

      {/* Price and cart below it. */}
      <footer ref={foot} className="deck-foot">
        {/* The parts, one open at a time. */}
        <div className="deck-tabs" role="group" aria-label="Part to change">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" className="deck-tab" aria-pressed={id === part} data-cursor="hover" tabIndex={tab} onClick={() => openPart(id)}>
              {label}
            </button>
          ))}
        </div>
        {/* Make it yours: the choices for the open part. */}
        <div className="deck-options" data-part={part}>
          <div className="deck-option" data-part="graphic">
            <button type="button" className="deck-step" aria-label="Previous graphic" data-cursor="hover" tabIndex={tab} onClick={() => choose(() => step(-1))}>
              ‹
            </button>
            <span className="deck-count">
              {DECK_ARTS.indexOf(graphic) + 1}/{DECK_ARTS.length}
            </span>
            <button type="button" className="deck-step" aria-label="Next graphic" data-cursor="hover" tabIndex={tab} onClick={() => choose(() => step(1))}>
              ›
            </button>
          </div>
          {swatches("trucks", "Trucks", TRUCK_FINISHES, trucks, setTrucks)}
          {swatches("wheels", "Wheels", WHEEL_COLORS, wheels, setWheels)}
          {/* The face under the grip tape: seen taken apart, and through a cut in the grip. */}
          {swatches("top", "Top", DECK_TOPS, top, setTop)}
          <div className="deck-option" data-part="grip" role="radiogroup" aria-label="Grip mark">
            {GRIP_MARKS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={m === mark} className="deck-mark" data-cursor="hover" tabIndex={tab} onClick={() => choose(() => setMark(m))}>
                {MARK_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="deck-pill" data-added={inCart > 0 || undefined} data-cursor="hover" tabIndex={tab} onClick={() => (addToCart(COMPLETE_ID, variant, 1, toSaved(setup, name)), pick(toSaved(setup, name)))}>
          <span className="deck-price">${product.price}</span>
          <span className="deck-add">{inCart > 0 ? `Add another · ${inCart} in cart` : "Add to cart"}</span>
        </button>
        <p className="deck-status" role="status">
          {inCart > 0 ? `${inCart} × ${variant} in your cart.` : "Complete — deck, trucks, wheels and bearings."}
        </p>
        <div className="deck-links">
          {cartItems > 0 && (
            <button type="button" className="deck-link" data-cursor="hover" tabIndex={tab} onClick={viewCart}>
              <span className="deck-wide">View cart</span>
              <span className="deck-compact">Cart</span> ({cartItems}) →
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
.deck-close{position:absolute;z-index:1;top:24px;right:24px;display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:20px;
  border:1.5px solid rgba(247,247,243,.6);background:rgba(12,13,15,.5)}
.deck-side{position:absolute;z-index:1;display:flex;flex-direction:column;align-items:center;gap:8px}
.deck-pad{display:grid;grid-template:repeat(3,38px)/repeat(3,38px);border-radius:57px;touch-action:none;-webkit-touch-callout:none;
  border:1px solid rgba(247,247,243,.28);background:rgba(12,13,15,.45);backdrop-filter:blur(6px)}
.deck-pad-row{grid-template:38px/repeat(3,38px)}
.deck-pad button{display:flex;align-items:center;justify-content:center;border-radius:19px;touch-action:none;transition:background 140ms ease}
.deck-pad button:hover{background:rgba(247,247,243,.14)}
.deck-pad button:active{background:${COBALT}}
.deck-pad-dot{width:12px;height:12px;border-radius:6px;border:1.6px solid #f7f7f3}
.deck-zoom,.deck-seg{box-sizing:border-box;display:flex;align-items:center;width:124px;height:36px;padding:2px;border-radius:18px;
  border:1px solid rgba(247,247,243,.28);background:rgba(12,13,15,.45);backdrop-filter:blur(6px);font-family:var(--font-mono),ui-monospace,monospace}
.deck-zoom button,.deck-seg button{flex:1;height:100%;border-radius:15px;transition:background 140ms ease,color 140ms ease}
.deck-zoom button{font-size:18px;line-height:1}
.deck-zoom button:hover,.deck-seg button:hover{background:rgba(247,247,243,.14)}
.deck-zoom button:disabled{opacity:.35;background:none}
.deck-zoom .deck-zoom-now{flex:1.3;font-size:11px}
.deck-seg button{flex:none;padding:0 8px;font-size:10px;letter-spacing:.02em;text-transform:uppercase;color:#c9ccd0}
.deck-seg button:last-child{flex:1}
.deck-seg button[aria-checked="true"]{background:#f7f7f3;color:#101113}
.deck-head{position:absolute;top:clamp(28px,6.5vh,64px);left:0;right:0;display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 72px;pointer-events:none}
.deck-title{margin:0;font-family:${display};font-size:clamp(34px,7vh,64px);line-height:.95;letter-spacing:.01em;text-transform:uppercase;text-shadow:0 2px 24px rgba(0,0,0,.6)}
.deck-sub{margin:8px 0 0;font-size:clamp(13px,2vh,18px);font-weight:300;letter-spacing:.24em;text-transform:uppercase;text-shadow:0 1px 12px rgba(0,0,0,.7)}
.deck-blurb{margin:10px 0 0;max-width:460px;font-size:14px;line-height:1.4;color:#c9ccd0;text-shadow:0 1px 10px rgba(0,0,0,.8)}
.deck-specs{position:absolute;top:50%;transform:translateY(-50%);width:230px;margin:0;display:flex;flex-direction:column;gap:18px;pointer-events:none}
.deck-specs-left{right:calc(50% + max(310px,22vh + 140px));text-align:right}
.deck-specs-right{left:calc(50% + max(310px,22vh + 140px))}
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
.deck-count{font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#a9adb2}
.deck-count{min-width:72px;font-size:14px;text-align:center;color:#f7f7f3}
/* 44 px to the finger, less to the eye. */
.deck-swatch{width:44px;height:44px;border-radius:22px;border:7px solid transparent;background-clip:padding-box;outline:2px solid transparent;outline-offset:-5px;box-shadow:inset 0 0 0 1px rgba(247,247,243,.35);transition:outline-color 160ms ease}
.deck-swatch[aria-checked="true"]{outline-color:${COBALT}}
.deck-mark{height:40px;padding:0 13px;line-height:1.2;border-radius:20px;border:1px solid rgba(247,247,243,.4);font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;
  letter-spacing:.08em;text-transform:uppercase;color:#f7f7f3}
.deck-mark:hover{background:rgba(247,247,243,.14)}
.deck-mark[aria-checked="true"]{background:#f7f7f3;color:#101113;border-color:#f7f7f3}
.deck-step{width:44px;height:44px;border-radius:22px;border:1px solid rgba(247,247,243,.4);font-size:20px;line-height:1;color:#f7f7f3}
.deck-step:hover{background:rgba(247,247,243,.14)}
.deck-apart{height:30px;padding:0 14px;border-radius:15px;border:1px solid rgba(247,247,243,.55);font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;
  letter-spacing:.08em;text-transform:uppercase;color:#f7f7f3;transition:background 160ms ease,color 160ms ease}
.deck-apart:hover{background:rgba(247,247,243,.14)}
.deck-apart[aria-pressed="true"]{background:#f7f7f3;color:#101113}
.deck-name{flex:1;min-width:0;height:40px;padding:0 14px;border-radius:20px;border:1px solid rgba(247,247,243,.4);background:rgba(12,13,15,.55);color:#f7f7f3;
  font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.04em;cursor:text;user-select:text;-webkit-user-select:text;outline:none}
.deck-name::placeholder{color:#8d9196}
.deck-name:focus{border-color:${COBALT}}
.deck-share{display:flex;align-items:center;gap:16px;pointer-events:auto;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
.deck-share a{color:#f7f7f3;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
/* Over everything, the pad and the close button too, and a little above the middle. */
.deck-ask{position:absolute;z-index:2;inset:0;display:flex;align-items:center;justify-content:center;padding:20px 20px 20vh;background:rgba(6,7,8,.6);cursor:default}
.deck-ask-box{max-width:380px;padding:24px;text-align:center;background:rgba(12,13,15,.94);border:1px solid rgba(247,247,243,.2);backdrop-filter:blur(8px)}
.deck-ask-title{margin:0;font-family:${display};font-size:26px;letter-spacing:.02em;text-transform:uppercase}
.deck-ask-text{margin:10px 0 18px;font-size:14px;line-height:1.45;color:#c9ccd0}
.deck-ask-actions .deck-apart{height:40px;padding:0 18px;border-radius:20px}
.deck-ask-actions{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px}
.deck-status{margin:0;font-family:${display};font-size:15px;letter-spacing:.04em;text-transform:uppercase;text-shadow:0 1px 10px rgba(0,0,0,.8)}
.deck-links{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 18px;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#a9adb2}
.deck-link{color:#f7f7f3;text-decoration:underline;text-underline-offset:3px;text-transform:uppercase;letter-spacing:.06em}
.deck-compact{display:none}
/* Specs open on request: either side of the piece where there is room, a card above the controls where not. */
.deck-actions{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;height:40px;margin-top:12px;pointer-events:auto}
form.deck-actions{width:min(400px,calc(100vw - 32px))}
.deck-action{height:38px;padding:0 18px;border-radius:19px;border:1.5px solid rgba(247,247,243,.6);background:rgba(12,13,15,.55);backdrop-filter:blur(6px);
  font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;color:#f7f7f3;transition:background 160ms ease,color 160ms ease}
.deck-action:hover,.deck-action[aria-expanded="true"]{background:rgba(247,247,243,.2)}
.deck-action[data-main]{background:#f7f7f3;border-color:#f7f7f3;color:#101113}
.deck-action[data-main]:hover{background:${COBALT};border-color:${COBALT};color:#f7f7f3}
form .deck-action{padding:0 14px}
.deck-specs-wrap:not([data-open]){display:none}
/* By the piece, from its top down: pad, zoom, view. On phones the other way up, with the pad at the thumb. */
.deck-side{top:calc(var(--head, 180px) + 4px);flex-direction:column-reverse;left:calc(50% + max(170px,22vh))}
.deck-custom .deck-tabs{display:flex;justify-content:center;width:100%;max-width:440px;pointer-events:auto;border-bottom:1px solid rgba(247,247,243,.22)}
.deck-custom .deck-tab{flex:1;height:42px;margin-bottom:-1px;border-bottom:2px solid transparent;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;
  letter-spacing:.04em;text-transform:uppercase;color:#a9adb2;transition:color 160ms ease,border-color 160ms ease}
.deck-custom .deck-tab:hover{color:#f7f7f3}
.deck-custom .deck-tab[aria-pressed="true"]{color:#f7f7f3;border-color:${COBALT}}
.deck-options{box-sizing:border-box;display:flex;width:100%;max-width:440px;height:52px;align-items:center;justify-content:center;pointer-events:auto}
.deck-option{display:none}
${TABS.map(([id]) => `.deck-options[data-part="${id}"] .deck-option[data-part="${id}"]`).join(",")}{display:flex;align-items:center;gap:4px}
.deck-options[data-part="grip"] .deck-option{gap:10px}
.deck-share{position:absolute;z-index:1;top:calc(100% + 8px);padding:12px 16px;background:rgba(12,13,15,.92);border:1px solid rgba(247,247,243,.16)}
/* The button already says how many are in the cart. */
.deck-view .deck-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.deck-view .deck-links{gap:0 20px;flex-wrap:nowrap}
.deck-view .deck-links .deck-link{height:40px;white-space:nowrap}
/* Close to the trucks the board runs on behind the title and the controls: shade it there. */
.deck-head,.deck-foot{isolation:isolate}
.deck-head::before,.deck-foot::before{content:"";position:absolute;z-index:-1;left:0;right:0;opacity:0;pointer-events:none;transition:opacity 420ms ease}
.deck-head::before{top:-64px;bottom:-28px;background:linear-gradient(0deg,rgba(6,7,8,0),rgba(6,7,8,.88) 50%)}
.deck-foot::before{top:-44px;bottom:-60px;background:linear-gradient(180deg,rgba(6,7,8,0),rgba(6,7,8,.94) 52px)}
.deck-custom[data-near] .deck-head::before,.deck-custom[data-near] .deck-foot::before{opacity:1}
@media ${COMPACT}, (max-width: 1199px){
  .deck-specs-wrap[data-open]{display:flex;position:absolute;left:50%;transform:translateX(-50%);width:min(560px,calc(100% - 24px));bottom:calc(var(--foot, 230px) + 8px);gap:16px;padding:14px;pointer-events:none;
    background:rgba(12,13,15,.9);border:1px solid rgba(247,247,243,.16);backdrop-filter:blur(8px)}
  /* The card takes the place of the pad and its neighbours. */
  .deck-view:has(.deck-specs-wrap[data-open]) .deck-side{visibility:hidden}
  .deck-specs{position:static;transform:none;flex:1;width:auto;gap:10px;text-align:left}
  .deck-spec dd{font-size:14px}
  .deck-spec::after{display:none}
}
@media ${COMPACT}{
  .deck-compact{display:inline}
  .deck-wide,.deck-hint{display:none}
  .deck-close{top:14px;right:14px}
  .deck-side{top:auto;bottom:calc(var(--foot, 230px) + 12px);flex-direction:column;left:auto;right:8px;gap:6px}
  .deck-pad{grid-template:repeat(3,36px)/repeat(3,36px)}
  .deck-pad-row{grid-template:36px/repeat(3,36px)}
  .deck-zoom,.deck-seg{width:116px}
  .deck-head{top:22px;padding:0 60px}
  .deck-title{max-width:100%;font-size:clamp(26px,7.4vw,44px);line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .deck-sub{max-width:100%;margin-top:4px;font-size:12px;letter-spacing:.16em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .deck-blurb{display:none}
  .deck-foot{bottom:max(14px,env(safe-area-inset-bottom));gap:8px;padding:0 16px}
}
/* Short windows: the blurb gives its place to the piece. */
@media (max-height: 720px){
  .deck-head{top:22px}
  .deck-blurb,.deck-hint{display:none}
}
/* Short phones: every line counts for the deck. */
@media (max-height: 600px){
  .deck-view .deck-head{top:16px}
  .deck-view .deck-sub{display:none}
  .deck-view .deck-links .deck-link{height:34px}
}
@media ${SIDEWAYS}{
  .deck-view .deck-head,.deck-view .deck-foot{left:50%}
  .deck-head::before,.deck-foot::before{display:none}
  .deck-view .deck-title{font-size:32px}
  .deck-side{bottom:14px;right:calc(50% + 6px)}
  .deck-view .deck-specs-wrap[data-open]{left:25%;bottom:14px;width:calc(50% - 28px)}
}
@media (pointer: coarse){.deck-esc{display:none}}
`}</style>
    </div>
  );
}
