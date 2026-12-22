"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { assetUrl } from "@/canvas/assetUrl";
import { useDialogFocus } from "@/components/dialogFocus";
import { live, resetLive } from "@/components/games/arcadeInput";
import { useArcadeSound, useMute } from "@/components/games/useArcadeSound";
import { H, W } from "@/games/engine";
import { machine } from "@/games/machine";
import { CABINETS, useArcade, type CabinetId } from "@/stores/arcade";

/**
 * A cabinet in the visitor's hands: on a touch screen the camera walks up to
 * it and the game then fills the screen, with the controls drawn below the
 * picture (beside it when the phone is on its side). The 3D store rests
 * meanwhile (stores/arcade.ts `fullscreen`).
 *
 * One player only. The six buttons of the cabinet become the few each game
 * needs: in Rooftop Rumble crouching turns punch and block into their low
 * versions; in Night Drive the car accelerates by itself.
 */

/** Time for the camera to reach the cabinet before the picture takes over, ms (CameraRig ARCADE_SECONDS). */
const APPROACH = 900;
const FADE = 320;

type Act = "punch" | "kick" | "lowkick" | "block" | "special" | "brake" | "nitro";
const ACTS: Record<CabinetId, { act: Act; label: string; tone: "cobalt" | "ivory" | "ink" }[]> = {
  0: [
    { act: "special", label: "Special", tone: "ivory" },
    { act: "block", label: "Block", tone: "ink" },
    { act: "punch", label: "Punch", tone: "cobalt" },
    { act: "kick", label: "High kick", tone: "cobalt" },
    { act: "lowkick", label: "Low kick", tone: "cobalt" },
  ],
  1: [
    { act: "brake", label: "Brake", tone: "ink" },
    { act: "nitro", label: "Nitro", tone: "cobalt" },
  ],
};

export function MuteIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="currentColor" />
      {muted ? <path d="M10.5 6l4 4M14.5 6l-4 4" /> : <path d="M10.5 6a3 3 0 010 4M12.5 4a6 6 0 010 8" />}
    </svg>
  );
}

/** Turns what the fingers hold into the cabinet's own stick and buttons. */
function apply(cabinet: CabinetId, held: Set<Act>, fresh: Act | null) {
  const c = live[0];
  if (cabinet === 1) {
    // The foot is only down in a race: elsewhere a button is a choice being made.
    c.buttons = [held.has("nitro"), false, false, useArcade.getState().stage === "play" && !held.has("brake"), held.has("brake"), false];
    if (fresh === "nitro") c.tapped[0] = true;
    return;
  }
  const low = c.y < 0 ? 3 : 0;
  c.buttons = [false, false, false, false, false, false];
  if (held.has("punch")) c.buttons[low] = true;
  if (held.has("block")) c.buttons[low + 1] = true;
  if (held.has("kick")) c.buttons[2] = true;
  if (held.has("lowkick")) c.buttons[5] = true;
  if (fresh === "punch") c.tapped[low] = true;
  if (fresh === "kick") c.tapped[2] = true;
  if (fresh === "lowkick") c.tapped[5] = true;
  if (fresh === "special") c.special = true;
}

function Controls({ cabinet }: { cabinet: CabinetId }) {
  const fingers = useRef(new Map<number, Act | null>());
  const stick = useRef({ id: -1, x: 0, y: 0, chosen: false });
  const knob = useRef<HTMLSpanElement>(null);
  const buttons = useRef<HTMLDivElement>(null);

  const sync = useCallback(
    (fresh: Act | null = null) => {
      const held = new Set([...fingers.current.values()].filter((a): a is Act => a !== null));
      apply(cabinet, held, fresh);
      buttons.current?.querySelectorAll<HTMLElement>("[data-act]").forEach((b) => b.toggleAttribute("data-on", held.has(b.dataset.act as Act)));
    },
    [cabinet],
  );
  // The car starts with its foot down.
  const stage = useArcade((s) => s.stage);
  useEffect(() => sync(), [sync, stage]);
  useEffect(() => resetLive, []);

  /** The button under a finger, with some margin: thumbs roll from one to the next without looking. */
  const actAt = (e: PointerEvent) => {
    let best: Act | null = null;
    let near = 1.35;
    buttons.current?.querySelectorAll<HTMLElement>("[data-act]").forEach((b) => {
      const r = b.getBoundingClientRect();
      const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) / (r.width / 2);
      if (d >= near) return;
      best = b.dataset.act as Act;
      near = d;
    });
    return best;
  };
  const press = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!fingers.current.has(e.pointerId)) return;
    const act = actAt(e);
    const before = fingers.current.get(e.pointerId);
    if (before === act) return;
    fingers.current.set(e.pointerId, act);
    sync(act);
  };
  const lift = (e: PointerEvent) => {
    if (fingers.current.delete(e.pointerId)) sync();
  };

  /** The stick is wherever the thumb lands: only the way it is pushed counts. */
  const push = (e: PointerEvent<HTMLDivElement>) => {
    const s = stick.current;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.type === "pointerdown") {
      if (s.id !== -1) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      stick.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2, chosen: false };
    } else if (e.pointerId !== s.id) return;
    const from = stick.current;
    const dx = (e.clientX - from.x) / (r.width / 2);
    const dy = (e.clientY - from.y) / (r.height / 2);
    const c = live[0];
    const far = Math.hypot(dx, dy);
    const { stage, paused } = useArcade.getState();
    if (stage !== "play" || paused) {
      // Choosing: a firm push, clearly one way, and back to the middle before the next one.
      if (from.chosen) {
        const back = far < 0.3 || dx * c.x - dy * c.y < 0;
        if (back) {
          from.chosen = false;
          c.x = 0;
          c.y = 0;
        }
      } else if (far > 0.5) {
        const flat = Math.abs(dx) > Math.abs(dy) * 1.3;
        const tall = Math.abs(dy) > Math.abs(dx) * 1.3;
        c.x = flat ? Math.sign(dx) : 0;
        c.y = tall ? -Math.sign(dy) : 0;
        from.chosen = flat || tall;
      } else {
        c.x = 0;
        c.y = 0;
      }
    } else if (cabinet === 1) {
      // At the wheel only the sides count: up and down would be the pedals, which have their own button.
      from.chosen = false;
      c.x = Math.abs(dx) > 0.14 ? Math.sign(dx) : 0;
      c.y = 0;
    } else {
      // Eight ways: a direction counts once it is a good part of the push.
      from.chosen = false;
      c.x = far > 0.24 && Math.abs(dx) > far * 0.4 ? Math.sign(dx) : 0;
      c.y = far > 0.24 && Math.abs(dy) > far * 0.45 ? -Math.sign(dy) : 0;
    }
    const k = Math.min(1, 0.62 / Math.max(far, 0.01));
    if (knob.current) knob.current.style.transform = `translate(${(dx * k * r.width) / 2}px, ${(dy * k * r.height) / 2}px)`;
    sync();
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stick.current.id) return;
    stick.current.id = -1;
    live[0].x = 0;
    live[0].y = 0;
    if (knob.current) knob.current.style.transform = "";
    sync();
  };
  const steer = { onPointerDown: push, onPointerMove: push, onPointerUp: release, onPointerCancel: release };

  return (
    <>
      <div className="play-left">
        <div className="play-stick" role="img" aria-label={cabinet === 0 ? "Stick: move, jump and crouch" : "Stick: steer, and choose in the menu"} {...steer}>
          <span className="play-well" />
          <span ref={knob} className="play-knob" />
        </div>
      </div>
      <div ref={buttons} className="play-right" data-count={ACTS[cabinet].length} onPointerDown={press} onPointerMove={press} onPointerUp={lift} onPointerCancel={lift}>
        {ACTS[cabinet].map(({ act, label, tone }) => (
          <span key={act} data-act={act} data-tone={tone} className="play-btn" role="img" aria-label={label}>
            <span>{label}</span>
          </span>
        ))}
      </div>
    </>
  );
}

export function ArcadePlay() {
  const cabinet = useArcade((s) => s.cabinet);
  const close = useArcade((s) => s.close);
  const stage = useArcade((s) => s.stage);
  const paused = useArcade((s) => s.paused);
  const setFullscreen = useArcade((s) => s.setFullscreen);
  const { muted, toggle, label } = useMute();
  useArcadeSound(true);
  const [arrived, setArrived] = useState(false);
  // Kept while it fades out.
  const [shown, setShown] = useState<CabinetId | null>(null);
  if (cabinet !== null && shown !== cabinet) setShown(cabinet);
  const root = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const isOpen = cabinet !== null && arrived;
  useDialogFocus(root, isOpen, true);

  useEffect(() => {
    if (cabinet === null) {
      const t = window.setTimeout(() => setShown(null), FADE);
      return () => window.clearTimeout(t);
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const show = window.setTimeout(() => setArrived(true), calm ? 0 : APPROACH);
    // Only once it covers everything does the store stop being drawn.
    const cover = window.setTimeout(() => setFullscreen(true), (calm ? 0 : APPROACH) + FADE);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(cover);
      setArrived(false);
    };
  }, [cabinet, setFullscreen]);

  // Runs the game (from the moment the 3D screen lets go of it) and copies its picture here.
  useEffect(() => {
    if (shown === null) return;
    const m = machine(shown);
    const ctx = screen.current?.getContext("2d");
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (useArcade.getState().fullscreen) {
        m.play((now - last) / 1000, live, 1);
        m.paint();
      }
      last = now;
      ctx?.drawImage(m.canvas, 0, 0);
      root.current?.querySelector("[data-act=special]")?.toggleAttribute("data-spent", m.game.special?.() === false);
    };
    raf = requestAnimationFrame(tick);
    const turned = () => m.runner.pause();
    const orientation = window.matchMedia("(orientation: landscape)");
    orientation.addEventListener("change", turned);
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf);
      orientation.removeEventListener("change", turned);
      window.removeEventListener("keydown", key);
    };
  }, [shown, close]);

  if (shown === null) return null;
  const { runner } = machine(shown);
  const playing = stage === "play" && !paused;
  return (
    <div
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${CABINETS[shown].title}`}
      className="play-root"
      data-open={isOpen || undefined}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="play-bar">
        <button type="button" className="play-tool" onClick={close} aria-label="Leave the cabinet and go back to the space">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <span className="play-title">{CABINETS[shown].title}</span>
        <button type="button" className="play-tool" onClick={toggle} aria-pressed={muted} aria-label={label}>
          <MuteIcon muted={muted} />
        </button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="play-marquee" src={assetUrl(`/textures/arcade/0${shown + 1}-marquee.webp`)} alt="" draggable={false} />
      <div className="play-screen">
        <canvas
          ref={screen}
          width={W}
          height={H}
          aria-label={`${CABINETS[shown].title}: the game's picture`}
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            runner.tap(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H, live[0]);
          }}
        />
        <span className="play-crt" />
      </div>
      <div className="play-deck">
        <Controls key={shown} cabinet={shown} />
        <button
          type="button"
          className="play-start"
          onClick={() => {
            live[0].tapped[6] = true;
          }}
        >
          {playing ? "Pause" : paused ? "Resume" : "Start"}
        </button>
      </div>
      <style>{CSS}</style>
    </div>
  );
}

const CSS = `
.play-root{position:fixed;inset:0;z-index:60;display:grid;grid-template:"bar" auto "marquee" auto "screen" auto "deck" 1fr / minmax(0,1fr);background:#0a0b0d;color:#f7f7f3;outline:none;
  height:100dvh;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);opacity:0;pointer-events:none;transition:opacity ${FADE}ms ease;
  touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;overflow:hidden;overscroll-behavior:none}
.play-root[data-open]{opacity:1;pointer-events:auto}
.play-bar{grid-area:bar;display:flex;align-items:center;justify-content:space-between;padding:8px 12px}
.play-title{font-family:var(--font-display),Anton,Impact,sans-serif;font-size:22px;line-height:1;text-transform:uppercase}
.play-tool{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:22px;border:1.5px solid rgba(247,247,243,.4);background:#0c0d0f}
.play-marquee{grid-area:marquee;display:block;width:100%;height:min(17vw,96px,11dvh);object-fit:cover;object-position:50% 45%;border-top:2px solid #2a2d33}
.play-screen{grid-area:screen;position:relative;justify-self:center;width:min(100vw,calc(52dvh * ${W / H}));aspect-ratio:${W}/${H};background:#000;box-shadow:0 0 0 2px #06070b,0 0 44px rgba(22,93,250,.28)}
.play-screen canvas{display:block;width:100%;height:100%;image-rendering:pixelated}
.play-crt{position:absolute;inset:0;pointer-events:none;
  background:repeating-linear-gradient(0deg,rgba(0,0,0,.2) 0 1px,transparent 1px 3px),radial-gradient(ellipse at 50% 50%,transparent 62%,rgba(0,0,0,.42) 100%);
  box-shadow:inset 0 0 18px rgba(0,0,0,.6)}
.play-deck{grid-area:deck;position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px 60px;min-height:0;
  background:radial-gradient(circle at 5px 5px,rgba(0,0,0,.34) 1.4px,transparent 1.8px) 0 0/10px 10px,linear-gradient(#2b2e33,#1b1d21);border-top:2px solid #4a4e55}
.play-left,.play-right{display:flex;align-items:center;justify-content:center}
.play-stick{position:relative;width:min(37vw,27dvh,190px);aspect-ratio:1;display:flex;align-items:center;justify-content:center;touch-action:none}
.play-well{position:absolute;inset:10%;border-radius:50%;background:radial-gradient(circle,#050608 30%,#15171b);box-shadow:0 0 0 3px #a9adb2,0 0 0 5px #0a0b0d}
.play-knob{position:relative;width:46%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 34% 28%,#8db2ff,#165dfa 42%,#0b2f8f);box-shadow:0 8px 14px rgba(0,0,0,.6)}
.play-right{display:grid;grid-template-columns:auto auto;gap:14px;padding:8px;touch-action:none}
.play-btn{display:flex;align-items:center;justify-content:center;width:min(19vw,13dvh,92px);aspect-ratio:1;border-radius:50%;pointer-events:none;
  font-family:var(--font-display),Anton,Impact,sans-serif;font-size:min(4vw,16px);line-height:1;letter-spacing:.02em;text-transform:uppercase;box-shadow:0 0 0 3px #0a0b0d,0 0 0 5px #7d8187,0 7px 0 5px #050608}
.play-right[data-count="2"] .play-btn{width:min(18vw,15dvh,104px)}
.play-right[data-count="5"]{grid-template:"special punch kick" auto "block punch lowkick" auto/auto auto auto;align-items:center;gap:max(12px,2.8vw);padding:4px}
.play-right[data-count="5"] .play-btn{width:min(14vw,12dvh,84px);font-size:min(3.4vw,15px);text-align:center}
.play-btn[data-act=special]{grid-area:special}.play-btn[data-act=block]{grid-area:block}.play-btn[data-act=punch]{grid-area:punch}.play-btn[data-act=kick]{grid-area:kick}.play-btn[data-act=lowkick]{grid-area:lowkick}
.play-btn[data-spent]{filter:brightness(.42)}
.play-btn[data-tone=cobalt]{background:radial-gradient(circle at 36% 28%,#4a86ff,#165dfa 60%);color:#fff}
.play-btn[data-tone=ink]{background:radial-gradient(circle at 36% 28%,#3a3d44,#121316 60%);color:#f7f7f3}
.play-btn[data-tone=ivory]{background:radial-gradient(circle at 36% 28%,#fff,#d9d6cd 60%);color:#101113}
.play-btn[data-on]{transform:translateY(5px);box-shadow:0 0 0 3px #f7f7f3,0 0 0 5px #7d8187,0 2px 0 5px #050608}
.play-start{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);min-width:116px;height:44px;padding:0 22px;border-radius:22px;background:#0c0d0f;border:1.5px solid #a9adb2;
  font-family:var(--font-mono),ui-monospace,monospace;font-size:13px;letter-spacing:.08em;text-transform:uppercase}
@media (max-height:680px){.play-marquee{display:none}}
@media (orientation:landscape){
.play-root{display:block;padding:0}
.play-marquee,.play-title{display:none}
.play-screen{position:absolute;z-index:1;top:50%;left:50%;transform:translate(-50%,-50%);width:min(calc(100dvh * ${W / H}),calc(100vw - 312px))}
.play-bar{position:absolute;z-index:2;top:0;left:0;right:0;padding:8px max(10px,env(safe-area-inset-left));pointer-events:none}
.play-bar>*{pointer-events:auto}
.play-deck{position:absolute;inset:0;border:0;align-items:flex-end;padding:0 max(8px,env(safe-area-inset-right)) max(22px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left))}
.play-left,.play-right{width:calc((100vw - min(calc(100dvh * ${W / H}),calc(100vw - 312px))) / 2 - 14px)}
.play-stick{width:min(100%,46dvh,180px)}
.play-right{gap:12px;justify-content:center;align-content:center;padding:4px}
.play-btn,.play-right[data-count="2"] .play-btn,.play-right[data-count="5"] .play-btn{width:min(62px,17dvh);font-size:12px}
.play-right[data-count="5"]{grid-template:"special ." 1fr "special kick" 1fr "punch kick" 1fr "punch lowkick" 1fr "block lowkick" 1fr "block ." 1fr/auto auto;gap:0 14px}
.play-right[data-count="5"] .play-btn{margin:7px 0}
.play-start{left:auto;right:64px;top:8px;bottom:auto;transform:none;z-index:3;min-width:0;padding:0 12px;font-size:11px;right:max(62px,calc(env(safe-area-inset-right) + 62px))}
}
@media (prefers-reduced-motion:reduce){.play-root{transition:none}}
`;
