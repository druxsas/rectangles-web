"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { COLLECTION_LABEL, useCheckout, type Order } from "@/stores/checkout";
import { useScroll } from "@/stores/scroll";

/**
 * The receipt of a demo purchase, as the paper slip that comes in the bag:
 * order number, date, every line with its variant, quantity and price, and
 * the total. A visitor who buys more than once keeps every receipt: a pager
 * above the slip steps through them, the latest one first.
 *
 * Opened from the caption of the last two stops and from the "Receipt"
 * button in the nav; it also comes up by itself, once per order, when the
 * visitor steps out of the store. Desktop: a slip in the middle of the view,
 * just right of the caption and its buttons, the scene stays visible.
 * Phones: centred over a dimmed scene.
 */

const EXIT = KEYFRAMES.findIndex((k) => k.id === "exit");

const INK = "#101113";
const PAPER = "#f7f7f3";
const MUTED = "#6b7076";

/** Bar widths drawn from the order number, so each receipt carries its own code. */
function barcode(number: string) {
  const bars: number[] = [];
  for (const ch of `${number}${number}`) bars.push((ch.charCodeAt(0) % 3) + 1, (ch.charCodeAt(0) % 2) + 1);
  return bars;
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return {
    day: d.toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
  };
}

function Slip({ order }: { order: Order }) {
  const { day, time } = useMemo(() => formatDate(order.placedAt), [order.placedAt]);
  const bars = useMemo(() => barcode(order.number), [order.number]);
  return (
    <div className="receipt-paper">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo/framed-black.svg" alt="Rectangle's" style={{ height: 40, width: "auto", display: "block", margin: "0 auto" }} />
      <p className="receipt-center" style={{ marginTop: 10 }}>
        Skate · Music · Games · Apparel
      </p>

      <hr className="receipt-rule" />
      <dl className="receipt-meta">
        <div>
          <dt>Receipt</dt>
          <dd>{order.number}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>
            {day} · {time}
          </dd>
        </div>
        {order.name && (
          <div>
            <dt>Customer</dt>
            <dd>{order.name}</dd>
          </div>
        )}
        <div>
          <dt>Served by</dt>
          <dd>William</dd>
        </div>
      </dl>

      <hr className="receipt-rule" />
      <ul className="receipt-lines">
        {order.lines.map((l) => (
          <li key={l.key}>
            <div className="receipt-line">
              <span>
                {l.qty} × {l.title}
              </span>
              <span>${l.price * l.qty}</span>
            </div>
            <p className="receipt-note">
              {COLLECTION_LABEL[l.collection]}
              {l.variant ? ` · ${l.variant}` : ""}
              {l.qty > 1 ? ` · $${l.price} each` : ""}
            </p>
          </li>
        ))}
      </ul>

      <hr className="receipt-rule" />
      <div className="receipt-line">
        <span>
          {order.items} {order.items === 1 ? "item" : "items"}
        </span>
        <span>${order.total}</span>
      </div>
      <div className="receipt-line">
        <span>Delivery</span>
        <span>Picked up in store</span>
      </div>
      <div className="receipt-total">
        <span>Total</span>
        <span>${order.total}</span>
      </div>
      <div className="receipt-line">
        <span>Paid</span>
        <span>Demo — $0 charged</span>
      </div>

      <hr className="receipt-rule" />
      <div className="receipt-bars" aria-hidden>
        {bars.map((w, i) => (
          <span key={i} style={{ width: w * 1.5, background: i % 2 ? "transparent" : INK }} />
        ))}
      </div>
      <p className="receipt-center" style={{ marginTop: 8 }}>
        {order.number}
      </p>
      <p className="receipt-center" style={{ marginTop: 12, color: MUTED }}>
        Concept store. Nothing was charged and nothing ships.
        <br />
        Thanks for stopping by.
      </p>
    </div>
  );
}

export function ReceiptPanel() {
  const orders = useCheckout((s) => s.orders);
  const open = useCheckout((s) => s.receiptOpen && s.orders.length > 0);
  const close = useCheckout((s) => s.closeReceipt);
  // Which receipt is on top. Every opening, and every new purchase, starts on the latest.
  const [index, setIndex] = useState(0);
  const turn = `${open}:${orders.length}`;
  const [seenTurn, setSeenTurn] = useState(turn);
  if (seenTurn !== turn) {
    setSeenTurn(turn);
    setIndex(orders.length - 1);
  }
  const shown = Math.min(Math.max(index, 0), orders.length - 1);
  const order = orders[shown] ?? null;
  const many = orders.length > 1;
  const closeButton = useRef<HTMLButtonElement>(null);

  // Bring back the purchases this browser remembers (see stores/checkout.ts).
  useEffect(() => {
    void useCheckout.persist.rehydrate();
  }, []);

  // Stepping out of the store brings the receipt up, once per order.
  useEffect(
    () =>
      useScroll.subscribe((s) => {
        const { order: o, pickedUp, receiptShownFor, markReceiptShown, openReceipt } = useCheckout.getState();
        if (!o || !pickedUp || receiptShownFor === o.number || s.stop < EXIT - 0.2) return;
        markReceiptShown(o.number);
        openReceipt();
      }),
    [],
  );

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        // The same keys turn the view in the scene: here they turn the page.
        e.preventDefault();
        e.stopPropagation();
        const last = useCheckout.getState().orders.length - 1;
        setIndex((i) => Math.min(Math.max(i + (e.key === "ArrowLeft" ? -1 : 1), 0), last));
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, close]);

  return (
    <div
      role="dialog"
      aria-label={order ? `Receipt ${order.number}` : "Receipt"}
      aria-hidden={!open}
      className="receipt"
      data-open={open || undefined}
    >
      <div className="receipt-scrim" onClick={close} aria-hidden />
      <div className="receipt-slip" data-many={many || undefined} data-lenis-prevent>
        {many && (
          <div className="receipt-pager">
            <button type="button" onClick={() => setIndex(shown - 1)} disabled={shown === 0} tabIndex={open ? 0 : -1} aria-label="Previous receipt" data-cursor="hover">
              <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden>
                <path d="M6.5 1L1.5 6l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <span aria-live="polite">
              Receipt {shown + 1} of {orders.length}
            </span>
            <button type="button" onClick={() => setIndex(shown + 1)} disabled={shown === orders.length - 1} tabIndex={open ? 0 : -1} aria-label="Next receipt" data-cursor="hover">
              <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden>
                <path d="M1.5 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        )}
        <button ref={closeButton} type="button" onClick={close} tabIndex={open ? 0 : -1} aria-label="Close the receipt" className="receipt-close" data-cursor="hover">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        {order && <Slip key={order.number} order={order} />}
      </div>

      <style>{`
.receipt{position:fixed;inset:0;z-index:45;display:flex;align-items:center;padding-top:44px;pointer-events:none;visibility:hidden;transition:visibility 0s 320ms}
.receipt[data-open]{visibility:visible;transition:visibility 0s}
.receipt-scrim{position:absolute;inset:0;background:rgba(6,7,8,.6);opacity:0;transition:opacity 280ms ease;display:none}
.receipt-slip{position:relative;flex-shrink:0;width:340px;max-height:calc(100vh - 124px);
  margin-left:min(max(calc(50% - 170px),640px),calc(100% - 364px));overflow-y:auto;overscroll-behavior:contain;
  scrollbar-width:none;pointer-events:none;opacity:0;transform:translateY(-28px) rotate(0deg);transform-origin:50% 0;
  transition:opacity 240ms ease,transform 320ms cubic-bezier(.2,.7,.2,1);filter:drop-shadow(0 18px 34px rgba(0,0,0,.55))}
.receipt-slip::-webkit-scrollbar{display:none}
.receipt[data-open] .receipt-slip{opacity:1;transform:translateY(0) rotate(1.2deg);pointer-events:auto}
.receipt-paper{background:${PAPER};color:${INK};padding:26px 24px 34px;
  font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;line-height:1.5;letter-spacing:.02em;
  --tooth:9px;
  -webkit-mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) bottom/var(--tooth) 51% repeat-x,
    linear-gradient(#000 0 0) top/100% calc(100% - var(--tooth) / 2 + .5px) no-repeat;
  mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) bottom/var(--tooth) 51% repeat-x,
    linear-gradient(#000 0 0) top/100% calc(100% - var(--tooth) / 2 + .5px) no-repeat}
.receipt-center{text-align:center;text-transform:uppercase;letter-spacing:.08em;font-size:11px;margin:0}
.receipt-rule{border:0;border-top:1.5px dashed ${INK};opacity:.55;margin:14px 0}
.receipt-meta{margin:0}
.receipt-meta div,.receipt-line{display:flex;justify-content:space-between;gap:16px}
.receipt-meta dt{text-transform:uppercase;color:${MUTED}}
.receipt-meta dd{margin:0;text-align:right}
.receipt-lines{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.receipt-line span:first-child{min-width:0}
.receipt-line span:last-child{flex-shrink:0;text-align:right}
.receipt-lines .receipt-line{font-weight:700;font-size:13px}
.receipt-note{margin:1px 0 0;color:${MUTED};font-size:11px}
.receipt-total{display:flex;justify-content:space-between;align-items:baseline;margin:10px 0 6px;padding-top:10px;border-top:1.5px solid ${INK};
  font-family:var(--font-display),Anton,Impact,sans-serif;font-size:38px;line-height:1;text-transform:uppercase;letter-spacing:0}
.receipt-bars{display:flex;justify-content:center;height:44px}
.receipt-bars span{display:block;height:100%}
.receipt-close{position:absolute;top:10px;right:10px;z-index:1;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:16px;
  color:${INK};background:rgba(16,17,19,.08);transition:background 160ms ease}
.receipt-slip[data-many] .receipt-close{top:54px}
.receipt-pager{display:flex;align-items:center;justify-content:space-between;height:36px;margin-bottom:8px;padding:0 4px;border-radius:18px;
  background:rgba(16,17,19,.92);color:${PAPER};font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.receipt-pager button{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:14px;color:inherit;transition:background 160ms ease,opacity 160ms ease}
.receipt-pager button:hover:not(:disabled),.receipt-pager button:focus-visible{background:rgba(247,247,243,.18)}
.receipt-pager button:disabled{opacity:.3}
.receipt-close:hover,.receipt-close:focus-visible{background:rgba(16,17,19,.18)}
@media (max-width: 767px){
  .receipt-scrim{display:block}
  .receipt[data-open] .receipt-scrim{opacity:1;pointer-events:auto}
  .receipt{justify-content:center;padding-top:48px}
  .receipt-slip{width:min(340px,calc(100vw - 32px));max-height:calc(100dvh - 96px);margin-left:0}
  .receipt[data-open] .receipt-slip{transform:translateY(0) rotate(0deg)}
}
@media (prefers-reduced-motion: reduce){.receipt-slip,.receipt-scrim{transition:none}}
`}</style>
    </div>
  );
}
