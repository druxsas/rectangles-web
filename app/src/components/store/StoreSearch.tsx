"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { placeIn, plain, search, type Kind, type Suggestion } from "@/components/store/search";
import { C } from "@/components/store/storeColors";
import { COLLECTION_LABEL, productById } from "@/stores/checkout";

const sans = "var(--font-sans), Inter, system-ui, sans-serif";

export function SearchIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="10.5" cy="10.5" r="7" />
      <path d="m16 16 5 5" />
    </svg>
  );
}

/** What is already typed is in regular weight; what the suggestion would add is bold. */
function Matched({ label, typed }: { label: string; typed: string }) {
  const at = placeIn(label, typed);
  if (at < 0) return <span style={{ fontWeight: 600 }}>{label}</span>;
  const end = at + plain(typed).trim().length;
  return (
    <span style={{ fontWeight: 700 }}>
      {label.slice(0, at)}
      <span style={{ fontWeight: 400 }}>{label.slice(at, end)}</span>
      {label.slice(end)}
    </span>
  );
}

/**
 * The search field and its suggestions (search.ts decides which). It
 * completes what is typed in grey — Tab or → takes it — and Enter always
 * goes to one of the suggestions, never to a page of no results.
 *
 * `compact`: laid out inside the phone's top bar.
 */
export function StoreSearch({ compact, opener, onProduct, onKind, onClose }: { compact: boolean; opener: RefObject<HTMLButtonElement | null>; onProduct: (id: string) => void; onKind: (kind: Kind) => void; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const { found, how, completion } = search(typed);
  const at = Math.min(picked, found.length - 1);
  const asked = typed.trim() !== "";
  // Only the first suggestion is written into the field, and only while it is the chosen one.
  const grey = at === 0 ? completion : "";

  // Not `autoFocus`: that scrolls whatever holds the page, and on the iMac it would push it off the display.
  useEffect(() => field.current?.focus({ preventScroll: true }), []);

  // Keep the chosen one in sight, moving the list and nothing else.
  useEffect(() => {
    const ul = list.current;
    const li = ul?.children[at] as HTMLElement | undefined;
    if (!ul || !li) return;
    if (li.offsetTop < ul.scrollTop) ul.scrollTop = li.offsetTop;
    else if (li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = li.offsetTop + li.offsetHeight - ul.clientHeight;
  }, [at, typed]);

  // A press anywhere else puts it away. (Not losing the focus: a phone does that when its keyboard is hidden.)
  useEffect(() => {
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && onClose();
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [onClose]);

  const close = () => {
    onClose();
    // The button is back once this field is gone.
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  };
  const choose = (s: Suggestion) => {
    if (s.type === "product") onProduct(s.id);
    else onKind(s.kind);
    close();
  };
  const type = (value: string) => {
    setTyped(value);
    setPicked(0);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Keys pressed here are for here: Esc would leave the iMac, and the arrows look round the shop.
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    const end = field.current?.selectionStart === typed.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setPicked((at + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length);
    } else if (grey && end && (e.key === "ArrowRight" || (e.key === "Tab" && !e.shiftKey))) {
      e.preventDefault();
      type(typed + grey);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (found[at]) choose(found[at]);
    } else if (e.key === "Escape") {
      if (typed) type("");
      else close();
    }
  };

  const height = compact ? 48 : 46;
  const type_ = { fontFamily: sans, fontSize: compact ? 16 : 18, fontWeight: 500, letterSpacing: 0 };
  return (
    <div
      ref={box}
      role="search"
      onBlur={(e) => {
        if (e.relatedTarget && !box.current?.contains(e.relatedTarget)) onClose();
      }}
      style={{ position: "relative", width: "100%", color: C.ink, fontFamily: sans }}
    >
      <div className="flex items-center" style={{ height, background: "#fff", border: compact ? undefined : `2px solid ${C.ink}`, borderRadius: compact ? 0 : 2, paddingLeft: compact ? 16 : 14, gap: 10 }}>
        <SearchIcon size={18} />
        <div style={{ position: "relative", flex: 1, minWidth: 0, height: "100%" }}>
          <div aria-hidden style={{ ...type_, position: "absolute", inset: 0, display: "flex", alignItems: "center", whiteSpace: "pre", overflow: "hidden", color: "#6b7177", pointerEvents: "none" }}>
            <span style={{ color: "transparent" }}>{typed}</span>
            {grey}
          </div>
          <input
            ref={field}
            type="text"
            role="combobox"
            aria-label="Search the store"
            aria-expanded
            aria-controls={`${id}-list`}
            aria-activedescendant={`${id}-${at}`}
            aria-autocomplete="both"
            placeholder="What are you looking for?"
            value={typed}
            onChange={(e) => type(e.target.value)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={40}
            className="store-search-field"
            style={{ ...type_, position: "relative", width: "100%", height: "100%", padding: 0, border: 0, background: "transparent", color: C.ink, outline: "none" }}
          />
        </div>
        {grey && !compact && <kbd style={{ fontFamily: sans, fontSize: 12, fontWeight: 600, color: C.muted, border: `1px solid ${C.line}`, borderRadius: 2, padding: "2px 7px" }}>Tab</kbd>}
        <button type="button" onClick={close} aria-label="Close search" data-cursor="hover" className="flex items-center justify-center" style={{ width: 48, height: "100%", flexShrink: 0 }}>
          <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden>
            <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div style={{ position: "absolute", zIndex: 1, left: 0, right: 0, top: height + (compact ? 0 : 4), background: C.card, border: `1px solid ${C.line}`, borderTop: compact ? `2px solid ${C.cobalt}` : undefined, boxShadow: "0 18px 40px rgba(23,25,27,.22)" }}>
        <p role="status" style={{ margin: 0, padding: compact ? "10px 16px 6px" : "10px 14px 6px", fontSize: 13, fontWeight: 400, color: C.muted }}>
          {!asked ? (
            "In the shop"
          ) : how === "exact" ? (
            `${found.length} ${found.length === 1 ? "suggestion" : "suggestions"}`
          ) : (
            <>
              {how === "near" ? "No exact match for" : "We don\u2019t have"} <strong style={{ color: C.ink }}>{typed.trim()}</strong>. {how === "near" ? "The closest there is:" : "This is what there is:"}
            </>
          )}
        </p>
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label="Suggestions"
          style={{ position: "relative", listStyle: "none", margin: 0, padding: "0 0 6px", maxHeight: compact ? "min(calc(100dvh - 96px), 460px)" : 440, overflowY: "auto", overscrollBehavior: "contain" }}
        >
          {found.map((s, i) => (
            <li
              key={`${s.type}-${s.id}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === at}
              data-cursor="hover"
              // Keeps the field focused, so the list is still there to be clicked.
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => i !== at && setPicked(i)}
              onClick={() => choose(s)}
              className="flex items-center"
              style={{ gap: 12, minHeight: compact ? 56 : 52, padding: compact ? "4px 16px" : "4px 14px", cursor: "pointer", background: i === at ? "#e9e8e3" : undefined, boxShadow: i === at ? `inset 3px 0 0 ${C.cobalt}` : undefined }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={(s.type === "product" ? s.product : productById(s.kind.products[0]))?.image} alt="" style={{ width: 64, height: 40, objectFit: "cover", flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0, fontSize: compact ? 16 : 17, lineHeight: 1.2 }}>
                <Matched label={s.label} typed={typed} />
                <span style={{ display: "block", fontSize: 13, fontWeight: 400, color: C.muted, marginTop: 2 }}>{s.type === "product" ? COLLECTION_LABEL[s.product.collection] : `${s.kind.collection ? "Collection · " : ""}${s.kind.products.length} products`}</span>
              </span>
              {s.type === "product" && <span style={{ fontWeight: 700, fontSize: 17 }}>${s.product.price}</span>}
            </li>
          ))}
        </ul>
      </div>
      <style>{`.store-search-field::placeholder{color:#6b7177;opacity:1}`}</style>
    </div>
  );
}
