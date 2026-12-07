import { create } from "zustand";
import type { DeckArtName } from "@/scenes/store/DeckArt";

/**
 * "Looking at a deck": clicking a complete on the skate wall lifts it off
 * the wall to float in front of the camera, turning slowly until the
 * visitor drags it, with its name, what it is made of, the price and "Add
 * to cart" laid over the scene (components/skate/DeckPanel). Every wall deck is the shop's complete
 * (`COMPLETE_ID` in stores/checkout.ts) with a different graphic, so it goes
 * into the cart as that product with the graphic as its variant.
 */

export const COMPLETE_ID = "complete-01";

export const DECK_INFO: Record<DeckArtName, { title: string; blurb: string }> = {
  "01-classic-ivory": { title: "Classic Ivory", blurb: "The wordmark in an ivory block on worn black. The one that started the wall." },
  "02-classic-outline": { title: "Classic Outline", blurb: "An ivory outline around the wordmark, signed off with a cobalt tab." },
  "03-inverted-paper": { title: "Inverted Paper", blurb: "Paper-white deck, black label. The classic, inverted." },
  "04-offset-label": { title: "Offset Label", blurb: "The ivory label set off-centre and anchored by a cobalt bar." },
  "05-repeat-type": { title: "Repeat Type", blurb: "Four staggered wordmarks on paper white." },
  "06-nested-frames": { title: "Nested Frames", blurb: "Frames inside frames, closing in on the name." },
  "07-split-field": { title: "Split Field", blurb: "Half paper, half black, with the label sitting on the seam." },
  "08-blue-label": { title: "Blue Label", blurb: "Black label on white, tagged R / 08 in cobalt." },
  "09-editorial-type": { title: "Editorial Type", blurb: "Make it yours. Set in the shop's poster type." },
  "10-archive-stripes": { title: "Archive Stripes", blurb: "The wordmark between two rules, tagged R / 10 from the archive." },
  "11-sticker-composition": { title: "Sticker Composition", blurb: "Collect. Ride. Repeat. A deck dressed in the shop's stickers." },
  "12-halftone-concrete": { title: "Halftone Concrete", blurb: "The ivory label over a halftone print of the shop's concrete." },
};

/** What every complete on the wall is built from. */
export const DECK_SPECS: [label: string, value: string][] = [
  ["Deck", '8.25" × 32" · 7-ply maple'],
  ["Concave", "Medium"],
  ["Grip tape", "Classic black"],
  ["Trucks", "Raw silver · pair"],
  ["Wheels", "Ivory 53 mm · set of 4"],
  ["Bearings", "Set of 8"],
  ["Hardware", "Complete set"],
];

type DeckViewerState = {
  /** Deck being looked at, or null while walking the shop. */
  art: DeckArtName | null;
  /** Last deck opened — keeps the sheet's content while it fades out. */
  shown: DeckArtName;
  open: (art: DeckArtName) => void;
  close: () => void;
};

/** Angle the deck turns to when it comes off the wall (a three-quarter view). */
const START_YAW = 0.5;

/**
 * The visitor's turn of the deck, written by the drag surface (DeckPanel)
 * and read every frame by the deck (WallDeck): radians about the deck's
 * long axis (`yaw`) and its tilt toward the camera (`pitch`); `spin` is the
 * yaw speed it keeps after the drag is released. Until the visitor first
 * touches it (`auto`) the deck turns slowly by itself, like a product on a
 * display stand.
 */
export const deckSpin = { yaw: START_YAW, pitch: 0, spin: 0, dragging: false, auto: true };

export const useDeckViewer = create<DeckViewerState>((set) => ({
  art: null,
  shown: "01-classic-ivory",
  open: (art) => {
    deckSpin.yaw = START_YAW;
    deckSpin.pitch = 0;
    deckSpin.spin = 0;
    deckSpin.dragging = false;
    deckSpin.auto = true;
    set({ art, shown: art });
  },
  close: () => set({ art: null }),
}));
