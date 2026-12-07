import type { Object3D } from "three";
import { create } from "zustand";
import { deckSpin } from "@/stores/deckViewer";

/**
 * The apparel wall and "looking at a garment".
 *
 * The rack shows the shop's two Desktop Culture pieces (stores/checkout.ts
 * `desktop-tee` and `desktop-hoodie`), repeated in both colours and across
 * the size run. Clicking one takes it off its peg to float in front of the
 * camera and turn — the same display as the decks on the skate wall
 * (stores/deckViewer.ts, whose `deckSpin` it shares) — with its fabric, fit
 * and price laid over the scene (components/apparel/GarmentPanel). There
 * the visitor can still change size and colour before adding it to the
 * cart; the colour change shows on the garment.
 */

export type GarmentKind = "tee" | "hoodie";
export type GarmentColor = "off-white" | "black";
export type GarmentSize = "S" | "M" | "L" | "XL";

export const GARMENT_PRODUCT: Record<GarmentKind, string> = { tee: "desktop-tee", hoodie: "desktop-hoodie" };

export const GARMENT_INFO: Record<GarmentKind, { title: string; blurb: string; specs: [label: string, value: string][] }> = {
  tee: {
    title: "Desktop Culture Tee",
    blurb: "Old hardware. New connections. A soft cotton tee for people who grew up clicking.",
    specs: [
      ["Fabric", "100% ring-spun cotton"],
      ["Weight", "220 gsm"],
      ["Fit", "Relaxed · true to size"],
      ["Front", "Block logo"],
      ["Back", "Technical drawing"],
      ["Care", "Wash cold, inside out"],
    ],
  },
  hoodie: {
    title: "Desktop Culture Hoodie",
    blurb: "Heavyweight fleece with the technical drawing across the back.",
    specs: [
      ["Fabric", "Brushed cotton fleece"],
      ["Weight", "400 gsm"],
      ["Fit", "Relaxed · true to size"],
      ["Front", "Chest block logo"],
      ["Back", "Technical drawing"],
      ["Details", "Lined hood · kangaroo pocket"],
    ],
  },
};

export const COLOR_LABEL: Record<GarmentColor, string> = { "off-white": "Off-white", black: "Black" };

export type RackItem = { id: string; kind: GarmentKind; color: GarmentColor; size: GarmentSize };

/** What hangs on the wall, left to right: tees on the top row, hoodies below. */
export const RACK: RackItem[][] = [
  [
    { id: "tee-1", kind: "tee", color: "off-white", size: "S" },
    { id: "tee-2", kind: "tee", color: "black", size: "M" },
    { id: "tee-3", kind: "tee", color: "off-white", size: "L" },
    { id: "tee-4", kind: "tee", color: "black", size: "XL" },
  ],
  [
    { id: "hoodie-1", kind: "hoodie", color: "black", size: "S" },
    { id: "hoodie-2", kind: "hoodie", color: "off-white", size: "M" },
    { id: "hoodie-3", kind: "hoodie", color: "black", size: "L" },
    { id: "hoodie-4", kind: "hoodie", color: "off-white", size: "XL" },
  ],
];

const ITEMS = new Map(RACK.flat().map((item) => [item.id, item]));

/** The garments on the wall by rack id, so the stage can leave the chosen one out of its backdrop picture. */
export const rackGarments = new Map<string, Object3D>();

/** The cart variant of a garment, e.g. "Off-white · M" (as the store's product page writes it). */
export const garmentVariant = (color: GarmentColor, size: GarmentSize) => `${COLOR_LABEL[color]} · ${size}`;

type GarmentViewerState = {
  /** Rack id of the garment being looked at, or null while walking the shop. */
  item: string | null;
  /** Last garment opened — keeps the panel's content while it fades out. */
  shown: RackItem;
  /** The visitor's choice in the viewer (starts as the garment on the peg). */
  color: GarmentColor;
  size: GarmentSize;
  open: (id: string) => void;
  close: () => void;
  setColor: (color: GarmentColor) => void;
  setSize: (size: GarmentSize) => void;
};

export const useGarmentViewer = create<GarmentViewerState>((set) => ({
  item: null,
  shown: RACK[0][0],
  color: RACK[0][0].color,
  size: RACK[0][0].size,
  open: (id) => {
    const shown = ITEMS.get(id);
    if (!shown) return;
    // Face on, then the slow turn.
    Object.assign(deckSpin, { yaw: 0, pitch: 0, spin: 0, dragging: false, auto: true });
    set({ item: id, shown, color: shown.color, size: shown.size });
  },
  close: () => set({ item: null }),
  setColor: (color) => set({ color }),
  setSize: (size) => set({ size }),
}));
