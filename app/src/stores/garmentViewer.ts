import type { Object3D } from "three";
import { create } from "zustand";
import { startTurning } from "@/stores/deckViewer";

/**
 * The apparel wall and "looking at a garment".
 *
 * The rack shows the shop's four collections, one per column: a tee on the
 * top row and its hoodie below, each with the collection's print (front:
 * block logo; back: the collection's exploded drawing). They are products
 * of the store (stores/checkout.ts); only the Desktop Culture pair is also
 * listed on the iMac. Clicking one takes it off its peg to float in front
 * of the camera and turn — the same display as the decks on the skate wall
 * (stores/deckViewer.ts, whose turn, `deckSpin`, it shares) — with its fabric, fit
 * and price laid over the scene (components/apparel/GarmentPanel). There
 * the visitor can still change size and colour before adding it to the
 * cart; the colour change shows on the garment.
 */

export type GarmentKind = "tee" | "hoodie";
export type GarmentColor = "off-white" | "black";
export type GarmentSize = "S" | "M" | "L" | "XL";
/** The sizes as hung, against the model (an XL). */
export const GARMENT_SCALE: Record<GarmentSize, number> = { S: 0.9, M: 0.935, L: 0.97, XL: 1 };
/** Across the sleeves, and from hanger hook to hem, m (XL). */
export const GARMENT_WIDTH: Record<GarmentKind, number> = { tee: 0.62, hoodie: 0.77 };
export const GARMENT_HEIGHT = 0.76;
/** The hook stands above the cloth: the whole height, and how far its middle is above the point it turns about, m (XL). */
export const GARMENT_FULL = { height: 0.87, above: 0.065 };
/** The collections, as the print textures are named (scripts/build-apparel-textures.mjs). */
export type GarmentCollection = "desktop" | "arcade" | "vinyl" | "street";

const PRINT: Record<GarmentCollection, { front: string; back: string }> = {
  desktop: { front: "Block logo · pixel desktop", back: "Exploded desktop computer" },
  arcade: { front: "Block logo · arcade stick", back: "Exploded arcade stick" },
  vinyl: { front: "Block logo · turntable", back: "Exploded turntable" },
  street: { front: "Block logo · skateboard", back: "Exploded skateboard" },
};

/** The store product a garment on the wall is. */
export const garmentProduct = (collection: GarmentCollection, kind: GarmentKind) => `${collection}-${kind}`;

/** What the display says a garment is made of. */
export function garmentSpecs(collection: GarmentCollection, kind: GarmentKind): [label: string, value: string][] {
  return kind === "tee"
    ? [
        ["Fabric", "100% ring-spun cotton"],
        ["Weight", "220 gsm"],
        ["Fit", "Relaxed · true to size"],
        ["Front", PRINT[collection].front],
        ["Back", PRINT[collection].back],
        ["Care", "Wash cold, inside out"],
      ]
    : [
        ["Fabric", "Brushed cotton fleece"],
        ["Weight", "400 gsm"],
        ["Fit", "Relaxed · true to size"],
        ["Front", "Chest block logo"],
        ["Back", PRINT[collection].back],
        ["Details", "Lined hood · kangaroo pocket"],
      ];
}

export const COLOR_LABEL: Record<GarmentColor, string> = { "off-white": "Off-white", black: "Black" };

export type RackItem = { id: string; kind: GarmentKind; collection: GarmentCollection; color: GarmentColor; size: GarmentSize };

/** What hangs on the wall, left to right: tees on the top row, hoodies below. */
export const RACK: RackItem[][] = [
  [
    { id: "tee-1", kind: "tee", collection: "desktop", color: "off-white", size: "S" },
    { id: "tee-2", kind: "tee", collection: "arcade", color: "black", size: "M" },
    { id: "tee-3", kind: "tee", collection: "vinyl", color: "off-white", size: "L" },
    { id: "tee-4", kind: "tee", collection: "street", color: "black", size: "XL" },
  ],
  [
    { id: "hoodie-1", kind: "hoodie", collection: "desktop", color: "black", size: "S" },
    { id: "hoodie-2", kind: "hoodie", collection: "arcade", color: "off-white", size: "M" },
    { id: "hoodie-3", kind: "hoodie", collection: "vinyl", color: "black", size: "L" },
    { id: "hoodie-4", kind: "hoodie", collection: "street", color: "off-white", size: "XL" },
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
    startTurning(0, true);
    set({ item: id, shown, color: shown.color, size: shown.size });
  },
  close: () => set({ item: null }),
  setColor: (color) => set({ color }),
  setSize: (size) => set({ size }),
}));

// Screenshot / test aid, like `window.__checkout`: always in dev, `?debug=1` in production.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  Object.assign(window, { __garment: useGarmentViewer, __rackGarments: rackGarments });
