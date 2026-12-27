"use client";

import { photoSet, thumb } from "@/lib/photo";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { scrollToSection } from "@/components/smooth-scroll";
import { SetupPicture } from "@/components/store/SetupPicture";
import { C } from "@/components/store/storeColors";
import { SearchIcon, StoreSearch } from "@/components/store/StoreSearch";
import { ProductGallery } from "@/components/store/ProductGallery";
import { seeIn3D, stopIn3D } from "@/components/store/showroom";
import { goBack, goToCollection, takeLanding, usePlace, useStoreFilter, type Place } from "@/components/store/storeHistory";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import {
  COLLECTION_LABEL,
  PRODUCTS,
  SETUP_PARTS,
  keyOf,
  productById,
  useCheckout, variantImage,
  type Collection,
  type Product,
} from "@/stores/checkout";
import {
  COMPLETE_ID,
  DECK_INFO,
  DECK_TOPS,
  GRIP_MARKS,
  MARK_LABEL,
  SWATCH,
  TRUCK_FINISHES,
  WHEEL_COLORS,
  mySetup,
  sameSetup,
  setupOf,
  setupVariant,
  toSaved,
  useDeckViewer,
  type Finish,
  type SavedSetup,
  type Setup,
  type SetupView,
} from "@/stores/deckViewer";
import { useProfile } from "@/stores/profile";
import { useSceneLoad } from "@/stores/sceneLoad";
import { choiceOf, type Choice } from "@/stores/showroom";

/**
 * Rectangle's online store — the page that runs on the counter iMac.
 *
 * Rendered inside the iMac display (scenes/store/ImacStore.tsx) at a fixed
 * 1280×720 logical viewport, so it is laid out like a real desktop site.
 * On phones the same page runs full screen instead (components/store/
 * MobileStore.tsx) with `compact` set: one column, phone type sizes, and a
 * bar that always offers the way back to the space.
 * Screens follow the approved mockups in /Storyboard/store-mockups:
 *   home (01) · product page (02) · Build your setup (03) · cart · checkout
 *   · confirmed. Demo only — no real payment data is ever requested.
 */

export const STORE_W = 1280;
export const STORE_H = 720;

/** True when the page is laid out for a phone (full screen) rather than for the iMac display. */
const Compact = createContext(false);
const useCompact = () => useContext(Compact);

/** The widest the page gets on a screen of its own (`wide`), and the margin that keeps the header in line with it, px. */
const WIDE = 1440;
const Side = createContext("40px");
const Wide = createContext(false);

/** The black bar at the top of every page, px. */
const BAR = 48;

const display = "var(--font-display), Anton, Impact, sans-serif";
const sans = "var(--font-sans), Inter, system-ui, sans-serif";

// ---- Building blocks ------------------------------------------------------------

/**
 * A product's photo, or — while the shoot is pending — a branded placeholder
 * in the same frame (collection, name, framed mark), so new catalog items
 * can ship before their images do.
 */
function ProductImage({ p, src, ratio, width = "100%", scale = 1, alt = "" }: { p: Product; src?: string; ratio: string; width?: number | string; scale?: number; alt?: string }) {
  const image = src ?? p.image;
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...photoSet(image)} src={image} alt={alt} style={{ width, aspectRatio: ratio, objectFit: "cover", display: "block" }} />;
  }
  return (
    <div
      role="img"
      aria-label={alt || `${p.title} — image coming soon`}
      style={{
        width,
        aspectRatio: ratio,
        background: `radial-gradient(120% 90% at 30% 20%, ${p.accent} 0%, #0c0d0f 100%)`,
        color: "#f4f3ef",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 6 * scale,
        padding: 10 * scale,
        textAlign: "center",
        overflow: "hidden",
      }}
    >
      <span style={{ fontFamily: sans, fontWeight: 700, fontSize: 9 * scale, letterSpacing: "0.14em", textTransform: "uppercase", color: "#7fa2ff" }}>
        {COLLECTION_LABEL[p.collection]} / {p.index}
      </span>
      <span style={{ fontFamily: display, fontSize: 24 * scale, lineHeight: 0.95, textTransform: "uppercase", border: `${Math.max(1.5, 2 * scale)}px solid #f4f3ef`, padding: `${5 * scale}px ${10 * scale}px ${3 * scale}px`, maxWidth: "88%" }}>
        {p.shortTitle}
      </span>
      <span style={{ fontFamily: sans, fontWeight: 600, fontSize: 9 * scale, letterSpacing: "0.12em", textTransform: "uppercase", opacity: 0.6 }}>Image coming soon</span>
    </div>
  );
}

function Display({ children, size, as: Tag = "h2" }: { children: ReactNode; size: number; as?: "h1" | "h2" | "h3" }) {
  return (
    <Tag
      style={{
        fontFamily: display,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 0.9,
        letterSpacing: "-0.01em",
        textTransform: "uppercase",
        margin: 0,
      }}
    >
      {children}
    </Tag>
  );
}

function PrimaryButton({
  children,
  onClick,
  full,
  size = "md",
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  full?: boolean;
  size?: "md" | "lg";
  disabled?: boolean;
}) {
  const m = useCompact();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-cursor="hover"
      className="transition-opacity hover:opacity-90 disabled:opacity-40"
      style={{
        background: C.ink,
        color: "#fff",
        fontFamily: size === "lg" ? display : sans,
        fontWeight: size === "lg" ? 800 : 600,
        fontSize: size === "lg" ? (m ? 22 : 26) : 15,
        textTransform: size === "lg" ? "uppercase" : "none",
        padding: size === "lg" ? "12px 24px" : m ? "10px 12px" : "10px 22px",
        width: full ? "100%" : undefined,
        borderRadius: 2,
      }}
    >
      {children}
    </button>
  );
}

function TextLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} data-cursor="hover" className="hover:underline underline-offset-4" style={{ fontFamily: sans, fontWeight: 600, fontSize: 15 }}>
      {children}
    </button>
  );
}

function Header() {
  const goTo = useCheckout((s) => s.goTo);
  const count = useCheckout((s) => s.cart.reduce((n, c) => n + c.qty, 0));
  const close = useCheckout((s) => s.close);
  const m = useCompact();
  const side = useContext(Side);
  const select = useCheckout((s) => s.select);
  const showKind = useStoreFilter((s) => s.showKind);
  const atHome = useCheckout((s) => s.screen === "home");
  const shown = useStoreFilter((s) => (atHome && !s.kind ? s.value : null));
  const [searching, setSearching] = useState(false);
  // The logo and the menu stay under the bar while the page goes by; the shadow comes once something is passing beneath.
  const head = useRef<HTMLElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const page = head.current?.closest("[data-store-root]");
    if (!page) return;
    const look = () => setStuck(page.scrollTop > (head.current?.previousElementSibling?.clientHeight ?? 0));
    look();
    page.addEventListener("scroll", look, { passive: true });
    return () => page.removeEventListener("scroll", look);
  }, []);
  const opener = useRef<HTMLButtonElement>(null);
  const closeSearch = useCallback(() => setSearching(false), []);
  const search = searching && (
    <StoreSearch
      compact={m}
      opener={opener}
      onClose={closeSearch}
      onProduct={select}
      onKind={(kind) => {
        if (kind.collection) return goToCollection(kind.collection);
        showKind(kind);
        goTo("home");
      }}
    />
  );
  /** The one menu of the collections; the one on show is marked. */
  const menu = (["all", ...(Object.keys(COLLECTION_LABEL) as Collection[])] as const).map((c) => {
    const here = shown === c;
    return (
      <button
        key={c}
        type="button"
        onClick={() => goToCollection(c)}
        aria-current={here ? "page" : undefined}
        data-cursor="hover"
        className="hover:opacity-70"
        style={{ fontWeight: 600, padding: "9px 0 5px", borderBottom: `4px solid ${here ? C.cobalt : "transparent"}`, transition: "border-color .25s ease, opacity .15s ease" }}
      >
        {c === "all" ? "Shop" : COLLECTION_LABEL[c]}
      </button>
    );
  });
  /** Always in reach: the way back to the shop floor, the search and the cart. Outside <header> so it sticks for the whole page. */
  const bar = (
    <div
      className="flex items-center justify-between"
      style={{ position: "sticky", top: 0, zIndex: 5, height: BAR, padding: `0 ${side}`, background: C.ink, boxShadow: `0 1px 0 ${C.ink}`, color: "#fff", fontFamily: sans, fontWeight: 600, fontSize: 15 }}
    >
      {/* The shadow is one more pixel of bar, over the seam with the logo's row: on the iMac edges fall between two pixels. */}
      <button type="button" onClick={close} data-cursor="hover" className="hover:underline underline-offset-4" style={{ height: 48 }}>
        ← Back to the space
      </button>
      <div className="flex items-center" style={{ gap: 8 }}>
        <button ref={opener} type="button" onClick={() => setSearching(true)} aria-label="Search the store" data-cursor="hover" className="flex items-center justify-center hover:opacity-70" style={{ width: 48, height: 48 }}>
          <SearchIcon />
        </button>
        <button type="button" onClick={() => goTo("cart")} data-cursor="hover" className="hover:underline underline-offset-4" style={{ height: 48 }}>
          Cart ({count})
        </button>
      </div>
      {search && <div style={m ? { position: "absolute", inset: 0 } : { position: "absolute", top: 1, right: side, width: 780 }}>{search}</div>}
    </div>
  );
  if (m)
    return (
      <>
        {bar}
        <div style={{ background: "#e9e8e3", textAlign: "center", fontFamily: sans, fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", padding: "5px 0" }}>
          DEMO STORE — NO REAL PAYMENTS
        </div>
        <header ref={head} className="store-head" data-stuck={stuck}>
        <div style={{ padding: "14px 16px 0" }}>
          <button type="button" onClick={() => goToCollection("all")} aria-label="Rectangle's store home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo/horizontal-black.svg" alt="Rectangle's" style={{ height: 30, width: "auto", display: "block" }} />
          </button>
        </div>
        {/* The six of them side by side from 360 px up, closer together on the narrow ones. */}
        <nav className="flex items-center" style={{ gap: "clamp(7px, (100vw - 326px) / 5, 22px)", padding: "2px 16px 4px", overflowX: "auto", scrollbarWidth: "none", fontFamily: sans, fontSize: 14, whiteSpace: "nowrap" }}>
          {menu}
        </nav>
        </header>
      </>
    );
  return (
    <>
    {bar}
      <div
        style={{
          background: "#e9e8e3",
          textAlign: "center",
          fontFamily: sans,
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: "0.14em",
          padding: "5px 0",
        }}
      >
        DEMO STORE — NO REAL PAYMENTS
      </div>
    <header ref={head} className="store-head" data-stuck={stuck}>
      <div className="flex items-center justify-between" style={{ padding: `16px ${side} 10px` }}>
        <button type="button" onClick={() => goToCollection("all")} className="flex items-center gap-4" aria-label="Rectangle's store home" data-cursor="hover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/horizontal-black.svg" alt="Rectangle's" style={{ height: 44, width: "auto", display: "block" }} />
        </button>
        <nav className="flex items-center gap-9" style={{ fontFamily: sans, fontSize: 17 }}>
          {menu}
        </nav>
      </div>
    </header>
    </>
  );
}

/** Over the corner of a product's picture (`ratio`, its shape): the same thing in the 3D shop, for those that are on its floor. */
function View3D({ choice, ratio }: { choice: Choice; ratio: string }) {
  const m = useCompact();
  // Without the 3D scene there is nowhere to go.
  const flat = useSceneLoad((s) => s.flat);
  if (flat || !stopIn3D(choice.productId)) return null;
  return (
    <div className="flex items-end" style={{ position: "absolute", zIndex: 1, top: 0, left: 0, width: "100%", aspectRatio: ratio, padding: m ? 10 : 14, pointerEvents: "none" }}>
      <button
        type="button"
        onClick={() => seeIn3D(choice)}
        data-cursor="hover"
        className="flex items-center hover:bg-white transition-colors"
        style={{ pointerEvents: "auto", gap: 8, height: m ? 40 : 44, padding: "0 16px 0 12px", borderRadius: 22, background: "rgba(251,251,249,.94)", color: C.ink, fontFamily: sans, fontWeight: 700, fontSize: m ? 14 : 15 }}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
          <path d="M10 1.8 17 5.8v8.4l-7 4-7-4V5.8zM3 5.8l7 4 7-4M10 9.8v8.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        View in 3D
      </button>
    </div>
  );
}

/** A step of the way to a page, and what it opens; the last one is the page itself. */
type Crumb = [label: string, open?: () => void];
const SHOP: Crumb = ["Shop", () => goToCollection("all")];
const collectionCrumb = (c: Collection): Crumb => [COLLECTION_LABEL[c], () => goToCollection(c)];

/** Where the page is, at its top. */
function Trail({ items }: { items: Crumb[] }) {
  const m = useCompact();
  return (
    <div style={{ padding: m ? "0 16px" : "0 40px", fontSize: m ? 13 : 15 }}>
      <Breadcrumb items={items} />
    </div>
  );
}

/** Back to the page before, wherever that was, and the way down to this one. */
function Breadcrumb({ items }: { items: Crumb[] }) {
  const m = useCompact();
  const tall = m ? 40 : 28;
  return (
    <div className="flex items-center" style={{ gap: m ? 10 : 14, fontFamily: sans, fontSize: "inherit", minWidth: 0 }}>
      <button type="button" onClick={goBack} data-cursor="hover" className="hover:underline underline-offset-4" style={{ height: tall, flexShrink: 0, fontWeight: 600 }}>
        ← Go back
      </button>
      <span aria-hidden style={{ width: 1, height: 14, flexShrink: 0, background: C.ink, opacity: 0.35 }} />
      <nav aria-label="Breadcrumb" style={{ minWidth: 0 }}>
        <ol className="flex items-center" style={{ listStyle: "none", margin: 0, padding: 0, whiteSpace: "nowrap" }}>
          {items.map(([label, open], i) => (
            <li key={label} className="flex items-center" style={{ minWidth: 0, flexShrink: open ? 0 : 1 }}>
              {i > 0 && <span aria-hidden style={{ margin: "0 5px" }}>/</span>}
              {open ? (
                <button type="button" onClick={open} data-cursor="hover" className="hover:underline underline-offset-4" style={{ height: tall }}>
                  {label}
                </button>
              ) : (
                <span aria-current="page" style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}

/**
 * Scroll the store page (and only it) to an element. `scrollIntoView` must
 * not be used here: it also scrolls every clipped ancestor — including the
 * CSS-3D layer that lays the page onto the iMac — which pushes the whole
 * page off the display and leaves the screen black.
 */
function scrollStoreTo(id: string) {
  const target = document.getElementById(id);
  const root = target?.closest<HTMLElement>("[data-store-root]");
  if (!target || !root) return;
  let top = 0;
  for (let n: HTMLElement | null = target; n && n !== root; n = n.offsetParent as HTMLElement | null) top += n.offsetTop;
  // Clear of what stays at the top.
  const head = root.querySelector<HTMLElement>(".store-head");
  if (head) top -= BAR + (getComputedStyle(head).position === "sticky" ? head.offsetHeight : 0);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
}

// ---- Screens ---------------------------------------------------------------------

/** The deck a new setup starts from. */
const STOCK = "01-classic-ivory";

function ProductCard({ p }: { p: Product }) {
  const select = useCheckout((s) => s.select);
  const add = useCheckout((s) => s.addToCart);
  const goTo = useCheckout((s) => s.goTo);
  // One click adds one; after that the button shows the quantity and opens
  // the cart (where it can be changed) instead of piling more on.
  const inCart = useCheckout((s) => s.cart.reduce((n, c) => (c.productId === p.id ? n + c.qty : n), 0));
  // The complete is shown, and sold, as the visitor last built it.
  const built = useDeckViewer((s) => (p.configurable ? mySetup(s) : undefined));
  const quickAdd = () => {
    if (inCart) return goTo("cart");
    if (p.configurable) {
      const setup = setupOf(STOCK, built);
      add(p.id, setupVariant(setup, built?.name), 1, toSaved(setup, built?.name));
    }
    else add(p.id, [p.colors?.[0].label, p.sizes && "M"].filter(Boolean).join(" · ") || undefined);
  };
  const m = useCompact();
  return (
    // As tall as its row: the button goes to the bottom, however many lines the names beside it take.
    <li className="flex flex-col" style={{ background: C.card, border: `1px solid ${C.line}` }}>
      <button type="button" onClick={() => select(p.id)} data-cursor="hover" className="relative block w-full" aria-label={`View ${p.title}`}>
        {built ? <SetupPicture setup={setupOf(STOCK, built)} ratio="356 / 223" /> : <ProductImage p={p} ratio="356 / 223" />}
        {built && <span style={{ position: "absolute", left: 10, top: 10, background: C.cobalt, color: "#fff", fontFamily: sans, fontWeight: 700, fontSize: 11, lineHeight: "20px", padding: "0 8px" }}>Your setup</span>}
      </button>
      <div className="flex flex-1 flex-col" style={{ padding: m ? "10px 10px 10px" : "12px 14px 14px" }}>
        <div className="flex items-start justify-between" style={{ gap: 6 }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontFamily: sans, fontWeight: 600, fontSize: m ? 14 : 17, lineHeight: m ? 1.25 : undefined, margin: 0 }}>{p.shortTitle}</p>
            <p style={{ fontFamily: sans, fontWeight: 700, fontSize: m ? 18 : 22, margin: "2px 0 0" }}>${p.price}</p>
          </div>
          <button
            type="button"
            onClick={quickAdd}
            aria-label={inCart ? `${p.shortTitle}: ${inCart} in cart — view cart` : `Add ${p.shortTitle} to cart`}
            data-cursor="hover"
            className="hover:bg-black hover:text-white transition-colors"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              minWidth: m ? 30 : 24,
              height: m ? 30 : 24,
              padding: inCart ? "0 6px" : 0,
              borderRadius: 15,
              border: `1.5px solid ${C.ink}`,
              lineHeight: 1,
              fontSize: 13,
              fontWeight: inCart ? 700 : 400,
              background: inCart ? C.ink : undefined,
              color: inCart ? "#fff" : undefined,
            }}
          >
            {inCart || (
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                <path d="M5 0.5v9M0.5 5h9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
        <div style={{ marginTop: "auto", paddingTop: 10 }}>
          <PrimaryButton full onClick={() => select(p.id)}>
            View product
          </PrimaryButton>
        </div>
      </div>
    </li>
  );
}

const itemsOf = ({ value, kind }: Pick<Place, "value" | "kind">) => PRODUCTS.filter((p) => (kind ? kind.products.includes(p.id) : value === "all" || p.collection === value));

function HomeScreen({ value: filter, kind, browsing }: Pick<Place, "value" | "kind" | "browsing">) {
  const wide = useContext(Wide);
  const select = useCheckout((s) => s.select);
  const items = itemsOf({ value: filter, kind });
  const m = useCompact();
  return (
    <>
      {!browsing && (
        <div className="grid" style={{ gridTemplateColumns: m ? "1fr" : "430px 1fr", gap: m ? 20 : 28, padding: m ? "14px 16px 0" : "10px 40px 0" }}>
          <div>
            <Display as="h1" size={m ? 58 : 88}>
              Find your next obsession.
            </Display>
            <p style={{ fontFamily: sans, fontSize: m ? 16 : 18, lineHeight: 1.35, margin: m ? "12px 0 16px" : "16px 0 22px" }}>
              Boards, records, games and old machines.
              <br />
              Same place. Your next find.
            </p>
            <PrimaryButton size="md" onClick={() => scrollStoreTo("selected-finds")}>
              <span style={{ fontSize: 18, padding: "4px 18px", display: "inline-block" }}>Explore the collection</span>
            </PrimaryButton>
          </div>
          <button type="button" onClick={() => select("complete-01")} data-cursor="hover" aria-label="Build your setup" style={{ position: "relative" }}>
            {/* As tall as the words beside it. The same things, stood closer or further apart for each shape that leaves it (scripts/store-hero.sh). */}
            <picture>
              {wide && <source media="(min-width: 1340px)" srcSet="/shop/hero-wide.webp" />}
              {wide && <source media="(max-width: 1119px)" srcSet="/shop/hero-tall.webp" />}
              {wide && <source media="(max-width: 1259px)" srcSet="/shop/hero-near.webp" />}
              <img
                src="/shop/hero.webp"
                srcSet={m ? "/shop/hero-1200.webp 1200w, /shop/hero.webp 1840w" : undefined}
                sizes={m ? "(max-width: 640px) 100vw, 640px" : undefined}
                alt="Things from the shop against a concrete wall: skateboard decks and a pair of trucks, Sessions Vol. 02 on vinyl, a keyboard, a steel crate full of records, and Night Shift as a poster, a cartridge and a cassette"
                style={{ display: "block", width: "100%", objectFit: "cover", ...(m ? { aspectRatio: "1840 / 940" } : { position: "absolute", inset: 0, height: "100%" }) }}
              />
            </picture>
          </button>
        </div>
      )}

      {browsing && <Trail items={[SHOP, [kind ? kind.label : filter === "all" ? "Everything" : COLLECTION_LABEL[filter]]]} />}
      <section id="selected-finds" style={{ padding: m ? `${browsing ? 4 : 28}px 16px 0` : `${browsing ? 8 : 34}px 40px 0` }}>
        <Display as={browsing ? "h1" : "h2"} size={m ? 40 : 52}>
          {kind ? kind.label : filter === "all" ? "Selected finds" : COLLECTION_LABEL[filter]}
        </Display>
        <ul className="grid" style={{ gridTemplateColumns: m ? "repeat(2, minmax(0, 1fr))" : "repeat(4, 1fr)", gap: m ? 10 : 18, marginTop: 14, listStyle: "none", padding: 0 }}>
          {items.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </ul>
      </section>

      <Mantra text="Play. Listen. Ride. Repeat." />
    </>
  );
}

function Mantra({ text }: { text: string }) {
  const m = useCompact();
  return (
    <div className="flex items-center" style={{ gap: m ? 14 : 32, padding: m ? "26px 16px calc(30px + env(safe-area-inset-bottom))" : "28px 40px 34px" }}>
      <Display size={m ? 28 : 46}>{text}</Display>
      <span style={{ flex: 1, minWidth: 12, height: 2, background: C.ink }} />
      <span style={{ width: m ? 28 : 42, height: m ? 12 : 16, flexShrink: 0, background: C.cobalt }} />
    </div>
  );
}

function Accordion({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ borderTop: `1px solid ${C.ink}` }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        data-cursor="hover"
        className="w-full flex items-center justify-between"
        style={{ fontFamily: sans, fontWeight: 600, fontSize: 19, padding: "11px 0" }}
      >
        {title}
        <span style={{ transform: `rotate(${open ? 180 : 0}deg)`, transition: "transform 180ms" }}>⌄</span>
      </button>
      {open && <div style={{ fontFamily: sans, fontSize: 15, lineHeight: 1.5, paddingBottom: 12, color: C.muted }}>{children}</div>}
    </div>
  );
}

function OptionChip({ selected, onClick, children, width }: { selected: boolean; onClick: () => void; children: ReactNode; width?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-cursor="hover"
      className="flex items-center justify-center gap-3"
      style={{
        minWidth: width ?? 72,
        height: 42,
        whiteSpace: "nowrap",
        padding: "0 14px",
        border: `${selected ? 2 : 1}px solid ${selected ? C.cobalt : C.ink}`,
        borderRadius: 2,
        fontFamily: sans,
        fontWeight: 600,
        fontSize: 16,
        background: "#fff",
      }}
    >
      {children}
    </button>
  );
}

function ProductScreen({ id }: { id: string | null }) {
  const setLine = useCheckout((s) => s.setLineQty);
  const goTo = useCheckout((s) => s.goTo);
  const p = productById(id) ?? PRODUCTS[3];
  const gallery = p.gallery ?? (p.image ? [p.image] : []);
  // Back from its 3D view, as it was left there.
  const [seen] = useState(() => choiceOf(p.id));
  const [color, setColor] = useState(seen?.color ?? p.colors?.[0].id);
  const [size, setSize] = useState(seen?.size ?? (p.sizes ? "M" : undefined));
  const [shot, setShot] = useState((seen?.color && p.colorShots?.[seen.color]) || 0);
  const variant = [p.colors?.find((c) => c.id === color)?.label, size].filter(Boolean).join(" · ") || undefined;
  // The counter IS the cart quantity for this variant: adding sets the line
  // to the counter's value, so repeated clicks never stack extra units.
  const lineKey = keyOf(p.id, variant);
  const inCart = useCheckout((s) => s.cart.find((c) => c.key === lineKey)?.qty ?? 0);
  // A pending edit lives only until the variant or the cart line changes.
  const [draft, setDraft] = useState<{ key: string; base: number; qty: number } | null>(null);
  const qty = draft && draft.key === lineKey && draft.base === inCart ? draft.qty : inCart || 1;
  const setQty = (n: number) => setDraft({ key: lineKey, base: inCart, qty: n });
  const synced = inCart > 0 && inCart === qty;
  const m = useCompact();
  // Too many to name in a row of chips: each is its own picture, which then stand in for the gallery's.
  const pictured = (p.colors?.length ?? 0) > 6;
  const pick = (id: string) => {
    setColor(id);
    const i = p.colorShots?.[id];
    if (i !== undefined) setShot(i);
  };
  const show = (i: number) => {
    setShot(i);
    // Where each photo is another graphic, the one in view is the one chosen.
    const its = pictured && p.colors?.find((c) => p.colorShots?.[c.id] === i);
    if (its) setColor(its.id);
  };

  return (
    <>
      <Trail items={[SHOP, collectionCrumb(p.collection), [p.shortTitle]]} />
      <div style={{ margin: m ? "8px 16px 0" : "10px 40px 0", borderTop: `1px solid ${C.ink}` }} />
      <div className="grid" style={{ gridTemplateColumns: m ? "minmax(0, 1fr)" : "1.18fr 1fr", gap: m ? 18 : 40, padding: m ? "14px 16px 0" : "22px 40px 0" }}>
        <div style={{ position: "relative" }}>
          <View3D choice={{ productId: p.id, color, size }} ratio="853 / 513" />
          {gallery.length > 1 ? (
            <ProductGallery photos={gallery} shot={shot} onShot={show} title={p.title} compact={m} thumbs={!pictured} />
          ) : (
            <ProductImage p={p} src={gallery[0]} ratio="853 / 513" scale={m ? 1.1 : 2.2} alt={p.title} />
          )}
        </div>
        <div>
          <p style={{ fontFamily: sans, fontWeight: 700, fontSize: 14, letterSpacing: "0.06em", color: C.cobalt, margin: 0 }}>
            {COLLECTION_LABEL[p.collection].toUpperCase()} / COLLECTION {p.index}
          </p>
          <div style={{ marginTop: 8 }}>
            <Display as="h1" size={m ? 46 : 66}>
              {p.title}
            </Display>
          </div>
          <p style={{ fontFamily: display, fontWeight: 900, fontSize: m ? 34 : 40, margin: "6px 0 2px" }}>${p.price}</p>
          <p style={{ fontFamily: sans, fontSize: m ? 16 : 18, lineHeight: 1.35, margin: 0 }}>{p.tagline}</p>

          <div className="grid items-center" style={{ gridTemplateColumns: m ? "minmax(0, 1fr)" : "96px 1fr", rowGap: m ? 8 : 18, marginTop: m ? 18 : 22, fontFamily: sans, fontWeight: 600, fontSize: m ? 16 : 18 }}>
            {pictured && (
              <div style={{ gridColumn: "1 / -1", marginBottom: m ? 8 : 0 }}>
                <p style={{ margin: 0 }}>
                  Graphic {color && <span style={{ fontWeight: 400 }}>— {p.colors!.find((c) => c.id === color)?.label}</span>}
                </p>
                <div className="grid" style={{ gridTemplateColumns: `repeat(${m ? 4 : 5}, 1fr)`, gap: 8, marginTop: 10 }}>
                  {p.colors!.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => pick(c.id)}
                      aria-label={c.label}
                      aria-pressed={color === c.id}
                      data-cursor="hover"
                      style={{ outline: color === c.id ? `3px solid ${C.cobalt}` : "none", outlineOffset: -3 }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={thumb(gallery[p.colorShots![c.id]])} alt="" style={{ width: "100%", aspectRatio: "3 / 2", objectFit: "cover", display: "block" }} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {p.colors && !pictured && (
              <>
                <span>Color</span>
                <div className="flex flex-wrap" style={{ gap: m ? 10 : 16, marginBottom: m ? 8 : 0 }}>
                  {p.colors.map((c) => (
                    <OptionChip key={c.id} selected={color === c.id} onClick={() => pick(c.id)}
                      width={m ? undefined : 150}
                    >
                      <span className="shrink-0" style={{ width: 28, height: 20, background: c.swatch, border: `1px solid ${C.line}` }} />
                      {c.label}
                    </OptionChip>
                  ))}
                </div>
              </>
            )}
            {p.sizes && (
              <>
                <span>Size</span>
                <div className="flex flex-wrap items-center" style={{ gap: m ? 8 : 12, marginBottom: m ? 8 : 0 }}>
                  {p.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSize(s)}
                      aria-pressed={size === s}
                      data-cursor="hover"
                      style={{
                        width: m ? 54 : 70,
                        height: 42,
                        border: `1px solid ${C.ink}`,
                        background: size === s ? C.ink : "#fff",
                        color: size === s ? "#fff" : C.ink,
                        fontWeight: 600,
                        borderRadius: 2,
                      }}
                    >
                      {s}
                    </button>
                  ))}
                  <span style={{ fontSize: 15, textDecoration: "underline", marginLeft: 10 }}>Size guide</span>
                </div>
              </>
            )}
            <span>Quantity</span>
            <div className="flex items-center" style={{ gap: m ? 10 : 24 }}>
              <div className="flex items-center justify-between" style={{ width: m ? 112 : 140, flexShrink: 0, height: m ? 48 : 46, border: `1px solid ${C.ink}`, padding: "0 14px", borderRadius: 2, background: "#fff" }}>
                <button type="button" aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))} data-cursor="hover" style={{ fontSize: 22 }}>
                  −
                </button>
                <span>{qty}</span>
                <button type="button" aria-label="Increase quantity" onClick={() => setQty(qty + 1)} data-cursor="hover" style={{ fontSize: 22 }}>
                  +
                </button>
              </div>
              <div className="flex-1">
                <button
                  type="button"
                  data-cursor="hover"
                  onClick={() => {
                    if (synced) goTo("cart");
                    else setLine(p.id, variant, qty);
                  }}
                  className="w-full hover:opacity-90"
                  style={{ height: 48, background: C.ink, color: "#fff", fontFamily: sans, fontWeight: 700, fontSize: m ? 16 : 20, borderRadius: 2 }}
                >
                  {synced ? `In cart (${inCart}) — view cart` : inCart ? `Update cart to ${qty}` : "Add to cart"}
                </button>
              </div>
            </div>
          </div>
          {inCart > 0 && (
            <div style={{ marginTop: 8, textAlign: "right" }}>
              <TextLink onClick={() => goTo("cart")}>Go to cart →</TextLink>
            </div>
          )}
          <div style={{ marginTop: 20 }}>
            <Accordion title="Details">
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {p.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </Accordion>
            {p.sizes && <Accordion title="Fit & sizing">Relaxed fit. Model is 1.80 m and wears M.</Accordion>}
            <Accordion title="Demo purchase info">This is a concept store. Checkout is simulated and never asks for real card details.</Accordion>
            <div style={{ borderTop: `1px solid ${C.ink}` }} />
          </div>
          <p style={{ fontFamily: sans, fontStyle: "italic", fontSize: 15, color: C.muted, marginTop: 14 }}>Concept product. Checkout is simulated.</p>
        </div>
      </div>
      {p.id === "desktop-tee" && (
        <div className="grid items-center" style={{ gridTemplateColumns: m ? "1fr 1fr" : "380px 1fr 1fr", gap: m ? 10 : 18, padding: m ? "28px 16px 0" : "34px 40px 0" }}>
          <div style={{ gridColumn: m ? "1 / -1" : undefined }}>
            <Display size={m ? 36 : 52}>Details that matter</Display>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/shop/tee-detail-1.webp" alt="" style={{ width: "100%", height: 110, objectFit: "cover" }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/shop/tee-detail-2.webp" alt="" style={{ width: "100%", height: 110, objectFit: "cover" }} />
        </div>
      )}
      <Mantra text={p.collection === "retro" ? "Old hardware. New connections." : "Play. Listen. Ride. Repeat."} />
    </>
  );
}

const DECKS = Object.keys(DECK_INFO) as Setup["graphic"][];
const VIEWS: [SetupView, string][] = [["graphic", "Graphic"], ["grip", "Grip"], ["apart", "Exploded"]];

/** The colours a part comes in. */
function Swatches({ label, list, chosen, pick }: { label: string; list: Finish[]; chosen: Finish; pick: (f: Finish) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center" style={{ gap: 10 }}>
      {list.map((f) => (
        <button
          key={f.id}
          type="button"
          role="radio"
          aria-checked={f === chosen}
          aria-label={f.label}
          title={f.label}
          data-cursor="hover"
          onClick={() => pick(f)}
          style={{ width: 34, height: 34, borderRadius: 17, background: SWATCH[f.id] ?? f.color, border: `1px solid ${C.muted}`, boxShadow: f === chosen ? `0 0 0 2px ${C.card}, 0 0 0 4px ${C.cobalt}` : undefined }}
        />
      ))}
    </div>
  );
}

/**
 * The skate wall's complete, with the wall's own choices (stores/deckViewer).
 * It opens on the setup the visitor built there, if there is one.
 */
function SetupScreen() {
  const add = useCheckout((s) => s.addToCart);
  const goTo = useCheckout((s) => s.goTo);
  const pick = useDeckViewer((s) => s.pick);
  const saved = useDeckViewer((s) => s.saved);
  const picked = useDeckViewer((s) => s.picked);
  const [{ setup, name }, setBuilt] = useState(() => {
    const mine = choiceOf(COMPLETE_ID)?.setup ?? mySetup(useDeckViewer.getState());
    return { setup: setupOf(STOCK, mine), name: mine?.name ?? "" };
  });
  const [view, setView] = useState<SetupView>("graphic");
  const [open, setOpen] = useState("deck");
  /** Changes a part, and shows the side it is on. */
  const change = (part: Partial<Setup>, on: SetupView) => {
    setBuilt((b) => ({ ...b, setup: { ...b.setup, ...part } }));
    setView(on);
  };
  const load = (s: SavedSetup) => {
    setBuilt({ setup: setupOf(s.graphic, s), name: s.name });
    setView("graphic");
  };
  const own = Object.values(saved);
  if (picked && !own.some((s) => sameSetup(s, setupOf(picked.graphic, picked), picked.name))) own.push(picked);
  own.reverse();

  const total = SETUP_PARTS.reduce((s, p) => s + p.price, 0);
  const variant = setupVariant(setup, name);
  const added = useCheckout((s) => s.cart.some((c) => c.key === keyOf(COMPLETE_ID, variant)));
  const m = useCompact();
  const option: Record<string, string> = {
    deck: `${DECK_INFO[setup.graphic].title}${setup.top === DECK_TOPS[0] ? "" : ` · ${setup.top.label.toLowerCase()} top`}`,
    grip: setup.mark === "none" ? "" : MARK_LABEL[setup.mark],
    trucks: setup.trucks.label,
    wheels: setup.wheels.label,
  };
  const chip = (on: boolean) => ({ border: `${on ? 2 : 1}px solid ${on ? C.cobalt : C.ink}`, background: "#fff", borderRadius: 2, height: 36, padding: "0 14px", fontFamily: sans, fontWeight: 600, fontSize: 14 });
  const choices: Record<string, ReactNode> = {
    deck: (
      <>
        <p style={{ margin: "0 0 8px" }}>Top of the deck, under the grip</p>
        <Swatches label="Top" list={DECK_TOPS} chosen={setup.top} pick={(top) => change({ top }, "apart")} />
      </>
    ),
    grip: (
      <>
        <p style={{ margin: "0 0 8px" }}>Plain, a cut that shows the top of the deck, or the shop’s logo</p>
        <div role="radiogroup" aria-label="Grip mark" className="flex flex-wrap" style={{ gap: 8 }}>
          {GRIP_MARKS.map((mark) => (
            <button key={mark} type="button" role="radio" aria-checked={mark === setup.mark} data-cursor="hover" onClick={() => change({ mark }, "grip")} style={chip(mark === setup.mark)}>
              {MARK_LABEL[mark]}
            </button>
          ))}
        </div>
      </>
    ),
    trucks: <Swatches label="Trucks" list={TRUCK_FINISHES} chosen={setup.trucks} pick={(trucks) => change({ trucks }, "graphic")} />,
    wheels: <Swatches label="Wheels" list={WHEEL_COLORS} chosen={setup.wheels} pick={(wheels) => change({ wheels }, "graphic")} />,
  };

  return (
    <>
      <div className={m ? "flex flex-col-reverse" : "flex items-center gap-8"} style={{ gap: m ? 8 : undefined, padding: m ? "4px 16px 14px" : "10px 40px 18px", fontSize: m ? 13 : 15 }}>
        <Display as="h1" size={m ? 48 : 76}>
          Build your setup.
        </Display>
        {!m && <span style={{ width: 1, height: 40, background: C.ink }} />}
        <Breadcrumb items={[SHOP, collectionCrumb("skate"), ["Custom setup"]]} />
      </div>
      {own.length > 0 && (
        <div className="flex flex-wrap items-center" role="group" aria-label="Your setups" style={{ gap: 10, padding: m ? "0 12px 14px" : "0 28px 16px", fontFamily: sans, fontWeight: 600, fontSize: 15 }}>
          <span style={{ marginRight: 4 }}>Your setups</span>
          {own.map((s, i) => {
            const on = sameSetup(s, setup, name);
            return (
              <button key={i} type="button" aria-pressed={on} data-cursor="hover" onClick={() => load(s)} style={chip(on)}>
                {s.name || DECK_INFO[s.graphic].title}
              </button>
            );
          })}
          <button type="button" data-cursor="hover" className="hover:underline underline-offset-4" style={{ height: 36, padding: "0 6px", fontSize: 14 }} onClick={() => load(toSaved(setupOf(STOCK)))}>
            Start from stock
          </button>
        </div>
      )}
      <div className="grid" style={{ gridTemplateColumns: m ? "minmax(0, 1fr)" : "minmax(0, 1.6fr) minmax(0, 1fr)", gap: m ? 14 : 18, padding: m ? "0 12px" : "0 28px" }}>
        <div style={{ position: "relative", background: "#1c1d1f", alignSelf: "start" }}>
          <View3D choice={{ productId: COMPLETE_ID, setup: toSaved(setup, name) }} ratio="905 / 496" />
          <SetupPicture setup={setup} view={view} ratio="905 / 496" alt={`${VIEWS.find(([v]) => v === view)![1]} view: ${variant}`} />
          <div className="flex" role="group" aria-label="View" style={{ gap: m ? 8 : 12, position: "absolute", top: m ? 10 : 22, left: m ? 10 : 26 }}>
            {VIEWS.map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                aria-pressed={view === v}
                data-cursor="hover"
                style={{ background: C.ink, color: "#fff", border: `2px solid ${view === v ? C.cobalt : "#3a3c40"}`, padding: m ? "5px 12px" : "6px 22px", fontFamily: sans, fontWeight: 600, fontSize: m ? 13 : 15, borderRadius: 3 }}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ color: "#fff", padding: m ? "10px 12px 12px" : "14px 22px 18px", fontFamily: sans, fontWeight: 600, fontSize: m ? 14 : 15 }}>
            <p style={{ margin: "0 0 8px" }}>Deck graphic: {DECK_INFO[setup.graphic].title}</p>
            <div role="radiogroup" aria-label="Deck graphic" className="grid" style={{ gridTemplateColumns: `repeat(${m ? 4 : 7}, minmax(0, 1fr))`, gap: 6 }}>
              {DECKS.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={setup.graphic === g}
                  aria-label={DECK_INFO[g].title}
                  title={DECK_INFO[g].title}
                  onClick={() => change({ graphic: g }, "graphic")}
                  data-cursor="hover"
                  style={{ border: `2px solid ${setup.graphic === g ? C.cobalt : "transparent"}`, borderRadius: 4, background: "#34363a", overflow: "hidden" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/shop/setup/graphic/deck/thumb/${g}.webp`} alt="" style={{ width: "100%", aspectRatio: "2.4", objectFit: "cover", display: "block" }} />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div style={{ background: C.card, border: `1px solid ${C.line}` }}>
            {SETUP_PARTS.map((part) => (
              <div key={part.id} style={{ borderBottom: `1px solid ${C.line}` }}>
                <button
                  type="button"
                  onClick={() => setOpen(open === part.id ? "" : part.id)}
                  aria-expanded={open === part.id}
                  data-cursor="hover"
                  className="w-full grid items-center"
                  style={{ gridTemplateColumns: m ? "92px minmax(0, 1fr) 46px 16px" : "118px 1fr 34px 58px 20px", columnGap: m ? 6 : undefined, padding: m ? "10px 12px" : "9px 16px", textAlign: "left" }}
                >
                  <span style={{ fontFamily: display, fontWeight: 800, fontSize: m ? 22 : 28 }}>{part.label}</span>
                  <span style={{ fontFamily: sans, fontSize: m ? 13 : 14 }}>{part.id === "grip" ? [part.option, option.grip].filter(Boolean).join(" · ") : [option[part.id], part.option].filter(Boolean).join(" · ")}</span>
                  {!m && <span style={{ fontFamily: sans, fontSize: 15 }}>1 ×</span>}
                  <span style={{ fontFamily: display, fontWeight: 900, fontSize: m ? 22 : 28 }}>${part.price}</span>
                  <span>{open === part.id ? "⌃" : "⌄"}</span>
                </button>
                {open === part.id && (
                  <div style={{ fontFamily: sans, fontSize: 14, color: C.muted, padding: m ? "2px 12px 14px" : "2px 16px 14px" }}>{choices[part.id] ?? <>Standard Rectangle&apos;s spec — included in every complete.</>}</div>
                )}
              </div>
            ))}
          </div>
          <div style={{ background: C.card, border: `1px solid ${C.line}`, padding: "14px 16px 10px" }}>
            <input
              type="text"
              value={name}
              maxLength={24}
              placeholder="Name your setup (optional)"
              aria-label="Name your setup"
              onChange={(e) => setBuilt((b) => ({ ...b, name: e.target.value }))}
              style={{ width: "100%", height: 42, border: `1px solid ${C.ink}`, borderRadius: 2, background: "#fff", padding: "0 12px", marginBottom: 12, fontFamily: sans, fontSize: 16 }}
            />
            <div className="flex items-center justify-between">
              <Display size={m ? 28 : 40}>Your setup total</Display>
              <span style={{ fontFamily: display, fontWeight: 900, fontSize: m ? 38 : 48 }}>${total}</span>
            </div>
            <div style={{ marginTop: 10 }}>
              <PrimaryButton
                full
                size="lg"
                onClick={() => {
                  if (added) return goTo("cart");
                  add(COMPLETE_ID, variant, 1, toSaved(setup, name));
                  pick(toSaved(setup, name));
                }}
              >
                {added ? "View cart" : "Add setup to cart"}
              </PrimaryButton>
            </div>
            <p style={{ fontFamily: sans, fontSize: 13, textAlign: "center", margin: "8px 0 0" }}>Complete setup. Demo purchase only.</p>
          </div>
        </div>
      </div>
      <Mantra text="Every part. Your choice." />
    </>
  );
}

function CartScreen() {
  const cart = useCheckout((s) => s.cart);
  const inc = useCheckout((s) => s.incQty);
  const dec = useCheckout((s) => s.decQty);
  const remove = useCheckout((s) => s.removeFromCart);
  const goTo = useCheckout((s) => s.goTo);
  const total = useCheckout((s) => s.totalPrice());
  const m = useCompact();
  return (
    <>
      <Trail items={[SHOP, ["Cart"]]} />
      <div style={{ padding: m ? "8px 16px 0" : "18px 40px 0" }}>
        <Display as="h1" size={m ? 48 : 76}>
          Your cart.
        </Display>
      </div>
      {cart.length === 0 ? (
        <div style={{ padding: m ? "20px 16px" : "26px 40px", fontFamily: sans, fontSize: 18 }}>
          <p>Nothing here yet.</p>
          <div style={{ marginTop: 14 }}>
            <PrimaryButton onClick={() => goTo("home")}>Browse the shop</PrimaryButton>
          </div>
        </div>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: m ? "minmax(0, 1fr)" : "1.6fr 1fr", gap: m ? 20 : 32, padding: m ? "16px 16px calc(28px + env(safe-area-inset-bottom))" : "22px 40px 0" }}>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, borderTop: `1px solid ${C.ink}` }}>
            {cart.map((c) => {
              const p = productById(c.productId)!;
              if (m)
                return (
                  <li key={c.key} className="grid" style={{ gridTemplateColumns: "92px minmax(0, 1fr)", gap: 12, padding: "14px 0", borderBottom: `1px solid ${C.line}`, fontFamily: sans }}>
                    {c.setup ? <SetupPicture setup={setupOf(c.setup.graphic, c.setup)} ratio="356 / 223" width={92} /> : <ProductImage p={p} src={variantImage(p, c.variant)} ratio="356 / 223" width={92} scale={0.36} />}
                    <div>
                      <div className="flex items-start justify-between" style={{ gap: 8 }}>
                        <p style={{ fontWeight: 700, fontSize: 16, lineHeight: 1.25, margin: 0 }}>{p.title}</p>
                        <button type="button" aria-label={`Remove ${p.title}`} onClick={() => remove(c.key)} style={{ fontSize: 22, lineHeight: 1, color: C.muted, width: 28, height: 28, flexShrink: 0, marginTop: -4 }}>
                          ×
                        </button>
                      </div>
                      <p style={{ fontSize: 13, color: C.muted, margin: "2px 0 0" }}>
                        {COLLECTION_LABEL[p.collection]}
                        {c.variant ? ` · ${c.variant}` : ""}
                      </p>
                      <div className="flex items-center justify-between" style={{ marginTop: 10 }}>
                        <div className="flex items-center justify-between" style={{ width: 112, height: 40, border: `1px solid ${C.ink}`, padding: "0 12px", background: "#fff" }}>
                          <button type="button" aria-label="Decrease" onClick={() => dec(c.key)} style={{ fontSize: 20, width: 24 }}>
                            −
                          </button>
                          <span>{c.qty}</span>
                          <button type="button" aria-label="Increase" onClick={() => inc(c.key)} style={{ fontSize: 20, width: 24 }}>
                            +
                          </button>
                        </div>
                        <span style={{ fontFamily: display, fontWeight: 900, fontSize: 26 }}>${p.price * c.qty}</span>
                      </div>
                    </div>
                  </li>
                );
              return (
                <li key={c.key} className="grid items-center" style={{ gridTemplateColumns: "150px 1fr 140px 90px 28px", gap: 18, padding: "14px 0", borderBottom: `1px solid ${C.line}`, fontFamily: sans }}>
                  {c.setup ? <SetupPicture setup={setupOf(c.setup.graphic, c.setup)} ratio="356 / 223" width={150} /> : <ProductImage p={p} src={variantImage(p, c.variant)} ratio="356 / 223" width={150} scale={0.55} />}
                  <div>
                    <p style={{ fontWeight: 700, fontSize: 18, margin: 0 }}>{p.title}</p>
                    <p style={{ fontSize: 14, color: C.muted, margin: "2px 0 0" }}>
                      {COLLECTION_LABEL[p.collection]}
                      {c.variant ? ` · ${c.variant}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center justify-between" style={{ height: 40, border: `1px solid ${C.ink}`, padding: "0 12px", background: "#fff" }}>
                    <button type="button" aria-label="Decrease" onClick={() => dec(c.key)} data-cursor="hover" style={{ fontSize: 20 }}>
                      −
                    </button>
                    <span>{c.qty}</span>
                    <button type="button" aria-label="Increase" onClick={() => inc(c.key)} data-cursor="hover" style={{ fontSize: 20 }}>
                      +
                    </button>
                  </div>
                  <span style={{ fontFamily: display, fontWeight: 900, fontSize: 28, textAlign: "right" }}>${p.price * c.qty}</span>
                  <button type="button" aria-label={`Remove ${p.title}`} onClick={() => remove(c.key)} data-cursor="hover" style={{ fontSize: 20, color: C.muted }}>
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
          <Summary total={total} cta="Checkout" onCta={() => goTo("checkout")} />
        </div>
      )}
    </>
  );
}

/** `cta` is left out where the page already has the button (the phone checkout: one button, under the form). */
function Summary({ total, cta, onCta }: { total: number; cta?: string; onCta?: () => void }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, padding: 20, alignSelf: "start" }}>
      {[
        ["Subtotal", `$${total}`],
        ["Shipping", "Pick up in store"],
      ].map(([k, v]) => (
        <div key={k} className="flex justify-between" style={{ fontFamily: sans, fontSize: 16, padding: "4px 0" }}>
          <span>{k}</span>
          <span>{v}</span>
        </div>
      ))}
      <div className="flex items-center justify-between" style={{ borderTop: `1px solid ${C.ink}`, marginTop: 10, paddingTop: 10 }}>
        <Display size={36}>Total</Display>
        <span style={{ fontFamily: display, fontWeight: 900, fontSize: 44 }}>${total}</span>
      </div>
      {cta && (
        <div style={{ marginTop: 12 }}>
          <PrimaryButton full size="lg" onClick={onCta}>
            {cta}
          </PrimaryButton>
        </div>
      )}
      <p style={{ fontFamily: sans, fontSize: 13, textAlign: "center", margin: "8px 0 0" }}>Demo purchase. No real card is ever requested.</p>
    </div>
  );
}

/** What the form says when the order could not be sent. */
const SEND_ERROR: Record<string, string> = {
  rate_limited: "Too many orders from here for now. Try again in a while.",
  invalid: "Check your name and email, then try again.",
  forbidden: "This order could not be verified. Reload the page and try again.",
};

function CheckoutScreen() {
  const total = useCheckout((s) => s.totalPrice());
  const cart = useCheckout((s) => s.cart);
  const complete = useCheckout((s) => s.completePurchase);
  const goTo = useCheckout((s) => s.goTo);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  // Honeypot: off-screen and unlabelled for people, tempting for form-filling bots.
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const openedAt = useRef(0);
  const m = useCompact();
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  const field = { width: "100%", height: 46, border: `1px solid ${C.ink}`, padding: "0 14px", fontFamily: sans, fontSize: 16, background: "#fff", borderRadius: 2 };

  // The order goes to the studio (stored + emailed, see app/api/orders); the
  // walkthrough only moves on to the handoff once it has been accepted.
  const send = async () => {
    if (sending || cart.length === 0) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          consent,
          website,
          elapsedMs: Math.round(performance.now() - openedAt.current),
          lines: cart.map((c) => ({ productId: c.productId, variant: c.variant, qty: c.qty })),
        }),
      });
      const data: { ok?: boolean; number?: string; claim?: string; error?: string } = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(SEND_ERROR[data.error ?? ""] ?? "Your order could not be sent. Try again in a moment.");
        return;
      }
      // Saves typing it again if they create a profile afterwards (memory only).
      useProfile.getState().setEmailHint(email.trim());
      complete(name, data.number, data.claim);
    } catch {
      setError("Your order could not be sent. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Trail items={[SHOP, ["Cart", () => goTo("cart")], ["Checkout"]]} />
      <div style={{ padding: m ? "8px 16px 0" : "18px 40px 0" }}>
        <Display as="h1" size={m ? 48 : 76}>
          Checkout.
        </Display>
      </div>
      <div className={m ? "flex flex-col-reverse" : "grid"} style={{ gridTemplateColumns: "1.6fr 1fr", gap: m ? 20 : 32, padding: m ? "16px 16px calc(28px + env(safe-area-inset-bottom))" : "22px 40px 30px" }}>
        <form
          ref={form}
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="flex flex-col gap-4"
          style={{ fontFamily: sans, fontWeight: 600, fontSize: 16 }}
        >
          <label className="flex flex-col gap-2">
            Name for pick-up
            <input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex" style={field} />
          </label>
          <label className="flex flex-col gap-2">
            Email
            <input required maxLength={254} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={field} />
          </label>
          <div aria-hidden style={{ position: "absolute", left: -9999, width: 1, height: 1, overflow: "hidden" }}>
            <label>
              Website
              <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          <label className="flex items-start gap-3" style={{ fontWeight: 400, fontSize: 15, lineHeight: 1.45 }} data-cursor="hover">
            <input required type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 20, height: 20, marginTop: 1, accentColor: C.cobalt, flexShrink: 0 }} />
            <span>
              Send my name, email and this order to the studio behind Rectangle&apos;s. They are stored privately for up to a year, used only to reply to me, and never published or shared.
            </span>
          </label>
          <div style={{ border: `1px dashed ${C.muted}`, padding: 16, fontWeight: 400, color: C.muted, lineHeight: 1.5 }}>
            <strong style={{ color: C.ink }}>Payment — demo.</strong> This is a concept store. No card details are requested or stored; confirming completes a
            simulated purchase and your bag is waiting at the counter.
          </div>
          <p role="alert" style={{ margin: 0, minHeight: 22, fontWeight: 600, fontSize: 15, color: "#b3261e" }}>
            {error}
          </p>
          <div className={m ? "flex flex-col-reverse gap-3" : "flex gap-4"}>
            <button type="button" onClick={() => goTo("cart")} data-cursor="hover" style={{ height: 48, padding: "0 22px", border: `1px solid ${C.ink}`, borderRadius: 2, fontWeight: 600 }}>
              Back to cart
            </button>
            <button type="submit" disabled={sending} data-cursor="hover" className="flex-1 hover:opacity-90 disabled:opacity-50" style={{ minHeight: 48, flexBasis: m ? "auto" : undefined, background: C.ink, color: "#fff", fontWeight: 700, fontSize: 18, borderRadius: 2 }}>
              {sending ? "Sending your order…" : "Complete demo purchase"}
            </button>
          </div>
        </form>
        {/* The summary's button submits the same form, so the browser checks the fields first. */}
        <Summary total={total} cta={m ? undefined : sending ? "Sending…" : "Complete demo purchase"} onCta={() => form.current?.requestSubmit()} />
      </div>
    </>
  );
}

function ConfirmedScreen() {
  const close = useCheckout((s) => s.close);
  const goTo = useCheckout((s) => s.goTo);
  const order = useCheckout((s) => s.order);
  const m = useCompact();
  return (
    <div className="flex flex-col items-center justify-center text-center" style={{ padding: m ? "40px 16px calc(40px + env(safe-area-inset-bottom))" : "54px 40px", gap: m ? 14 : 18 }}>
      <span
        aria-hidden
        className="flex items-center justify-center"
        style={{ width: m ? 64 : 84, height: m ? 64 : 84, borderRadius: 42, background: C.cobalt, color: "#fff", fontSize: m ? 34 : 44 }}
      >
        ✓
      </span>
      <Display as="h1" size={m ? 50 : 84}>
        Demo purchase confirmed.
      </Display>
      <p style={{ fontFamily: sans, fontSize: m ? 16 : 19, maxWidth: 560, margin: 0 }}>
        {order?.name ? `Thanks, ${order.name}. ` : ""}William is bagging your order at the counter. No real payment was taken.
      </p>
      {order && (
        <p style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: m ? 12 : 15, lineHeight: 1.6, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, margin: 0 }}>
          Order {order.number} · {order.items} {order.items === 1 ? "item" : "items"} · ${order.total} · Receipt in the bag
          <br />
          On your way out you can create a profile to keep it
        </p>
      )}
      <div className={m ? "flex flex-col gap-3 w-full" : "flex gap-4"} style={{ marginTop: 10 }}>
        <PrimaryButton
          size="lg"
          full={m}
          onClick={() => {
            // Storyboard 10 → 11: leave the iMac and walk to the bag handoff.
            close();
            const handoff = KEYFRAMES.findIndex((k) => k.id === "handoff");
            window.setTimeout(() => scrollToSection(handoff), 250);
          }}
        >
          Pick up your bag
        </PrimaryButton>
        <button type="button" onClick={() => goTo("home")} data-cursor="hover" style={{ minHeight: 48, padding: "0 24px", border: `1px solid ${C.ink}`, borderRadius: 2, fontFamily: sans, fontWeight: 600, fontSize: 16 }}>
          Keep browsing
        </button>
      </div>
    </div>
  );
}

// ---- Page shell ------------------------------------------------------------------

/** Page transition timings, ms. */
/** The paper's grain. */
const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.05 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";
const PAGE_OUT_MS = 220;
const PAGE_IN_MS = 520;
/** The longest a page waits for its first pictures before it shows without them. */
const PICTURES_MS = 600;
const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));

/** The pictures a page opens with, ready to be painted. */
function firstPictures({ screen, selectedId, value, kind }: Place) {
  const p = productById(selectedId);
  const first = screen === "home" ? itemsOf({ value, kind }).slice(0, 4).map((i) => i.image) : screen === "product" ? [p?.gallery?.[0] ?? p?.image] : [];
  return Promise.all(
    first.map((src) => {
      if (!src) return;
      const img = new Image();
      Object.assign(img, photoSet(src));
      img.src = src;
      return img.decode().catch(() => {});
    }),
  );
}

/** On the iMac's display by default; `compact` is the phone's layout, `wide` the display's own filling a computer's window. */
export function StorePage({ compact = false, wide = false }: { compact?: boolean; wide?: boolean }) {
  const own = compact || wide;
  const name = usePlace((s) => s.name);
  const scroller = useRef<HTMLDivElement>(null);
  // Page transition: the current page fades out while the next one's first
  // pictures arrive, then the next one fades in. `shown` lags behind for that.
  const [shown, setShown] = useState(() => usePlace.getState());
  const leaving = shown.name !== name;

  useEffect(() => {
    if (!leaving) return;
    let over = false;
    const next = usePlace.getState();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void Promise.all([wait(reduced ? 0 : PAGE_OUT_MS), Promise.race([firstPictures(next.place), wait(PICTURES_MS)])]).then(() => {
      if (!over) setShown(next);
    });
    return () => {
      over = true;
    };
  }, [name, leaving]);

  // Each page starts at its top, or where it was left when coming back to it.
  useLayoutEffect(() => {
    const page = scroller.current;
    if (leaving || !page) return;
    // With the logo and the menu already up against the bar, they stay there: the notice above them does not push them down again.
    const head = page.querySelector<HTMLElement>(".store-head");
    const notice = (head?.previousElementSibling as HTMLElement | null)?.offsetHeight ?? 0;
    const held = head && getComputedStyle(head).position === "sticky" && page.scrollTop >= notice ? notice : 0;
    page.scrollTo({ top: takeLanding() || held, behavior: "instant" });
  }, [shown, leaving]);

  return (
    <div
      ref={scroller}
      data-lenis-prevent
      data-store-root
      style={{
        position: "relative",
        width: own ? "100%" : STORE_W,
        height: own ? "100%" : STORE_H,
        overflowY: "auto",
        overscrollBehavior: "contain",
        overflowX: "hidden",
        background: C.paper,
        color: C.ink,
        backgroundImage: GRAIN,
      }}
    >
      <Compact.Provider value={compact}>
      <Wide.Provider value={wide}>
      <Side.Provider value={compact ? "16px" : wide ? `max(40px, calc(50% - ${WIDE / 2 - 40}px))` : "40px"}>
        <Header />
      </Side.Provider>
      <div key={shown.name} className={leaving ? "store-page store-page-out" : "store-page"} style={wide ? { maxWidth: WIDE, margin: "0 auto" } : undefined}>
        {shown.place.screen === "home" && <HomeScreen {...shown.place} />}
        {shown.place.screen === "product" && <ProductScreen id={shown.place.selectedId} />}
        {shown.place.screen === "setup" && <SetupScreen />}
        {shown.place.screen === "cart" && <CartScreen />}
        {shown.place.screen === "checkout" && <CheckoutScreen />}
        {shown.place.screen === "confirmed" && <ConfirmedScreen />}
      </div>
      </Wide.Provider>
      </Compact.Provider>
      <style>{`
        .store-head{position:sticky;top:${BAR}px;z-index:4;background:${C.paper} ${GRAIN};transition:box-shadow .2s ease}
        .store-head[data-stuck=true]{box-shadow:0 1px 0 rgba(17,18,20,.12),0 8px 20px rgba(17,18,20,.14)}
        /* A phone on its side has no height to spare. */
        @media (max-height:480px){.store-head{position:static}.store-head[data-stuck=true]{box-shadow:none}}
        .store-page{animation:store-page-in ${PAGE_IN_MS}ms cubic-bezier(.22,.8,.24,1) both}
        .store-page-out{animation:store-page-out ${PAGE_OUT_MS}ms ease-in both;pointer-events:none}
        @keyframes store-page-out{to{opacity:0}}
        @keyframes store-page-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion: reduce){.store-page{animation:none}.store-page-out{animation:none;opacity:0}}
      `}</style>
    </div>
  );
}
