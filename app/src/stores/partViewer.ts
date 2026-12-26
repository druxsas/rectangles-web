import type { Object3D } from "three";
import { create } from "zustand";
import { startTurning, TRUCK_FINISHES, WHEEL_COLORS, type Finish } from "@/stores/deckViewer";

/**
 * "Looking at a part": the deck, the grip, the trucks and the wheels on the
 * parts panel (scenes/store/SkateParts), each a product of the store
 * (stores/checkout.ts). Clicking one takes it off the panel to float in
 * front of the camera and turn, the same display as the completes
 * (stores/deckViewer.ts, whose turn and zoom it shares), with what it is and
 * its price laid over the scene (components/skate/PartPanel).
 */

export const PART_IDS = ["black-frame-deck", "classic-grip", "raw-trucks", "ivory-wheels"] as const;
export type PartId = (typeof PART_IDS)[number];

/** The room each is given on display, m, and the angle it is first seen from. */
export const PART_VIEW: Record<PartId, { height: number; width: number; yaw: number }> = {
  "black-frame-deck": { height: 0.86, width: 0.3, yaw: 0.5 },
  "classic-grip": { height: 0.88, width: 0.32, yaw: 0.4 },
  "raw-trucks": { height: 0.21, width: 0.26, yaw: 0.35 },
  "ivory-wheels": { height: 0.15, width: 0.16, yaw: 0.35 },
};

/** What a part comes in: the custom setups' own finishes (stores/deckViewer.ts). The first is the stock one. */
export const PART_FINISHES: Partial<Record<PartId, Finish[]>> = { "raw-trucks": TRUCK_FINISHES, "ivory-wheels": WHEEL_COLORS };
/** What stands on the shelves, by unit. */
export const STOCK: Partial<Record<PartId, Finish[]>> = { "raw-trucks": TRUCK_FINISHES.slice(0, 4), "ivory-wheels": WHEEL_COLORS };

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
  /** Last part opened: keeps the panel's content while it fades out. */
  shown: PartId;
  open: (id: PartId, unit?: number) => void;
  close: () => void;
  /** At the Skate stop, the camera has moved over to the parts panel: narrow screens have no room for it beside the boards. */
  aside: boolean;
  setAside: (aside: boolean) => void;
};

export const usePartViewer = create<PartViewerState>((set) => ({
  item: null,
  unit: 0,
  finish: null,
  setFinish: (finish) => set({ finish }),
  shown: PART_IDS[0],
  open: (id, unit = 0) => {
    startTurning(PART_VIEW[id].yaw);
    set({ item: id, unit, shown: id, finish: STOCK[id]?.[unit] ?? null });
  },
  close: () => set({ item: null }),
  aside: false,
  setAside: (aside) => set({ aside }),
}));

// Screenshot / test aid, like `window.__deck`: always in dev, `?debug=1` in production.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  Object.assign(window, { __part: usePartViewer, __panelParts: panelParts, __partFinishes: PART_FINISHES });
