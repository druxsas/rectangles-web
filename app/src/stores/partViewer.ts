import type { Object3D } from "three";
import { create } from "zustand";
import { DECK_MODELS, standUp, startTurning, TRUCK_FINISHES, WHEEL_COLORS, type Finish } from "@/stores/deckViewer";

/**
 * "Looking at a part": the deck, the grip, the trucks and the wheels on the
 * parts panel (scenes/store/SkateParts), and the records and gear on the
 * music panel (scenes/store/MusicParts), each a product of the store
 * (stores/checkout.ts). Clicking one takes it off the panel to float in
 * front of the camera and turn, the same display as the completes
 * (stores/deckViewer.ts, whose turn and zoom it shares), with what it is and
 * its price laid over the scene (components/skate/PartPanel).
 */

export const PART_IDS = ["black-frame-deck", "classic-grip", "raw-trucks", "ivory-wheels"] as const;
export const MUSIC_IDS = ["sessions-01", "sessions-02", "framed-slipmat", "needle-stylus", "night-shift-ost"] as const;
export type PartId = (typeof PART_IDS)[number] | (typeof MUSIC_IDS)[number];
export const isMusic = (id: PartId) => (MUSIC_IDS as readonly string[]).includes(id);

/** The room each is given on display, m, and the angle it is first seen from. `sideways`: turns left and right only, like a garment. */
export const PART_VIEW: Record<PartId, { height: number; width: number; yaw: number; sideways?: boolean }> = {
  "black-frame-deck": { height: 0.86, width: 0.3, yaw: 0.5 },
  "classic-grip": { height: 0.88, width: 0.32, yaw: 0.4 },
  "raw-trucks": { height: 0.21, width: 0.26, yaw: 0.35 },
  "ivory-wheels": { height: 0.15, width: 0.16, yaw: 0.35 },
  "sessions-01": { height: 0.52, width: 0.46, yaw: 0.3, sideways: true },
  "sessions-02": { height: 0.52, width: 0.46, yaw: 0.3, sideways: true },
  "framed-slipmat": { height: 0.36, width: 0.33, yaw: 0.4 },
  "needle-stylus": { height: 0.135, width: 0.16, yaw: 0.35, sideways: true },
  "night-shift-ost": { height: 0.205, width: 0.18, yaw: 0.5, sideways: true },
};

/** What comes out of its sleeve or case on request, like a complete is taken apart: the room it needs then, and what the two views are called. */
type Out = { height: number; width: number; views: [inside: string, out: string] };
const RECORD_OUT: Out = { height: 0.52, width: 0.7, views: ["Sleeve", "Record"] };
export const PART_OUT: Partial<Record<PartId, Out>> = { "sessions-01": RECORD_OUT, "sessions-02": RECORD_OUT, "night-shift-ost": { height: 0.215, width: 0.33, views: ["Case", "Cassette"] }, "needle-stylus": { height: 0.2, width: 0.2, views: ["Box", "Stylus"] } };

/** What a part comes in: the decks' graphics and the custom setups' own finishes (stores/deckViewer.ts). The first is the stock one. */
export const PART_FINISHES: Partial<Record<PartId, Finish[]>> = { "black-frame-deck": DECK_MODELS, "raw-trucks": TRUCK_FINISHES, "ivory-wheels": WHEEL_COLORS };
/** What is on the panel, by unit. Of the decks, the ones at the front of each rest. */
export const STOCK: Partial<Record<PartId, Finish[]>> = { "black-frame-deck": DECK_MODELS.slice(0, 3), "raw-trucks": TRUCK_FINISHES.slice(0, 4), "ivory-wheels": WHEEL_COLORS };

const RECORD_SPECS: [label: string, value: string][] = [
  ["Vinyl", '12" · 180 g'],
  ["Pressing", "Limited to 500"],
  ["Comes with", "Digital download"],
  ["Sleeve", "Rectangle's studio"],
];

export const PART_SPECS: Record<PartId, [label: string, value: string][]> = {
  "black-frame-deck": [
    ["Size", '8.25" × 32"'],
    ["Wood", "7-ply Canadian maple"],
    ["Concave", "Medium"],
    ["Comes with", "Deck only · grip sold separately"],
  ],
  "classic-grip": [
    ["Sheet", '9" × 33"'],
    ["Grit", "Coarse black"],
    ["Mark", "Die-cut frame"],
    ["Backing", "Bubble-free perforation"],
  ],
  "raw-trucks": [
    ["Hanger", '5.25"'],
    ["Axle", '8.25"'],
    ["Metal", "Cast aluminium"],
    ["Comes with", "Pair · bushings and pivot cups"],
  ],
  "ivory-wheels": [
    ["Size", "53 mm"],
    ["Hardness", "99A"],
    ["Material", "Cast urethane"],
    ["Comes with", "Set of 4"],
  ],
  "sessions-01": RECORD_SPECS,
  "sessions-02": RECORD_SPECS,
  "framed-slipmat": [
    ["Size", '12"'],
    ["Felt", "2 mm"],
    ["Mark", "Screen-printed"],
    ["Comes with", "One slipmat"],
  ],
  "needle-stylus": [
    ["Tip", "Elliptical diamond"],
    ["Tracking force", "1.5–2.5 g"],
    ["Mount", "Standard half-inch"],
    ["Fits", "The turntables we sell"],
  ],
  "night-shift-ost": [
    ["Format", "Cassette"],
    ["Length", "42 minutes"],
    ["Comes with", "Digital download"],
    ["Card", "Printed, with liner notes"],
  ],
};

/** The pieces on the panel (`partKey`), so the stage can leave the chosen one out of its backdrop picture. */
export const panelParts = new Map<string, Object3D>();
/** There is more than one of some: `unit` says which was picked up. */
export const partKey = (id: PartId, unit: number) => `${id}:${unit}`;

type PartViewerState = {
  /** The part being looked at, or null while walking the shop. */
  item: PartId | null;
  unit: number;
  /** The visitor's choice on display (starts as the unit picked up). */
  finish: Finish | null;
  setFinish: (finish: Finish) => void;
  /** A record is out of its sleeve, the cassette of its case or the stylus of its box (PART_OUT). */
  out: boolean;
  setOut: (out: boolean) => void;
  /** Last part opened: keeps the panel's content while it fades out. */
  shown: PartId;
  open: (id: PartId, unit?: number) => void;
  close: () => void;
  /** At the Skate and Music stops, the camera has moved over to the panel: narrow screens have no room for it beside the boards or the turntable. */
  aside: boolean;
  setAside: (aside: boolean) => void;
};

export const usePartViewer = create<PartViewerState>((set) => ({
  item: null,
  unit: 0,
  finish: null,
  setFinish: (finish) => set({ finish }),
  out: false,
  setOut: (out) => {
    set({ out });
    // An open case or box is seen from the front, whichever way it was turned.
    const { shown } = usePartViewer.getState();
    if (out && (shown === "night-shift-ost" || shown === "needle-stylus")) standUp(-0.12);
  },
  shown: PART_IDS[0],
  open: (id, unit = 0) => {
    startTurning(PART_VIEW[id].yaw, PART_VIEW[id].sideways);
    set({ item: id, unit, shown: id, out: false, finish: STOCK[id]?.[unit] ?? null });
  },
  close: () => set({ item: null }),
  aside: false,
  setAside: (aside) => set({ aside }),
}));

// Screenshot / test aid, like `window.__deck`: always in dev, `?debug=1` in production.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  Object.assign(window, { __part: usePartViewer, __panelParts: panelParts, __partFinishes: PART_FINISHES });
