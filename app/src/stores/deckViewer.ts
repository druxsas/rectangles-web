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
  "13-natural-maple": { title: "Natural Maple", blurb: "No paint, no print. Seven plies of maple and the grain they came with." },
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

/**
 * Custom setup: on display the visitor can take the complete apart
 * (`exploded`) and change the deck's graphic, the colour of its truck
 * baseplates, of its wheels and of its top (the face under the grip tape),
 * and have the grip tape marked at the nose or the tail. The first entry
 * of each list is what hangs on the wall.
 */
export type Finish = { id: string; label: string; color: string };
// The three lists share an order: the stock finish, then green, red and
// cobalt, then whatever only that part comes in.
export const TRUCK_FINISHES: Finish[] = [
  { id: "raw-silver", label: "Raw silver", color: "#ffffff" },
  { id: "green", label: "Green", color: "#2fbf4a" },
  { id: "red", label: "Red", color: "#e8201c" },
  { id: "cobalt", label: "Cobalt", color: "#6c9bff" },
  { id: "gold", label: "Gold", color: "#d9a944" },
];
export const WHEEL_COLORS: Finish[] = [
  { id: "ivory", label: "Ivory", color: "#ffffff" },
  { id: "neon-green", label: "Neon green", color: "#7dff2e" },
  { id: "red", label: "Red", color: "#e0100e" },
  { id: "cobalt", label: "Cobalt", color: "#2f6cff" },
];
/** The top of the deck, under the grip tape: bare wood, or stained a colour. */
export const DECK_TOPS: Finish[] = [
  { id: "natural", label: "Natural", color: "#ffffff" },
  { id: "green", label: "Green", color: "#2fbf4a" },
  { id: "red", label: "Red", color: "#d8221c" },
  { id: "cobalt", label: "Cobalt", color: "#2f6cff" },
  { id: "black", label: "Black", color: "#1f2023" },
  { id: "ivory", label: "Ivory", color: "#e6e0d2" },
];
/** Bare maple, as a flat colour (what a mark cut in the grip shows of a natural top). */
export const MAPLE = "#c9a26f";
/**
 * A mark on the grip tape: a strip cut out across it, behind the bolts of
 * the nose or of the tail, showing the top of the deck. Skaters use it to
 * tell the two ends apart at a glance.
 */
export const GRIP_MARKS = ["none", "nose", "tail"] as const;
export type GripMark = (typeof GRIP_MARKS)[number];
export const MARK_LABEL: Record<GripMark, string> = { none: "None", nose: "Nose", tail: "Tail" };
/** Swatch shown for each finish (the stock ones multiply the model's own textures by white). */
export const SWATCH: Record<string, string> = { "raw-silver": "#b9bcc0", ivory: "#ece8df", natural: MAPLE };

/** Everything the visitor can choose on a complete. */
export type Setup = { graphic: DeckArtName; trucks: Finish; wheels: Finish; top: Finish; mark: GripMark };

/** The cart variant: the graphic, plus whatever differs from the stock setup. */
export function setupVariant({ graphic, trucks, wheels, top, mark }: Setup, name = "") {
  const parts = [name.trim() ? `"${name.trim()}" · ${DECK_INFO[graphic].title}` : DECK_INFO[graphic].title];
  if (trucks !== TRUCK_FINISHES[0]) parts.push(`${trucks.label} trucks`);
  if (wheels !== WHEEL_COLORS[0]) parts.push(`${wheels.label} wheels`);
  if (top !== DECK_TOPS[0]) parts.push(`${top.label} top`);
  if (mark !== "none") parts.push(`${MARK_LABEL[mark]} mark`);
  return parts.join(" · ");
}

/** A setup the visitor saved for one of the wall's decks (kept in this browser). */
export type SavedSetup = { name: string; graphic: DeckArtName; trucks: string; wheels: string; top?: string; mark?: string };
const STORAGE = "rectangles:setups";
const finish = (list: Finish[], id: string) => list.find((f) => f.id === id) ?? list[0];
export const truckFinish = (id?: string) => finish(TRUCK_FINISHES, id ?? "");
export const wheelColor = (id?: string) => finish(WHEEL_COLORS, id ?? "");
export const deckTop = (id?: string) => finish(DECK_TOPS, id ?? "");
export const gripMark = (id?: string): GripMark => GRIP_MARKS.find((m) => m === id) ?? "none";
/** A saved setup, or the stock one for `art`, with its finishes looked up. */
export const setupOf = (art: DeckArtName, saved?: SavedSetup): Setup => ({
  graphic: saved?.graphic ?? art,
  trucks: truckFinish(saved?.trucks),
  wheels: wheelColor(saved?.wheels),
  top: deckTop(saved?.top),
  mark: gripMark(saved?.mark),
});
/** Whether `saved` is exactly `setup` under `name`. */
export const sameSetup = (saved: SavedSetup, setup: Setup, name: string) =>
  saved.name === name.trim() &&
  saved.graphic === setup.graphic &&
  saved.trucks === setup.trucks.id &&
  saved.wheels === setup.wheels.id &&
  deckTop(saved.top) === setup.top &&
  gripMark(saved.mark) === setup.mark;

type DeckViewerState = {
  /** Wall deck being looked at, or null while walking the shop. */
  art: DeckArtName | null;
  /** Last deck opened — keeps the sheet's content while it fades out. */
  shown: DeckArtName;
  /** Taken apart on display. */
  exploded: boolean;
  /** The setup chosen on display; back to stock each time a deck is opened. */
  graphic: DeckArtName;
  trucks: Finish;
  wheels: Finish;
  top: Finish;
  mark: GripMark;
  /** Name being typed for this setup. */
  name: string;
  /** Saved setups by the wall deck they replace: those decks hang on the wall as saved. */
  saved: Partial<Record<DeckArtName, SavedSetup>>;
  open: (art: DeckArtName) => void;
  close: () => void;
  setName: (name: string) => void;
  /** Keep the current setup, under its name, on the deck being looked at. */
  save: () => void;
  /** Back to the stock complete, forgetting the saved setup. */
  reset: () => void;
  /** Read the saved setups back (after mount: the server knows none). True if the page came from a shared setup link. */
  restore: () => boolean;
  setExploded: (exploded: boolean) => void;
  setGraphic: (graphic: DeckArtName) => void;
  setTrucks: (trucks: Finish) => void;
  setWheels: (wheels: Finish) => void;
  setTop: (top: Finish) => void;
  setMark: (mark: GripMark) => void;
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

/**
 * A saved setup as a link: `?setup=` carries the wall deck it belongs to and
 * the setup itself, so whoever opens the link sees that deck on the wall.
 */
export function shareUrl(art: DeckArtName, setup: SavedSetup) {
  const data = JSON.stringify([art, setup.graphic, setup.trucks, setup.wheels, setup.name, setup.top ?? "", setup.mark ?? ""]);
  const code = btoa(String.fromCharCode(...new TextEncoder().encode(data))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return `${window.location.origin}${window.location.pathname}?setup=${code}`;
}

/** The setup in the page's `?setup=` link, if it is a valid one. */
function sharedSetup(): [DeckArtName, SavedSetup] | null {
  try {
    const code = new URLSearchParams(window.location.search).get("setup");
    if (!code) return null;
    const bytes = Uint8Array.from(atob(code.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const [art, graphic, trucks, wheels, name, top, mark] = JSON.parse(new TextDecoder().decode(bytes)) as unknown[];
    const arts = Object.keys(DECK_INFO);
    if (typeof art !== "string" || typeof graphic !== "string" || !arts.includes(art) || !arts.includes(graphic)) return null;
    return [
      art as DeckArtName,
      {
        name: String(name ?? "").slice(0, 24),
        graphic: graphic as DeckArtName,
        trucks: truckFinish(String(trucks)).id,
        wheels: wheelColor(String(wheels)).id,
        top: deckTop(String(top)).id,
        mark: gripMark(String(mark)),
      },
    ];
  } catch {
    return null;
  }
}

function store(saved: DeckViewerState["saved"]) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(saved));
  } catch {
    // Private mode or a full disk: the setup still lasts for this visit.
  }
}

export const useDeckViewer = create<DeckViewerState>((set, get) => ({
  name: "",
  saved: {},
  setName: (name) => set({ name: name.slice(0, 24) }),
  save: () => {
    const { art, name, graphic, trucks, wheels, top, mark, saved } = get();
    if (!art) return;
    const next = { ...saved, [art]: { name: name.trim(), graphic, trucks: trucks.id, wheels: wheels.id, top: top.id, mark } };
    store(next);
    set({ saved: next, name: name.trim() });
  },
  reset: () => {
    const { art, saved } = get();
    if (!art) return;
    const next = { ...saved };
    delete next[art];
    store(next);
    set({ saved: next, name: "", ...setupOf(art) });
  },
  restore: () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE) ?? "{}") as DeckViewerState["saved"];
      // A shared link shows its setup on the wall for this visit, without replacing the visitor's own.
      const shared = sharedSetup();
      if (saved && typeof saved === "object") set({ saved: shared ? { ...saved, [shared[0]]: shared[1] } : saved });
      return shared !== null;
    } catch {
      // Unreadable: start from the stock wall.
    }
    return false;
  },
  art: null,
  shown: "01-classic-ivory",
  exploded: false,
  graphic: "01-classic-ivory",
  trucks: TRUCK_FINISHES[0],
  wheels: WHEEL_COLORS[0],
  top: DECK_TOPS[0],
  mark: "none",
  setTop: (top) => set({ top }),
  setMark: (mark) => set({ mark }),
  setExploded: (exploded) => set({ exploded }),
  setGraphic: (graphic) => set({ graphic }),
  setTrucks: (trucks) => set({ trucks }),
  setWheels: (wheels) => set({ wheels }),
  open: (art) => {
    deckSpin.yaw = START_YAW;
    deckSpin.pitch = 0;
    deckSpin.spin = 0;
    deckSpin.dragging = false;
    deckSpin.auto = true;
    // A deck saved earlier opens as saved.
    const mine = get().saved[art];
    set({
      art,
      shown: art,
      exploded: false,
      name: mine?.name ?? "",
      ...setupOf(art, mine),
    });
  },
  // The setup stays as chosen while the panel fades out; the deck hangs back as saved (or stock).
  close: () => set({ art: null, exploded: false }),
}));
