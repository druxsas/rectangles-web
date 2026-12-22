"use client";

import { useSyncExternalStore } from "react";
import { ArcadePanel } from "@/components/games/ArcadePanel";
import { ArcadePlay } from "@/components/games/ArcadePlay";

const TOUCH = "(pointer: coarse)";
function subscribe(onChange: () => void) {
  const mq = window.matchMedia(TOUCH);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Playing at a cabinet: on its own screen with a keyboard or controllers, full screen with fingers. */
export function Arcade() {
  const touch = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(TOUCH).matches,
    () => false,
  );
  return touch ? <ArcadePlay /> : <ArcadePanel />;
}
