"use client";

import { useEffect } from "react";
import { isInside } from "@/canvas/lookAround";
import { MuteIcon } from "@/components/games/ArcadePlay";
import { useMute } from "@/components/games/useArcadeSound";
import { audioState, doorShut, playFar, playMusic, setAir, setRoom, unlock } from "@/games/audio";
import { overhear } from "@/games/cues";
import { doorOpenAmount } from "@/scenes/store/door";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { CABINETS, useArcade } from "@/stores/arcade";
import { useCheckout } from "@/stores/checkout";
import { holdPlayback, releasePlayback, useListening } from "@/stores/listening";
import { useSceneLoad } from "@/stores/sceneLoad";
import { useScroll } from "@/stores/scroll";
import { useTravel } from "@/stores/travel";

/**
 * What the shop sounds like while walking it: the two cabinets, only at the
 * games stop (they fade in on the way to it and out on leaving), and the air
 * of the street as the door swings.
 *
 * Browsers keep a page silent until the visitor taps, clicks or presses a
 * key (scrolling does not count): it starts then. It gives way to a game
 * being played and to the sound button in the menu. Under the playlist the
 * cabinets' tunes stop; their effects and the door stay, lower.
 */

const SOURCE = [-5.4, 1.2, (CABINETS[0].z + CABINETS[1].z) / 2] as const;
/** What is left of the effects under the playlist. */
const UNDER = 0.45;
/** The cabinets take turns, with a rest in between, seconds. */
const TURN = 42;
const REST = 7;
const TICK = 50;

const GAMES = KEYFRAMES.findIndex((k) => k.id === "games");
/** Whole up to this far from the games stop, and gone by the second, stops. */
const HEARD = [0.25, 0.6];

/** How the cabinets are heard from a point of the walk: level 0 away from them. */
export function heardFrom(stop: number) {
  const i = Math.min(Math.max(Math.floor(stop), 0), KEYFRAMES.length - 2);
  const t = Math.min(Math.max(stop - i, 0), 1);
  const at = (k: "position" | "lookAt", axis: 0 | 2) => KEYFRAMES[i][k][axis] * (1 - t) + KEYFRAMES[i + 1][k][axis] * t;
  const [x, z] = [at("position", 0), at("position", 2)];
  const [dx, dz] = [SOURCE[0] - x, SOURCE[2] - z];
  const far = Math.hypot(dx, dz);
  const [lx, lz] = [at("lookAt", 0) - x, at("lookAt", 2) - z];
  // Their side: how far they are along the visitor's right hand
  const side = (dx * -lz + dz * lx) / (far * Math.hypot(lx, lz) || 1);
  const here = Math.min(1, Math.max(0, (HEARD[1] - Math.abs(stop - GAMES)) / (HEARD[1] - HEARD[0])));
  return { level: (here * 0.75) / (1 + far / 2.5), pan: side * 0.6 };
}

export function ShopSound() {
  const playing = useArcade((s) => s.cabinet !== null);

  useEffect(() => useArcade.getState().recallMuted(), []);

  useEffect(() => {
    if (playing) return;
    let touched = navigator.userActivation?.hasBeenActive ?? false;
    const wake = () => {
      touched = true;
      if (!useArcade.getState().muted) unlock();
    };
    overhear(playFar);
    let door = doorOpenAmount(useScroll.getState().stop);
    let clock = 0;
    const timer = window.setInterval(() => {
      if (document.hidden || !touched || useArcade.getState().muted || useSceneLoad.getState().flat) return;
      if (audioState().state !== "running") return unlock();
      const { stop } = useScroll.getState();

      const { playing: record, isOpen } = useListening.getState();
      const inside = isInside(stop);
      const listening = record || isOpen;
      const under = listening ? UNDER : 1;
      const { level, pan } = heardFrom(stop);
      // A flight between two other stops only passes by.
      const { active, from, to } = useTravel.getState();
      const heard = inside && level > 0 && !(active && to !== GAMES && Math.round(from) !== GAMES);
      setRoom(heard ? level * under * (useCheckout.getState().isOpen ? 0.5 : 1) : 0, pan);
      clock = (clock + TICK / 1000) % (2 * (TURN + REST));
      const turn = clock % (TURN + REST);
      playMusic(heard && !listening && turn < TURN ? (clock < TURN + REST ? "rumble" : "drive") : null, true);

      const now = doorOpenAmount(stop);
      const rush = Math.min(1, (Math.abs(now - door) * 1000) / TICK / 2.2);
      // A little of the street stays in the air while the visitor is by the open door.
      const near = Math.max(0, 1 - Math.min(Math.abs(stop - 0.7), Math.abs(stop - (KEYFRAMES.length - 1.5))) / 0.6);
      setAir((rush * 0.15 + now * near * 0.015) * under, rush);
      if (now < 0.01 && door >= 0.01) doorShut(under);
      door = now;
    }, TICK);
    const quiet = () => {
      setRoom(0, 0);
      setAir(0, 0);
      playMusic(null);
    };
    const hide = () => document.hidden && quiet();
    const off = useArcade.subscribe((s) => s.muted && quiet());
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("touchend", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.clearInterval(timer);
      overhear(null);
      quiet();
      off();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("touchend", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [playing]);
  return null;
}

/**
 * All the sound of the site, on or off: the shop, the cabinets (remembered in
 * this browser) and the playlist, which is paused and picked up again. With
 * the playlist started by hand after silencing, it says what is true: there
 * is sound, and pressing it stops it.
 */
export function SoundButton({ size, tabIndex, className }: { size: number; tabIndex?: number; className?: string }) {
  const { muted: shopMuted, toggle } = useMute();
  const record = useListening((s) => s.playing);
  const muted = shopMuted && !record;
  const label = muted ? "Turn the sound on" : "Turn the sound off";
  const press = () => {
    if (muted) releasePlayback();
    else holdPlayback();
    if (shopMuted === muted) toggle();
  };
  return (
    <button
      type="button"
      onClick={press}
      aria-pressed={muted}
      aria-label={label}
      title={label}
      tabIndex={tabIndex}
      data-cursor="hover"
      className={`items-center justify-center shrink-0 ${className ?? "flex"}`}
      style={{ width: size, height: size, borderRadius: size / 2, border: "1px solid rgba(247,247,243,.45)", color: "#f7f7f3" }}
    >
      <MuteIcon muted={muted} />
    </button>
  );
}

// Test aid, like `window.__checkout`.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  (window as unknown as { __sound: unknown }).__sound = audioState;
