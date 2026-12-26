"use client";

import { Html } from "@react-three/drei";
import { useEffect, useState } from "react";
import { isInside } from "@/canvas/lookAround";
import { scrollToSection } from "@/components/smooth-scroll";
import { IMAC, SCREEN } from "@/scenes/store/imacPose";
import { WALL_DECKS } from "@/scenes/store/DeckArt";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { BAG_OFFER } from "@/scenes/store/PurchaseBag";
import { CABINETS, useArcade, type CabinetId } from "@/stores/arcade";
import { useCheckout } from "@/stores/checkout";
import { useDeckViewer } from "@/stores/deckViewer";
import { RACK, useGarmentViewer } from "@/stores/garmentViewer";
import { useListening } from "@/stores/listening";
import { useOnDisplay } from "@/stores/onDisplay";
import { MUSIC_IDS, PART_IDS, usePartViewer } from "@/stores/partViewer";
import { useScroll } from "@/stores/scroll";

/**
 * Desktop-only hotspots: a pulsing cobalt ring (/Images/rectangles-hotspot-
 * pulse.gif → public/ui/hotspot.webp) over each interactive area once the
 * camera is inside the shop; from the street a single ring sits on the door
 * ("Enter"). Hovering freezes the look-around and floats the section title
 * above the ring. Clicking
 * glides to that stop; on the shop stop the iMac ring opens the store.
 * Scroll navigation is unchanged. Hidden on touch devices and while shopping.
 */

type Spot = {
  stop: string;
  label: string;
  at: [number, number, number];
  title?: string;
  /** Shown (always, not just on hover) when the ring is an action at its own stop. */
  action?: string;
  /** What the ring does at its own stop, when it is not opening the playlist, a cabinet or the bag. */
  run?: () => void;
  /** On a wall the invitation is a chip on the top edge of its frame, in these words for a finger. */
  tap?: string;
  chipAt?: [number, number, number];
  /** Where that chip goes for a finger, if not there. */
  tapAt?: [number, number, number];
  /** Shown at its own stop only: another spot already leads there. */
  hereOnly?: boolean;
  /** Arcade cabinet this ring starts (Games stop only). */
  cabinet?: CabinetId;
};

/** Shown only from the street: the door, leading inside. */
const DOOR: Spot = { stop: "entrance", label: "Enter the store", title: "Enter", at: [0, 1.45, 5.05] };

const SPOTS: Spot[] = [
  // Above the gap between the two cabinets, clear of their artwork. Set as
  // deep as the cabinets' tops (they lean back), so it stays over the gap
  // from any angle instead of drifting onto one cabinet.
  { stop: "games", label: "Games", at: [-5.84, 1.9, 2.125] },
  // At the Games stop: one ring per cabinet, above its top (clear of the
  // screen and the artwork) — pick one to play.
  { stop: "games", label: "Play at cabinet 01", action: "Play", hereOnly: true, cabinet: 0, at: [-5.84, 1.91, 2.55] },
  { stop: "games", label: "Play at cabinet 02", action: "Play", hereOnly: true, cabinet: 1, at: [-5.84, 1.91, 1.7] },
  // Above the lightbox's frame (its top edge is at 2.87 m), not over a deck.
  { stop: "skate", label: "Take a board off the wall", action: "Pick a board", tap: "Tap a board", chipAt: [-5.75, 2.87, -2.0], run: () => useDeckViewer.getState().open(WALL_DECKS[0][0]), at: [-5.75, 3.0, -2.0] },
  { stop: "skate", label: "Take a part off the panel", action: "Pick a part", tap: "Tap a part", hereOnly: true, chipAt: [-5.75, 2.87, 0.38], tapAt: [-5.75, 0.78, 0.38], run: () => usePartViewer.getState().open(PART_IDS[0]), at: [-5.75, 3.0, 0.38] },
  { stop: "music", label: "Play the shop playlist", action: "Click to play", at: [5.6, 1.0, -1.0] },
  { stop: "music", label: "Take a record off the panel", action: "Pick a record", hereOnly: true, chipAt: [5.75, 2.41, -2.15], run: () => usePartViewer.getState().open(MUSIC_IDS[0]), at: [5.75, 2.5, -2.15] },
  { stop: "apparel", label: "Take a garment off the wall", action: "Pick a piece", tap: "Tap a piece", chipAt: [5.8, 2.84, 1.6], run: () => useGarmentViewer.getState().open(RACK[0][0].id), at: [5.8, 2.95, 1.6] },
  { stop: "shop", label: "Open the store", at: [IMAC.position[0], IMAC.position[1] + SCREEN.offset[1] + 0.02, IMAC.position[2]] },
  // Over the bag the vendor left at the front of the counter: walk up to it, then take it.
  { stop: "handoff", label: "Take your bag", action: "Take your bag", at: [BAG_OFFER.pos.x, BAG_OFFER.pos.y + 0.6, BAG_OFFER.pos.z] },
];

const SIZE = 56;
const HOVER_CSS = `
.hotspot-wrap{position:relative;--mx:0px;--my:0px}
.hotspot{transition:transform 160ms ease}
.hotspot-wrap:hover .hotspot,.hotspot:focus-visible{transform:scale(1.15)}
.hotspot-label{position:absolute;left:50%;bottom:${SIZE + 10}px;opacity:0;pointer-events:none;white-space:nowrap;
  font-family:var(--font-display),Anton,Impact,sans-serif;font-size:34px;line-height:1;letter-spacing:-0.01em;text-transform:uppercase;
  color:#f7f7f3;text-shadow:0 2px 18px rgba(0,0,0,.75);
  transform:translate(calc(-50% + var(--mx)), calc(8px + var(--my)));
  transition:opacity 180ms ease, transform 420ms cubic-bezier(.2,.8,.2,1)}
.hotspot-wrap:hover .hotspot-label,.hotspot:focus-visible+.hotspot-label,.hotspot-action .hotspot-label{opacity:1;transform:translate(calc(-50% + var(--mx)), var(--my))}
.hotspot-action .hotspot-label{font-size:26px}
.play-chip{display:flex;align-items:center;gap:8px;padding:9px 14px 9px 11px;border-radius:22px;white-space:nowrap;
  background:rgba(12,13,15,.86);border:1.5px solid #165dfa;color:#f7f7f3;
  font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.06em;text-transform:uppercase;
  animation:play-chip 1.8s ease-in-out infinite}
@keyframes play-chip{0%,100%{box-shadow:0 0 0 0 rgba(22,93,250,.55)}50%{box-shadow:0 0 0 10px rgba(22,93,250,0)}}
@media (prefers-reduced-motion: reduce){.play-chip{animation:none}}
`;

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    // Touch-first devices (phones / tablets) keep the scroll-only experience.
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setDesktop(!mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

/** On a phone: one invitation per cabinet, over its lower front, clear of the screen and the artwork. */
function CabinetChips() {
  const open = useArcade((s) => s.open);
  return ([0, 1] as const).map((cabinet) => (
    <Html key={cabinet} position={[-5.3, 0.86, CABINETS[cabinet].z]} center zIndexRange={[15, 0]}>
      <button type="button" className="play-chip" onClick={() => open(cabinet)} aria-label={`Play ${CABINETS[cabinet].title}`}>
        <PlayIcon />
        <span>
          <span className="max-[345px]:hidden">Tap to </span>play
        </span>
      </button>
      <style>{HOVER_CSS}</style>
    </Html>
  ));
}

const PlayIcon = () => (
  <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
    <path d="M3 1l8 5-8 5z" />
  </svg>
);

/** "Pick a board": opens the first piece of the wall, whose arrows go through the rest. */
function WallChip({ spot, text }: { spot: Spot; text?: string }) {
  return (
    <Html position={spot.chipAt} center zIndexRange={[15, 0]}>
      <button type="button" data-cursor="hover" className="play-chip" style={{ padding: "9px 14px" }} onClick={spot.run} aria-label={spot.label}>
        {text}
      </button>
      <style>{HOVER_CSS}</style>
    </Html>
  );
}

export function Hotspots() {
  const desktop = useIsDesktop();
  const shopping = useCheckout((s) => s.isOpen);
  const open = useCheckout((s) => s.open);
  // Nearest camera stop (keyframes sit at progress i / (n − 1)).
  const section = useScroll((s) => Math.round(s.stop));
  const inside = useScroll((s) => isInside(s.stop));
  // A paid order whose bag is still on the counter.
  const bagWaiting = useCheckout((s) => s.order !== null && !s.pickedUp);
  const pickUp = useCheckout((s) => s.pickUp);
  const listening = useListening((s) => s.isOpen);
  const openPlaylist = useListening((s) => s.open);
  // While the playlist is playing, the turntable's ring (and chip) says it opens the player (where the pause is) instead of "play".
  const musicOn = useListening((s) => s.playing);
  const playing = useArcade((s) => s.cabinet !== null);
  const openCabinet = useArcade((s) => s.open);
  const viewing = useOnDisplay();
  const aside = usePartViewer((s) => s.aside);
  const musicIndex = KEYFRAMES.findIndex((k) => k.id === "music");

  if (shopping || listening || playing || viewing) return null;

  // Touch devices keep the scroll-only walkthrough, with one exception: at
  // each stop with something to pick, a chip says it can be tapped.
  if (!desktop) {
    const walls = SPOTS.filter((s) => s.tap && s.stop === KEYFRAMES[section]?.id);
    if (walls.length) return walls.map((wall) => <WallChip key={wall.label} spot={{ ...wall, chipAt: wall.tapAt ?? wall.chipAt }} text={wall.tap} />);
    if (KEYFRAMES[section]?.id === "games") return <CabinetChips />;
    if (section !== musicIndex) return null;
    // Over at the records' panel, which has no room beside the turntable.
    if (aside) return <WallChip spot={SPOTS.find((s) => s.stop === "music" && s.run)!} text="Tap a piece" />;
    return (
      <Html position={[5.6, 1.12, -1.0]} center zIndexRange={[15, 0]}>
        <button
          type="button"
          className="play-chip"
          onClick={openPlaylist}
          aria-label={musicOn ? "Open the player" : "Play the shop playlist"}
        >
          <PlayIcon />
          {musicOn ? "Tap to open player" : "Tap to play"}
        </button>
        <style>{HOVER_CSS}</style>
      </Html>
    );
  }

  // From the street only the door ring shows; inside, the shop's areas.
  const spots = inside ? SPOTS : [DOOR];

  return (
    <group>
      {spots.map((spot) => {
        const index = KEYFRAMES.findIndex((k) => k.id === spot.stop);
        const here = index === section;
        // At the current stop only the action rings stay: the iMac (opens
        // the store) and the turntable (opens the playlist).
        if (here && spot.stop !== "shop" && !spot.action) return null;
        if (spot.hereOnly && !here) return null;
        const acting = here && !!spot.action;
        const pausing = acting && spot.stop === "music" && musicOn;
        if (acting && spot.chipAt) return <WallChip key={spot.label} spot={spot} text={spot.action} />;
        // The bag is only there to take between the demo checkout and the pick-up.
        if (spot.stop === "handoff" && !bagWaiting) return null;
        return (
          <Html key={`${spot.stop}:${spot.cabinet ?? ""}`} position={spot.at} center zIndexRange={[15, 0]}>
            <div
              className={acting ? "hotspot-wrap hotspot-action" : "hotspot-wrap"}
              onPointerLeave={(e) => {
                e.currentTarget.style.setProperty("--mx", "0px");
                e.currentTarget.style.setProperty("--my", "0px");
              }}
              onPointerMove={(e) => {
                // The title floats above the ring, trailing the mouse a little.
                const r = e.currentTarget.getBoundingClientRect();
                const dx = e.clientX - (r.left + r.width / 2);
                const dy = e.clientY - (r.top + r.height / 2);
                e.currentTarget.style.setProperty("--mx", `${(dx * 0.45).toFixed(1)}px`);
                e.currentTarget.style.setProperty("--my", `${(dy * 0.3).toFixed(1)}px`);
              }}
            >
            <button
              type="button"
              data-cursor="hover"
              aria-label={pausing ? "Open the player" : here || spot.title ? spot.label : `Go to ${KEYFRAMES[index].title}`}
              title={pausing ? "Open the player" : here ? spot.label : KEYFRAMES[index].title}
              onClick={() => {
                if (acting && spot.cabinet !== undefined) openCabinet(spot.cabinet);
                else if (acting && spot.stop === "handoff") pickUp();
                else if (acting && spot.run) spot.run();
                else if (acting) openPlaylist();
                else if (here) open();
                else scrollToSection(index);
              }}
              className="hotspot block"
              style={{ width: SIZE, height: SIZE, padding: 0, background: "none", border: 0, borderRadius: "50%", cursor: "pointer" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/ui/hotspot.webp" alt="" width={SIZE} height={SIZE} draggable={false} style={{ display: "block", pointerEvents: "none" }} />
            </button>
            {/* Section name as a title on hover (brandbook display type) */}
            <span className="hotspot-label" aria-hidden>
              {pausing ? "Click to open player" : acting ? spot.action : (spot.title ?? KEYFRAMES[index].title)}
            </span>
            </div>
            <style>{HOVER_CSS}</style>
          </Html>
        );
      })}
    </group>
  );
}
