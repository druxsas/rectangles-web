import { CartIcon } from "@/components/cart-icon";
import type { CSSProperties, ReactNode } from "react";
import { SiteCredit } from "@/components/site-credit";
import { Label, Section, Specimen } from "./parts";

/**
 * The interface components, shown on the surface each one lives on. They
 * are specimens: static copies with the values of the real components
 * (named under each one), which need the walkthrough's state to run.
 */

const PAPER = "#f7f7f3";
const INK = "#17191b";
const COBALT = "#165dfa";
const MUTED = "#8e9196";
const mono: CSSProperties = { fontFamily: "var(--font-mono), ui-monospace, monospace", textTransform: "uppercase", letterSpacing: "0.08em" };
const display: CSSProperties = { fontFamily: "var(--font-display), Anton, Impact, sans-serif", textTransform: "uppercase", lineHeight: 0.95 };

function CaptionButton({ primary, children }: { primary?: boolean; children: ReactNode }) {
  return (
    <span style={{ ...mono, fontSize: 12, padding: "10px 16px", borderRadius: 2, border: `1.5px solid ${primary ? COBALT : "rgba(247,247,243,.55)"}`, background: primary ? COBALT : "rgba(12,13,15,.72)", color: PAPER }}>
      {children}
    </span>
  );
}

function Pill({ active, children }: { active?: boolean; children: ReactNode }) {
  return (
    <span style={{ ...mono, fontSize: 12, display: "inline-flex", alignItems: "center", height: 30, padding: "0 12px", borderRadius: 15, border: `1px solid ${active ? COBALT : "rgba(247,247,243,.45)"}`, background: active ? "rgba(22,93,250,.22)" : "transparent", color: PAPER }}>
      {children}
    </span>
  );
}

function Arrow({ flip }: { flip?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 48, height: 48, borderRadius: 24, border: "1px solid rgba(247,247,243,.6)", background: "rgba(10,11,13,.55)", color: PAPER }}>
      <svg width="10" height="14" viewBox="0 0 8 12" aria-hidden style={{ transform: flip ? "scaleX(-1)" : undefined }}>
        <path d="M6.5 1L1.5 6l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function StoreButton({ children, lg }: { children: ReactNode; lg?: boolean }) {
  return (
    <span style={{ display: "inline-block", background: INK, color: "#fff", borderRadius: 2, padding: lg ? "12px 24px" : "10px 22px", ...(lg ? { ...display, fontSize: 24 } : { fontFamily: "var(--font-sans)", fontWeight: 600, fontSize: 15 }) }}>
      {children}
    </span>
  );
}

function Stepper() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "space-between", width: 140, height: 46, padding: "0 14px", border: `1px solid ${INK}`, borderRadius: 2, background: "#fff", fontFamily: "var(--font-sans)", fontWeight: 600, fontSize: 18 }}>
      <span style={{ fontSize: 22 }}>−</span>
      <span>2</span>
      <span style={{ fontSize: 22 }}>+</span>
    </span>
  );
}

function OptionChip({ selected, swatch, children }: { selected?: boolean; swatch: string; children: ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 12, height: 42, padding: "0 14px", border: `${selected ? 2 : 1}px solid ${selected ? COBALT : INK}`, borderRadius: 2, background: "#fff", fontFamily: "var(--font-sans)", fontWeight: 600, fontSize: 16 }}>
      <span style={{ width: 28, height: 20, background: swatch, border: "1px solid #d6d8d5" }} />
      {children}
    </span>
  );
}

function SizeChip({ selected, children }: { selected?: boolean; children: ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 56, height: 42, border: `1px solid ${INK}`, borderRadius: 2, background: selected ? INK : "#fff", color: selected ? "#fff" : INK, fontFamily: "var(--font-sans)", fontWeight: 600, fontSize: 16 }}>
      {children}
    </span>
  );
}

function ReceiptSpecimen() {
  const row: CSSProperties = { display: "flex", justifyContent: "space-between", gap: 16 };
  const rule: CSSProperties = { border: 0, borderTop: "1.5px dashed #101113", opacity: 0.55, margin: "10px 0" };
  return (
    <div style={{ width: 230, background: PAPER, color: "#101113", padding: "18px 16px 20px", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: 10.5, lineHeight: 1.5, transform: "rotate(1.2deg)", boxShadow: "0 14px 28px rgba(0,0,0,.5)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo/framed-black.svg" alt="" style={{ height: 28, display: "block", margin: "0 auto" }} />
      <hr style={rule} />
      <div style={row}>
        <span style={{ color: "#6b7076" }}>RECEIPT</span>
        <span>R-482913</span>
      </div>
      <hr style={rule} />
      <div style={{ ...row, fontWeight: 700 }}>
        <span>1 × Sessions Vol.01</span>
        <span>$25</span>
      </div>
      <div style={{ ...row, ...display, fontSize: 26, borderTop: "1.5px solid #101113", marginTop: 8, paddingTop: 8 }}>
        <span>Total</span>
        <span>$25</span>
      </div>
    </div>
  );
}

function MemberSpecimen() {
  return (
    <div style={{ width: 250, background: "#0d0e10", color: PAPER, border: "1px solid rgba(247,247,243,.16)", borderTop: `3px solid ${COBALT}`, borderRadius: 4, padding: "16px 18px" }}>
      <p style={{ ...mono, fontSize: 9.5, color: MUTED, margin: 0 }}>Member card · since Dec 14, 2026</p>
      <p style={{ ...display, fontSize: 34, margin: "6px 0 10px" }}>nightshift_01</p>
      <div style={{ display: "flex", gap: 16, borderBottom: "1px solid rgba(247,247,243,.14)" }}>
        {["Records", "Purchases", "Ranking"].map((t, i) => (
          <span key={t} style={{ ...mono, fontSize: 10, padding: "6px 0 7px", marginBottom: -1, color: i ? MUTED : PAPER, borderBottom: `2px solid ${i ? "transparent" : COBALT}` }}>
            {t}
          </span>
        ))}
      </div>
      <p style={{ ...display, fontSize: 30, margin: "12px 0 0" }}>
        2<span style={{ fontSize: 15, color: COBALT, margin: "0 8px 0 3px" }}>W</span>0<span style={{ fontSize: 15, color: COBALT, marginLeft: 3 }}>L</span>
      </p>
    </div>
  );
}

export function InterfaceSections() {
  return (
    <>
      <Section
        id="scene-chrome"
        title="Scene chrome"
        subtitle="What is laid over the 3D walkthrough. The scene underneath is always dark, so these take their colours from the overlay palette (Paper, Muted, Cobalt) and not from the theme."
      >
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
          <Specimen name="Caption actions" source="components/editorial-sections.tsx" surface="scene">
            <CaptionButton primary>Take your bag</CaptionButton>
            <CaptionButton>View receipt</CaptionButton>
          </Specimen>
          <Specimen name="Nav pills" source="components/site-nav.tsx" surface="scene">
            <Pill>Receipt</Pill>
            <Pill>Bag</Pill>
            <Pill>Profile</Pill>
            <Pill active>nightshift_01</Pill>
          </Specimen>
          <Specimen name="Cart" source="components/cart-icon.tsx" surface="scene">
            {[0, 3].map((items) => (
              <span key={items} className="relative flex items-center justify-center" style={{ width: 40, height: 44, color: PAPER }}>
                <CartIcon items={items} />
              </span>
            ))}
          </Specimen>
          <Specimen name="Section jumps" source="components/site-nav.tsx" surface="scene">
            {["facade", "games", "skate"].map((id, i) => (
              <span key={id} style={{ ...mono, fontSize: 12, letterSpacing: "0.04em", color: i === 1 ? PAPER : MUTED }}>
                <span style={{ color: i === 1 ? COBALT : "#565c62", marginRight: 6 }}>0{i + 1}</span>
                {id}
              </span>
            ))}
          </Specimen>
          <Specimen name="Hotspot ring" source="scenes/store/Hotspots.tsx" surface="scene">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/ui/hotspot.webp" alt="Pulsing ring that marks something to click" width={72} height={72} />
            <span style={{ ...mono, fontSize: 12 }}>Play</span>
          </Specimen>
          <Specimen name="Look-around arrows" source="components/look-arrows.tsx" surface="scene">
            <Arrow />
            <Arrow flip />
          </Specimen>
          <Specimen name="Footer credit" source="components/site-credit.tsx" surface="scene">
            <span className="font-mono text-mono-sm uppercase tracking-wide" style={{ color: "#b9bcc0" }}>
              <SiteCredit />
            </span>
          </Specimen>
          <Specimen name="Pager" source="components/store/ReceiptPanel.tsx" surface="scene">
            <span style={{ ...mono, fontSize: 11, display: "inline-flex", alignItems: "center", gap: 24, height: 36, padding: "0 14px", borderRadius: 18, background: "rgba(247,247,243,.1)" }}>
              <span style={{ opacity: 0.3 }}>‹</span>Receipt 2 of 2<span>›</span>
            </span>
          </Specimen>
          <Specimen name="Loading line" source="components/scene-skeleton.tsx" surface="scene">
            <span style={{ ...mono, fontSize: 12, color: MUTED, display: "inline-flex", alignItems: "center", gap: 12 }}>
              Building the store
              <span style={{ display: "inline-block", width: 120, height: 2, background: "rgba(247,247,243,.15)", position: "relative" }}>
                <span style={{ position: "absolute", inset: 0, width: "62%", background: COBALT }} />
              </span>
              62%
            </span>
          </Specimen>
          <Specimen name="Receipt" source="components/store/ReceiptPanel.tsx" surface="scene">
            <ReceiptSpecimen />
          </Specimen>
          <Specimen name="Member card" source="components/profile/ProfilePanel.tsx" surface="scene">
            <MemberSpecimen />
          </Specimen>
        </div>
      </Section>

      <Section
        id="store-ui"
        title="Store UI"
        subtitle="The online store that runs on the iMac (1280 × 720 on its display, one column full screen on phones). Paper surface, ink type, cobalt only for what is selected."
      >
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
          <Specimen name="Buttons" source="components/store/StorePage.tsx" surface="store">
            <StoreButton>View product</StoreButton>
            <StoreButton lg>Checkout</StoreButton>
          </Specimen>
          <Specimen name="Colour option" source="components/store/StorePage.tsx" surface="store">
            <OptionChip selected swatch="#ece8df">
              Off-white
            </OptionChip>
            <OptionChip swatch="#17191b">Black</OptionChip>
          </Specimen>
          <Specimen name="Size option" source="components/store/StorePage.tsx" surface="store">
            {["S", "M", "L", "XL"].map((s) => (
              <SizeChip key={s} selected={s === "M"}>
                {s}
              </SizeChip>
            ))}
          </Specimen>
          <Specimen name="Quantity" source="components/store/StorePage.tsx" surface="store">
            <Stepper />
          </Specimen>
          <Specimen name="Collection menu" source="components/store/StorePage.tsx" surface="store">
            {["Shop", "Games", "Skate", "Music", "Apparel", "Computing"].map((t, i) => (
              <span key={t} style={{ fontFamily: "var(--font-sans)", fontSize: 17, fontWeight: 600, paddingBottom: 6, margin: "0 8px", borderBottom: `4px solid ${i ? "transparent" : COBALT}` }}>
                {t}
              </span>
            ))}
          </Specimen>
          <Specimen name="Search" source="components/store/StoreSearch.tsx" surface="store">
            <div style={{ width: "100%", maxWidth: 300, textAlign: "left", fontFamily: "var(--font-sans)", fontSize: 16, color: INK }}>
              <div style={{ display: "flex", alignItems: "center", height: 46, padding: "0 14px", background: "#fff", border: `2px solid ${INK}`, borderRadius: 2, fontWeight: 500 }}>
                ses<span style={{ color: "#6b7177" }}>sions — Vol. 01</span>
              </div>
              <div style={{ marginTop: 4, background: "#fbfbf9", border: "1px solid #d6d8d5" }}>
                {["01", "02"].map((n, i) => (
                  <div key={n} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 12px", background: i ? undefined : "#e9e8e3", boxShadow: i ? undefined : `inset 3px 0 0 ${COBALT}` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={i ? "/shop/p/sessions-02-card.webp" : "/shop/p/sessions-01-card.webp"} alt="" loading="lazy" style={{ width: 54, height: 34, objectFit: "cover" }} />
                    <span style={{ flex: 1, fontSize: 15 }}>
                      Ses<strong>sions — Vol. {n}</strong>
                    </span>
                    <strong style={{ fontSize: 15 }}>$25</strong>
                  </div>
                ))}
              </div>
            </div>
          </Specimen>
          <Specimen name="Store bar" source="components/store/StorePage.tsx" surface="store">
            <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", maxWidth: 300, height: 48, padding: "0 16px", background: INK, color: "#fff", fontFamily: "var(--font-sans)", fontWeight: 600, fontSize: 15 }}>
              <span>← Back to the space</span>
              <span>Cart (2)</span>
            </span>
          </Specimen>
          <Specimen name="Product card" source="components/store/StorePage.tsx" surface="store">
            <div style={{ width: 220, background: "#fbfbf9", border: "1px solid #d6d8d5", textAlign: "left" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/shop/p/sessions-01-card.webp" alt="" loading="lazy" style={{ width: "100%", aspectRatio: "356 / 223", objectFit: "cover", display: "block" }} />
              <div style={{ padding: "10px 12px 12px", fontFamily: "var(--font-sans)" }}>
                <p style={{ fontWeight: 600, fontSize: 15, margin: 0 }}>Sessions — Vol. 01</p>
                <p style={{ fontWeight: 700, fontSize: 20, margin: "2px 0 8px" }}>$25</p>
                <span style={{ display: "block", textAlign: "center", background: INK, color: "#fff", borderRadius: 2, padding: "9px 0", fontWeight: 600, fontSize: 14 }}>View product</span>
              </div>
            </div>
          </Specimen>
          <Specimen name="Mantra rule" source="components/store/StorePage.tsx" surface="store">
            <span style={{ display: "flex", alignItems: "center", gap: 14, width: "100%" }}>
              <span style={{ ...display, fontSize: 24 }}>Play. Listen. Ride.</span>
              <span style={{ flex: 1, height: 2, background: INK }} />
              <span style={{ width: 30, height: 12, background: COBALT }} />
            </span>
          </Specimen>
        </div>
        <div className="mt-8">
          <Label>Rules</Label>
          <ul className="mt-3 space-y-1.5 text-body-sm text-fg-secondary list-disc pl-5 max-w-2xl">
            <li>Corners stay at 2 px in the store and the caption actions; only pills and round controls are fully rounded.</li>
            <li>Cobalt marks one thing per view: the primary action over the scene, or the selected option in the store.</li>
            <li>Search only suggests what the shop has. A typo gets the closest match; an unknown word gets the list of what there is, never an empty page.</li>
            <li>The author&apos;s name in the footer leads to their own site, underlined, in a new tab: a visit to the store is never lost to a link.</li>
            <li>Touch targets are at least 44 px on phones; form fields use 16 px type so the page never zooms on focus.</li>
          </ul>
        </div>
      </Section>
    </>
  );
}
