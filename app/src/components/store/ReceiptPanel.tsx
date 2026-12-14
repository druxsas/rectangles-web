"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { bagAnchor, type Point } from "@/scenes/store/bagAnchor";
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
 *
 * The slip lives in the bag. Opening, it slides up out of the bag's mouth,
 * small, then unfolds to its place; closing, it folds back and drops into
 * the bag. Where the bag is not in view (a close-up, or an order not yet
 * collected seen from across the shop) it simply fades in place.
 */

const EXIT = KEYFRAMES.findIndex((k) => k.id === "exit");

/** Out of the bag and into place, in ms; the first share of it is the slide out of the mouth. */
const TRAVEL_MS = 760;
const OUT_OF_BAG = 0.4;
/** The folded slip's width, as a share of the bag's opening. */
const FOLDED = 0.5;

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
  const clip = useRef<HTMLDivElement>(null);
  const handleClip = useRef<HTMLDivElement>(null);
  const slip = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  // Out of the bag, and back into it. Without a bag in view the CSS fade below does the work.
  useLayoutEffect(() => {
    const paper = slip.current;
    const frame = clip.current;
    const behindHandle = handleClip.current;
    if (!paper || !frame || !behindHandle || wasOpen.current === open) return;
    wasOpen.current = open;
    for (const a of [paper, frame, behindHandle].flatMap((el) => el.getAnimations())) if (!(a instanceof CSSTransition)) a.cancel();
    const bagNow = bagAnchor.measure?.() ?? null;
    if (!bagNow || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // The slip's own box, before any transform; its transforms pivot on the middle of its top edge.
    const w = paper.offsetWidth;
    const h = paper.offsetHeight;
    const topX = paper.offsetLeft + w / 2;
    const topY = paper.offsetTop;
    // The opening of the bag: a slanted line. The folded slip lies along it and travels up the bag's own axis.
    const [[ax, ay], [bx, by]] = bagNow.rim;
    const turn = Math.atan2(by - ay, bx - ax);
    const up = { x: Math.sin(turn), y: -Math.cos(turn) };
    const mid = { x: (ax + bx) / 2, y: (ay + by) / 2 };
    const folded = Math.min((Math.hypot(bx - ax, by - ay) * FOLDED) / w, 0.6);
    const rest = getComputedStyle(paper).getPropertyValue("--rest-turn") || "0deg";
    /** The folded slip with its top edge `lift` px up the bag's axis from the opening. */
    const along = (lift: number) =>
      `translate(${mid.x + up.x * lift - topX}px, ${mid.y + up.y * lift - topY}px) scale(${folded}) rotate(${turn}rad)`;
    const inBag = along(-16);
    const out = along(h * folded + 12);

    // What the bag covers: its front, and the handle on this side. The slip is cut to the rest of the view.
    const vw = frame.offsetWidth;
    const vh = frame.offsetHeight;
    const view = `0px 0px, ${vw}px 0px, ${vw}px ${vh}px, 0px ${vh}px, 0px 0px`;
    const except = (shape: Point[]) => `polygon(evenodd, ${view}, ${[...shape, shape[0]].map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ")}, 0px 0px)`;
    const all = (shape: Point[]) => `polygon(evenodd, ${view}, ${[...shape, shape[0]].map(() => "0px 0px").join(", ")}, 0px 0px)`;
    // Where the slip ends up clear of the bag, the bag keeps covering it all the way; where it
    // comes to rest across the bag (phones, narrow windows), it is let go once it is out of the opening.
    const box = { l: topX - w / 2 - 6, r: topX + w / 2 + 6, t: topY - 6, b: topY + h + 6 };
    const inBox = ([x, y]: Point) => x > box.l && x < box.r && y > box.t && y < box.b;
    const inside = (shape: Point[], [x, y]: Point) => {
      // Even-odd crossing test.
      let hit = false;
      for (let i = 0, k = shape.length - 1; i < shape.length; k = i++) {
        const [xi, yi] = shape[i];
        const [xk, yk] = shape[k];
        if (yi > y !== yk > y && x < ((xk - xi) * (y - yi)) / (yk - yi) + xi) hit = !hit;
      }
      return hit;
    };
    const covers = (shape: Point[]) => {
      // Any point along the shape's edge inside the slip's place, or a corner of that place inside the shape.
      for (let i = 0; i < shape.length; i++) {
        const [x0, y0] = shape[i];
        const [x1, y1] = shape[(i + 1) % shape.length];
        const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6));
        for (let n = 0; n < steps; n++) if (inBox([x0 + ((x1 - x0) * n) / steps, y0 + ((y1 - y0) * n) / steps])) return true;
      }
      return ([[box.l, box.t], [box.r, box.t], [box.r, box.b], [box.l, box.b]] as Point[]).some((corner) => inside(shape, corner));
    };
    const release = covers(bagNow.front) || covers(bagNow.handle) ? OUT_OF_BAG : 1;
    const timing: KeyframeAnimationOptions = { duration: TRAVEL_MS, fill: "both", direction: open ? "normal" : "reverse" };
    const hide = (el: HTMLElement, shape: Point[]) =>
      el.animate(
        [
          { offset: 0, clipPath: except(shape) },
          { offset: release, clipPath: except(shape) },
          { offset: release, clipPath: all(shape) },
          { offset: 1, clipPath: all(shape) },
        ],
        timing,
      );
    // Reversed, each easing runs backwards too: the drop into the bag speeds up, as a slip let go.
    const move = paper.animate(
      [
        { offset: 0, transform: inBag, opacity: 1, easing: "cubic-bezier(.3,.6,.3,1)" },
        { offset: OUT_OF_BAG, transform: out, opacity: 1, easing: "cubic-bezier(.45,0,.2,1)" },
        { offset: 1, transform: `translate(0px, 0px) scale(1) rotate(${rest})`, opacity: 1 },
      ],
      timing,
    );
    hide(frame, bagNow.front);
    hide(behindHandle, bagNow.handle);
    move.finished.then(
      () => {
        for (const a of [paper, frame, behindHandle].flatMap((el) => el.getAnimations())) if (!(a instanceof CSSTransition)) a.cancel();
      },
      () => undefined,
    );
  }, [open]);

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
      {/* Two cut-outs, one inside the other: the bag's front, then its front handle. */}
      <div ref={clip} className="receipt-mask">
      <div ref={handleClip} className="receipt-clip">
      <div ref={slip} className="receipt-slip" data-many={many || undefined} data-lenis-prevent>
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
      </div>
      </div>

      <style>{`
.receipt{position:fixed;inset:0;z-index:45;pointer-events:none;visibility:hidden;transition:visibility 0s ${TRAVEL_MS + 40}ms}
.receipt-mask{position:absolute;inset:0}
.receipt-clip{position:absolute;inset:0;display:flex;align-items:center;padding-top:44px}
.receipt[data-open]{visibility:visible;transition:visibility 0s}
.receipt-scrim{position:absolute;inset:0;background:rgba(6,7,8,.6);opacity:0;transition:opacity 280ms ease;display:none}
.receipt-slip{position:relative;flex-shrink:0;width:340px;max-height:calc(100vh - 124px);
  margin-left:min(max(calc(50% - 170px),640px),calc(100% - 364px));overflow-y:auto;overscroll-behavior:contain;
  scrollbar-width:none;pointer-events:none;opacity:0;transform:translateY(-28px) rotate(0deg);transform-origin:50% 0;--rest-turn:1.2deg;
  transition:opacity 240ms ease,transform 320ms cubic-bezier(.2,.7,.2,1);filter:drop-shadow(0 18px 34px rgba(0,0,0,.55))}
.receipt-slip::-webkit-scrollbar{display:none}
.receipt[data-open] .receipt-slip{opacity:1;transform:translateY(0) rotate(var(--rest-turn));pointer-events:auto}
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
  .receipt-clip{justify-content:center;padding-top:48px}
  .receipt-slip{width:min(340px,calc(100vw - 32px));max-height:calc(100dvh - 96px);margin-left:0;--rest-turn:0deg}
}
@media (prefers-reduced-motion: reduce){.receipt-slip,.receipt-scrim{transition:none}}
`}</style>
    </div>
  );
}
