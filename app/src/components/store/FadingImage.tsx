import { useEffect, useState, type CSSProperties } from "react";

const FADE_MS = 320;

/** A picture that dissolves into the next one when its `src` changes, once that one has arrived. Both fill the box they are in. */
export function FadingImage({ src, style }: { src: string; style?: CSSProperties }) {
  const [settled, setSettled] = useState(src);
  const [ready, setReady] = useState(src);
  const turning = src !== settled && ready === src;
  useEffect(() => {
    if (!turning) return;
    const t = window.setTimeout(() => setSettled(src), FADE_MS * 1.5);
    return () => window.clearTimeout(t);
  }, [turning, src]);
  return (src === settled ? [src] : [settled, src]).map((s) => (
    // The old one only goes once the new one covers it, so what is behind does not show through.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={s}
      src={s}
      alt=""
      onLoad={() => setReady(s)}
      onError={() => setReady(s)}
      className="motion-reduce:transition-none"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        objectFit: "contain",
        ...style,
        opacity: s === src ? (src === settled || turning ? 1 : 0) : turning ? 0 : 1,
        transition: `opacity ${FADE_MS}ms ease ${s === src ? 0 : FADE_MS / 2}ms`,
      }}
    />
  ));
}
