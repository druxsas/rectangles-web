"use client";

import { useEffect, useState } from "react";
import { scrollToSection } from "@/components/smooth-scroll";
import overlay from "@/lib/overlay.json";
import { CartIcon } from "@/components/cart-icon";
import { viewCartOnImac } from "@/components/skate/displayControls";
import { SoundButton } from "@/components/shop-sound";
import { SITE_VERSION } from "@/lib/version";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { useCheckout } from "@/stores/checkout";
import { useProfile } from "@/stores/profile";
import { HIDDEN_IN_MENU, useScroll } from "@/stores/scroll";
import { useTravel } from "@/stores/travel";

/**
 * Persistent top navigation — basement-studio-style strip.
 *
 * - Left: logo (back to the facade).
 * - Desktop: section jumps that glide (via Lenis) to the matching stop.
 * - Phones and upright tablets: the same items inside a hamburger menu (full-screen sheet).
 * - Right: the cart with how many items are in it (it opens on the counter
 *   iMac), and the version tag.
 *
 * The bag handoff and the way out are never menu items — they're reached by
 * completing the demo checkout on the iMac. Once there is an order, a
 * "Receipt" button sits on the right, and once the bag is in hand a "Bag"
 * button that puts it out of the view and brings it back. The profile pill is always there: it
 * reads "Sign in" until there is a purchase or a session.
 *
 * The scene underneath is always dark; the nav picks its colors from the
 * overlay palette (Paper/Muted), not the theme tokens, so it stays readable.
 */

const ITEMS = KEYFRAMES.map((kf, i) => ({ ...kf, index: i })).filter((kf) => !HIDDEN_IN_MENU.has(kf.id));

/** What the visitor carries after a purchase: takes it out, or puts it away. */
function CarryButton({ label, out, onClick, className = "" }: { label: string; out: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={out}
      data-cursor="hover"
      className={`px-2.5 md:px-3 font-mono text-mono-sm uppercase tracking-wide ${className}`}
      style={{ height: 30, borderRadius: 15, border: "1px solid rgba(247,247,243,.45)", color: "#f7f7f3" }}
    >
      {label}
    </button>
  );
}

/** The cart, from anywhere in the shop, with a count of what is in it. */
function CartButton({ onClick }: { onClick: () => void }) {
  const items = useCheckout((s) => s.cart.reduce((n, c) => n + c.qty, 0));
  return (
    <button
      type="button"
      onClick={onClick}
      data-cursor="hover"
      aria-label={items === 0 ? "Cart, empty" : `Cart, ${items} ${items === 1 ? "item" : "items"}`}
      className="relative flex shrink-0 items-center justify-center -my-1.5"
      style={{ width: 40, height: 44, color: "#f7f7f3" }}
    >
      <CartIcon items={items} />
    </button>
  );
}

export function SiteNav() {
  const stopNow = useScroll((s) => Math.round(s.stop));
  const travel = useTravel();
  // While flying straight to a stop, highlight the destination.
  const section = travel.active ? travel.to : stopNow;
  const [open, setOpen] = useState(false);
  const hasOrder = useCheckout((s) => s.order !== null);
  const toggleReceipt = useCheckout((s) => s.toggleReceipt);
  const receiptOut = useCheckout((s) => s.receiptOpen);
  const bagInHand = useCheckout((s) => s.pickedUp);
  const bagAway = useCheckout((s) => s.bagAway);
  const toggleBag = useCheckout((s) => s.toggleBag);
  const handle = useProfile((s) => s.profile?.handle ?? null);
  const signedIn = useProfile((s) => s.profile !== null);
  const openProfile = useProfile((s) => s.openPanel);

  const go = (i: number) => {
    setOpen(false);
    scrollToSection(i);
  };

  // Close the sheet with Esc.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <nav aria-label="Primary" className="fixed top-0 left-0 right-0 z-40 pointer-events-none">
      <div
        // Phones: a fading overlay. Desktop: the same background as the site footer.
        className="relative z-10 flex items-center justify-between px-4 min-[390px]:px-6 md:px-10 lg:px-5 xl:px-10 py-4 bg-linear-to-b from-[rgba(10,11,13,0.72)] to-[rgba(10,11,13,0)] md:to-[rgba(10,11,13,0.72)] backdrop-blur-sm md:backdrop-blur-[4px]"
      >
        {/* Logo */}
        <a
          href="#section-facade"
          onClick={(e) => {
            e.preventDefault();
            go(0);
          }}
          aria-label="Rectangle's — back to the facade"
          className="pointer-events-auto block relative z-10 shrink-0"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/horizontal-white.svg" alt="Rectangle's" style={{ height: 22, width: "auto", display: "block" }} />
        </a>

        {/* Desktop: section jumps */}
        <ol className="hidden lg:flex items-center gap-1 pointer-events-auto font-mono text-mono-sm uppercase">
          {ITEMS.map((kf, n) => {
            const active = kf.index === section;
            return (
              <li key={kf.id}>
                <button
                  type="button"
                  onClick={() => go(kf.index)}
                  aria-current={active ? "step" : undefined}
                  className="px-1 xl:px-2.5 py-1.5 tracking-wide transition-opacity"
                  style={{ color: active ? "#f7f7f3" : "#c8cacf" }}
                >
                  {/* No room for the numbers on the narrowest of these. */}
                  <span className="hidden xl:inline mr-1.5" style={{ color: active ? overlay.text.cobalt : overlay.text.muted }}>{String(n + 1).padStart(2, "0")}</span>
                  <span>{kf.id}</span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* Right cluster */}
        <div className="flex items-center gap-1.5 min-[390px]:gap-2 md:gap-4 lg:gap-2 xl:gap-4 pointer-events-auto relative z-10">
          {/* After a demo purchase: the receipt, from anywhere in the shop */}
          {/* On a phone, with the bag in hand too, it moves to the menu: there is no room for both. */}
          {hasOrder && <CarryButton label="Receipt" out={receiptOut} onClick={toggleReceipt} className={bagInHand ? "hidden sm:block" : ""} />}
          {bagInHand && <CarryButton label="Bag" out={!bagAway} onClick={toggleBag} />}
          <CartButton
            onClick={() => {
              setOpen(false);
              viewCartOnImac();
            }}
          />
          <SoundButton size={30} className="hidden lg:flex" />
          {/* Always there: a visitor with a profile signs in from here on any device. */}
                      <button
              type="button"
              onClick={openProfile}
              data-cursor="hover"
              className="hidden lg:block font-mono text-mono-sm uppercase tracking-wide"
              style={{
                height: 30,
                padding: "0 12px",
                borderRadius: 15,
                border: `1px solid ${signedIn ? "#165dfa" : "rgba(247,247,243,.45)"}`,
                background: signedIn ? "rgba(22,93,250,.22)" : "transparent",
                color: "#f7f7f3",
                maxWidth: 150,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {handle ?? (hasOrder || signedIn ? "Profile" : "Sign in")}
            </button>
          <span className="font-mono text-mono-sm uppercase hidden sm:inline lg:hidden xl:inline" style={{ color: "#8e9196" }}>
            {SITE_VERSION}
          </span>
          {/* Mobile: hamburger */}
          <button
            type="button"
            className="lg:hidden -mr-2.5 flex flex-col justify-center items-center gap-[6px]"
            style={{ width: 44, height: 44 }}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{
                  display: "block",
                  width: 24,
                  height: 2,
                  background: "#f7f7f3",
                  transition: "transform 220ms ease, opacity 160ms ease",
                  transform: open ? (i === 0 ? "translateY(8px) rotate(45deg)" : i === 2 ? "translateY(-8px) rotate(-45deg)" : "none") : "none",
                  opacity: open && i === 1 ? 0 : 1,
                }}
              />
            ))}
          </button>
        </div>
      </div>

      {/* Mobile: menu sheet */}
      <div
        id="mobile-menu"
        className="lg:hidden fixed inset-0 flex flex-col justify-center px-8"
        aria-hidden={!open}
        style={{
          background: "rgba(10,11,13,0.96)",
          backdropFilter: "blur(6px)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 260ms ease",
        }}
      >
        <ol className="flex flex-col gap-2">
          {ITEMS.map((kf, n) => {
            const active = kf.index === section;
            return (
              <li key={kf.id}>
                <button
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={() => go(kf.index)}
                  aria-current={active ? "step" : undefined}
                  className="flex items-baseline gap-4 w-full text-left py-1"
                >
                  <span className="font-mono text-mono-sm" style={{ color: active ? overlay.text.cobalt : overlay.text.muted }}>
                    {String(n + 1).padStart(2, "0")}
                  </span>
                  <span
                    className="font-display uppercase leading-[0.95]"
                    style={{ fontSize: 44, color: active ? "#f7f7f3" : "#8e9196" }}
                  >
                    {kf.title}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {/* Phones: the profile and the sound live here, the strip above has no room for them */}
        <div className="flex items-center gap-3 mt-8">
                  <button
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpen(false);
              openProfile();
            }}
            className="font-mono text-mono-sm uppercase tracking-wide"
            style={{
              height: 40,
              padding: "0 16px",
              borderRadius: 20,
              border: `1px solid ${signedIn ? "#165dfa" : "rgba(247,247,243,.45)"}`,
              background: signedIn ? "rgba(22,93,250,.22)" : "transparent",
              color: "#f7f7f3",
            }}
          >
            {handle ? `Profile · ${handle}` : hasOrder || signedIn ? "Profile" : "Sign in"}
          </button>
          <SoundButton size={44} tabIndex={open ? 0 : -1} />
          {hasOrder && bagInHand && (
            <button
              type="button"
              tabIndex={open ? 0 : -1}
              onClick={() => {
                setOpen(false);
                toggleReceipt();
              }}
              aria-pressed={receiptOut}
              className="sm:hidden font-mono text-mono-sm uppercase tracking-wide"
              style={{ height: 40, padding: "0 16px", borderRadius: 20, border: "1px solid rgba(247,247,243,.45)", color: "#f7f7f3" }}
            >
              Receipt
            </button>
          )}
        </div>
        <p className="font-mono text-mono-sm uppercase mt-10" style={{ color: overlay.text.muted }}>
          Rectangle&apos;s · {SITE_VERSION}
        </p>
      </div>
    </nav>
  );
}
