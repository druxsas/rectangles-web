import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { photoSet, thumb } from "@/lib/photo";
import { C } from "@/components/store/storeColors";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Photos further apart than this are not slid through: one dissolves into the other. */
const FAR = 2;
const DISSOLVE_MS = 200;
const SLIDE_MS = 600;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/**
 * A product's photos, side by side: swiped with a finger or a trackpad, or
 * moved with the arrows, the pictures below or a choice of colour (`shot`).
 * Only the photos seen and the ones next to them are downloaded.
 */
export function ProductGallery({ photos, shot, onShot, title, compact, thumbs }: { photos: string[]; shot: number; onShot: (i: number) => void; title: string; compact: boolean; thumbs: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  /** Where the track is being taken; null when it is in the visitor's hands. */
  const heading = useRef<number | null>(null);
  const [wanted, setWanted] = useState(() => new Set([shot - 1, shot, shot + 1]));
  const [away, setAway] = useState(false);
  if (![shot - 1, shot, shot + 1].every((i) => i < 0 || i >= photos.length || wanted.has(i))) setWanted(new Set([...wanted, shot - 1, shot, shot + 1]));

  const at = useCallback(() => (track.current ? Math.round(track.current.scrollLeft / track.current.clientWidth) : 0), []);
  const put = useCallback((i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "instant" }), []);

  /** Opens on the photo of what was chosen. */
  const first = useRef(shot);
  useLayoutEffect(() => put(first.current), [put]);

  /** Our own slide: a browser's is over too soon in some, and each has its own. The snapping would fight it, so it waits. */
  const moving = useRef(0);
  const halt = useCallback(() => {
    cancelAnimationFrame(moving.current);
    if (track.current) track.current.style.scrollSnapType = "";
  }, []);
  const slide = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el) return;
      halt();
      el.style.scrollSnapType = "none";
      const from = el.scrollLeft;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, now - start) / SLIDE_MS);
        el.scrollLeft = from + (i * el.clientWidth - from) * ease(t);
        if (t < 1) moving.current = requestAnimationFrame(step);
        else halt();
      };
      moving.current = requestAnimationFrame(step);
    },
    [halt],
  );
  useEffect(() => halt, [halt]);

  useEffect(() => {
    const from = heading.current ?? at();
    if (from === shot) return;
    heading.current = shot;
    if (Math.abs(from - shot) <= FAR) return reduced() ? put(shot) : slide(shot);
    halt();
    let over = false;
    setAway(true);
    const gone = new Promise((done) => window.setTimeout(done, reduced() ? 0 : DISSOLVE_MS));
    const ready = track.current?.children[shot]?.querySelector("img")?.decode().catch(() => {});
    void Promise.all([gone, Promise.race([ready, new Promise((done) => window.setTimeout(done, 1500))])]).then(() => {
      if (over) return;
      put(shot);
      setAway(false);
    });
    return () => {
      over = true;
    };
  }, [shot, at, put, slide, halt]);

  // Turned on its side, the phone keeps the same photo.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      put(shot);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [shot, put]);

  const onScroll = () => {
    const i = at();
    if (heading.current !== null) {
      if (Math.abs((track.current?.scrollLeft ?? 0) - heading.current * (track.current?.clientWidth ?? 0)) < 2) heading.current = null;
      return;
    }
    if (i !== shot) onShot(i);
  };
  const mine = () => {
    if (away) return;
    heading.current = null;
    halt();
  };

  const arrow = (to: number, label: string, side: CSSProperties, d: string) => (
    <button type="button" className="gallery-arrow" aria-label={label} disabled={to < 0 || to >= photos.length} onClick={() => onShot(to)} data-cursor="hover" style={side}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
        <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );

  return (
    <div role="group" aria-roledescription="carousel" aria-label={`Photos of ${title}`}>
      <div style={{ position: "relative", overflow: "hidden", background: "#1c1b1a" }}>
        <div ref={track} className="gallery-track" data-away={away} onScroll={onScroll} onTouchStart={mine} onWheel={(e) => Math.abs(e.deltaX) > Math.abs(e.deltaY) && mine()} onPointerDown={mine} onKeyDown={mine} tabIndex={0} aria-label="Photos, side by side">
          {photos.map((src, i) => (
            <div key={src} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${photos.length}`} style={{ flex: "0 0 100%", scrollSnapAlign: "start", scrollSnapStop: "always", aspectRatio: "853 / 513" }}>
              {wanted.has(i) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...photoSet(src)} src={src} alt={`${title}, photo ${i + 1}`} draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              )}
            </div>
          ))}
        </div>
        {!compact && arrow(shot - 1, "Previous photo", { left: 14 }, "M11 3 5 9l6 6")}
        {!compact && arrow(shot + 1, "Next photo", { right: 14 }, "m7 3 6 6-6 6")}
        <span aria-live="polite" style={{ position: "absolute", right: 12, bottom: 12, padding: "0 9px", borderRadius: 12, background: "rgba(17,18,20,.78)", color: "#fff", fontFamily: "var(--font-sans)", fontWeight: 600, fontSize: 12, lineHeight: "24px" }}>
          {shot + 1} / {photos.length}
        </span>
      </div>
      {thumbs && (
        <div className="grid" style={{ gridTemplateColumns: `repeat(${photos.length === 5 ? 5 : 4}, 1fr)`, gap: compact ? 8 : 12, marginTop: compact ? 8 : 12 }}>
          {photos.map((g, i) => (
            <button key={g} type="button" className="gallery-thumb" onClick={() => onShot(i)} aria-label={`Image ${i + 1}`} aria-current={i === shot ? "true" : undefined} data-cursor="hover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumb(g)} alt="" style={{ width: "100%", aspectRatio: "208 / 142", objectFit: "cover", display: "block" }} />
            </button>
          ))}
        </div>
      )}
      <style>{`
        .gallery-track{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;transition:opacity ${DISSOLVE_MS}ms ease}
        .gallery-track::-webkit-scrollbar{display:none}
        .gallery-track[data-away=true]{opacity:0}
        .gallery-track:focus-visible{outline:3px solid ${C.cobalt};outline-offset:-3px}
        .gallery-arrow{position:absolute;top:50%;width:44px;height:44px;margin-top:-22px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(251,251,249,.94);color:${C.ink};transition:opacity .25s ease,background .25s ease}
        .gallery-arrow:hover{background:#fff}
        .gallery-arrow:disabled{opacity:0;pointer-events:none}
        .gallery-thumb{position:relative}
        .gallery-thumb::after{content:"";position:absolute;inset:0;border:3px solid ${C.cobalt};opacity:0;transition:opacity .25s ease}
        .gallery-thumb[aria-current]::after{opacity:1}
        @media (prefers-reduced-motion: reduce){.gallery-track,.gallery-arrow,.gallery-thumb::after{transition:none}}
      `}</style>
    </div>
  );
}
