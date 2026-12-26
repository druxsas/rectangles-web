"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import type { StageKind } from "@/stores/onDisplay";
import { deckSpin, nudgeDeck, useZoom, ZOOM } from "@/stores/deckViewer";

/**
 * Direction control for a piece on display, for turning it without dragging
 * over it: a tap on an arrow turns it a step that way, holding the arrow
 * keeps it turning, and the middle button stands it upright again. A garment
 * hangs, so it only has left and right.
 */

/** Held this long, an arrow goes from one step to turning without stopping, ms. */
const HOLD_MS = 260;

/** Label, grid area, then the way it turns the side facing the visitor: across (+ right) and down. */
const ARROWS: [label: string, area: string, across: number, down: number, rotate: number][] = [
  ["Turn up", "1 / 2", 0, -1, 0],
  ["Turn left", "2 / 1", -1, 0, -90],
  ["Turn right", "2 / 3", 1, 0, 90],
  ["Turn down", "3 / 2", 0, 1, 180],
];

const ZOOM_STEP = 1.25;

/** Closer, further, and back to the framing the view starts with. */
function Zoom({ tabIndex }: { tabIndex: number }) {
  const { zoom, by, reset } = useZoom();
  return (
    <div className="deck-zoom" role="group" aria-label="Zoom">
      <button type="button" aria-label="Zoom out" data-cursor="hover" tabIndex={tabIndex} disabled={zoom <= ZOOM.min} onClick={() => by(1 / ZOOM_STEP)}>
        −
      </button>
      <button type="button" aria-label="Reset zoom" className="deck-zoom-now" data-cursor="hover" tabIndex={tabIndex} onClick={reset}>
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" data-cursor="hover" tabIndex={tabIndex} disabled={zoom >= ZOOM.max} onClick={() => by(ZOOM_STEP)}>
        +
      </button>
    </div>
  );
}

/** The controls beside a piece on display, top to bottom: what only this piece has (`children`), the zoom and the turn pad. */
export function DisplayControls({ children, ...pad }: { piece: StageKind; sideways?: boolean; tabIndex: number; onStraighten: () => void; children?: ReactNode }) {
  return (
    <div className="deck-side">
      {children}
      <Zoom tabIndex={pad.tabIndex} />
      <TurnPad {...pad} />
    </div>
  );
}

function TurnPad({ piece, sideways = piece === "garment", tabIndex, onStraighten }: { piece: StageKind; sideways?: boolean; tabIndex: number; onStraighten: () => void }) {
  const timer = useRef(0);
  const stop = () => {
    window.clearTimeout(timer.current);
    deckSpin.push = null;
  };
  useEffect(() => stop, []);
  // Put away while an arrow is held: let go of it.
  useEffect(() => {
    if (tabIndex < 0) stop();
  }, [tabIndex]);

  const press = (e: PointerEvent<HTMLButtonElement>, across: number, down: number) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    stop();
    nudgeDeck(across, down);
    timer.current = window.setTimeout(() => (deckSpin.push = { across, down }), HOLD_MS);
  };

  return (
    <div className={sideways ? "deck-pad deck-pad-row" : "deck-pad"} role="group" aria-label={`Turn the ${piece === "music" ? "piece" : piece}`} onContextMenu={(e) => e.preventDefault()}>
      {ARROWS.filter(([, , , down]) => !sideways || down === 0).map(([label, area, across, down, rotate]) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          data-cursor="hover"
          tabIndex={tabIndex}
          style={{ gridArea: !sideways ? area : area.replace("2 /", "1 /") }}
          onPointerDown={(e) => press(e, across, down)}
          onPointerUp={stop}
          onPointerCancel={stop}
          // The keyboard: no pointer, one step per press.
          onClick={(e) => e.detail === 0 && nudgeDeck(across, down)}
        >
          <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden style={{ transform: `rotate(${rotate}deg)` }}>
            <path d="M1 6.5L6 1.5l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      ))}
      <button type="button" aria-label={piece === "garment" ? "Face the garment forward" : `Straighten the ${piece === "music" ? "piece" : piece}`} title={piece === "garment" ? "Face forward" : "Straighten"} data-cursor="hover" tabIndex={tabIndex} style={{ gridArea: sideways ? "1 / 2" : "2 / 2" }} onClick={onStraighten}>
        <span className="deck-pad-dot" aria-hidden />
      </button>
    </div>
  );
}
