/** The cart with a count of what is in it, for a `relative` box of 40 × 44 px (components/site-nav.tsx). */
export function CartIcon({ items }: { items: number }) {
  return (
    <>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M2 3.5h3l2.4 11.2a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.5-1.2L21 7.5H6" />
        <circle cx="9.5" cy="20" r="1.3" />
        <circle cx="17" cy="20" r="1.3" />
      </svg>
      {items > 0 && (
        <span
          // Remounted on every change, so each item added plays it again.
          key={items}
          aria-hidden
          className="cart-count absolute font-mono"
          style={{ top: 3, left: 21, minWidth: 18, height: 18, padding: "0 4px", borderRadius: 9, background: "#165dfa", color: "#fff", fontSize: 11, lineHeight: "18px", textAlign: "center" }}
        >
          {items > 99 ? "99+" : items}
        </span>
      )}
      <style>{`.cart-count{animation:cart-count 320ms cubic-bezier(.2,.8,.2,1)}
@keyframes cart-count{0%{transform:scale(.4)}60%{transform:scale(1.2)}100%{transform:none}}
@media (prefers-reduced-motion: reduce){.cart-count{animation:none}}`}</style>
    </>
  );
}
