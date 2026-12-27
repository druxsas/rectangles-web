import { Matrix4, Quaternion, Vector3 } from "three";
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
/**
 * Ivory is the stock wheel; the rest are the trucks' colours, so both can
 * match. The metal darkens its blue, the urethane does not: the wheels take a
 * deeper one to look the same. Ivory is well under white: under the shop's
 * lamps anything lighter glows (canvas/PostProcessing).
 */
export const WHEEL_COLORS: Finish[] = [{ id: "ivory", label: "Ivory", color: "#bdb7a8" }, ...TRUCK_FINISHES.slice(1).map((f) => (f.id === "cobalt" ? { ...f, color: "#3f6fd6" } : f))];
/** The top of the deck, under the grip tape: bare wood, or stained a colour. */
export const DECK_TOPS: Finish[] = [
  { id: "natural", label: "Natural", color: "#ffffff" },
  { id: "green", label: "Green", color: "#2fbf4a" },
  { id: "red", label: "Red", color: "#d8221c" },
  { id: "cobalt", label: "Cobalt", color: "#2f6cff" },
  { id: "black", label: "Black", color: "#1f2023" },
  { id: "ivory", label: "Ivory", color: "#e6e0d2" },
];
/** Bare maple, as a flat colour (the swatch of a natural top). */
export const MAPLE = "#c9a26f";
/**
 * The grip tape: plain black, or marked at one end, which skaters use to tell
 * the two apart at a glance. The mark is a strip cut out across it, behind
 * the bolts, showing the top of the deck; or the shop's frame, as on the
 * grip sold by itself.
 */
export const GRIP_MARKS = ["none", "tail", "nose", "logo-tail", "logo-nose"] as const;
export type GripMark = (typeof GRIP_MARKS)[number];
export const MARK_LABEL: Record<GripMark, string> = { none: "Plain", tail: "Tail cut", nose: "Nose cut", "logo-tail": "Tail logo", "logo-nose": "Nose logo" };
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
  if (mark !== "none") parts.push(MARK_LABEL[mark]);
  return parts.join(" · ");
}

/** The bare deck in every graphic, sold by itself (stores/partViewer.ts); the colour is the ground it is printed on. The first is the stock one. */
const DECK_GROUND: Record<DeckArtName, string> = {
  "02-classic-outline": "#1b1a19",
  "11-sticker-composition": "#dcd6c8",
  "13-natural-maple": "#c79a63",
  "09-editorial-type": "#dcd6c8",
  "01-classic-ivory": "#22201e",
  "03-inverted-paper": "#e2dccf",
  "04-offset-label": "#1b1a19",
  "05-repeat-type": "#e2dccf",
  "06-nested-frames": "#1b1a19",
  "07-split-field": "#8b867d",
  "08-blue-label": "#e2dccf",
  "10-archive-stripes": "#1b1a19",
  "12-halftone-concrete": "#77736c",
};
export const DECK_MODELS: (Finish & { id: DeckArtName })[] = (Object.keys(DECK_GROUND) as DeckArtName[]).map((id) => ({ id, label: DECK_INFO[id].title, color: DECK_GROUND[id] }));

/** A setup the visitor saved for one of the wall's decks (kept in this browser). */
export type SavedSetup = { name: string; graphic: DeckArtName; trucks: string; wheels: string; top?: string; mark?: string };
const STORAGE = "rectangles:setups";
const finish = (list: Finish[], id: string) => list.find((f) => f.id === id) ?? list[0];
export const truckFinish = (id?: string) => finish(TRUCK_FINISHES, id ?? "");
/** Setups saved before the wheels took the trucks' colours may still say neon green. */
export const wheelColor = (id?: string) => finish(WHEEL_COLORS, id === "neon-green" ? "green" : (id ?? ""));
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
/** A setup as it is kept, and as it goes into the cart. */
export const toSaved = ({ graphic, trucks, wheels, top, mark }: Setup, name = ""): SavedSetup => ({ name: name.trim(), graphic, trucks: trucks.id, wheels: wheels.id, top: top.id, mark });

/** Built by the visitor: named, or with a part that is not the stock one. A graphic alone is just another deck of the wall. */
const isCustom = (s: SavedSetup) => s.name !== "" || setupVariant(setupOf(s.graphic, s)) !== DECK_INFO[s.graphic].title;

/** What the online store's pictures of a setup show (scripts/build-store-shots.mjs). */
export type SetupView = "graphic" | "grip" | "apart";
/** Those pictures, to be laid one over the other: the backdrop, then the deck, the trucks and the wheels. */
export function setupLayers({ graphic, trucks, wheels, top, mark }: Setup, view: SetupView = "graphic") {
  // A cut in the grip is all that shows of the top, unless the grip is off.
  const cut = mark === "tail" || mark === "nose";
  const deck = view === "graphic" ? graphic : view === "grip" && !cut ? `natural-${mark}` : `${top.id}-${mark}`;
  return ["backdrop.jpg", ...[["deck", deck], ["trucks", trucks.id], ["wheels", wheels.id]].map(([layer, id]) => `${view}/${layer}/${id}.webp`)].map((file) => `/shop/setup/${file}`);
}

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
  /** Only the grip tape is lifted off, to show the top of the deck and the cut in the grip (the Top and Grip tabs). */
  gripOff: boolean;
  setGripOff: (gripOff: boolean) => void;
  /** What the camera is close to (the Trucks and Wheels tabs). */
  closeUp: CloseUp | null;
  setCloseUp: (closeUp: CloseUp | null) => void;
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
  /** The custom setup last put in the cart, until another one is saved. */
  picked: SavedSetup | null;
  /** A complete goes into the cart: if the visitor built it, the online store shows it as theirs. */
  pick: (setup: SavedSetup) => void;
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
 * The visitor's turn of the piece on display, written by the drag surface
 * (skate/displayControls) and read every frame (WallDeck). Until the visitor
 * first touches it (`auto`) the piece turns slowly by itself, like a product
 * on a display stand.
 *
 * A deck turns freely, any way round. A garment hangs: it only turns left and
 * right, about its hanger (`hanging`). `q` is in the view's axes (x to the
 * right, y up, z to the eye).
 */
export const deckSpin = {
  q: new Quaternion(),
  /** Speed kept after the drag is released, rad/s: across and up-down. */
  spin: 0,
  spinX: 0,
  dragging: false,
  /** Stays upright: turning up or down does nothing. */
  hanging: false,
  auto: true,
  /** Where the piece is turning to by itself, to show a part or stand upright, or null. A drag takes over. */
  goal: null as Quaternion | null,
  /** An arrow of the turn pad is being held: the way it turns (skate/TurnPad). */
  push: null as { across: number; down: number } | null,
};

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const step = new Quaternion();

/** Turns the piece as seen: `across` about the vertical of the view, `down` about its horizontal, whatever way round it is. */
export function rollDeck(across: number, down: number) {
  deckSpin.q.premultiply(step.setFromAxisAngle(Y, across));
  if (!deckSpin.hanging) deckSpin.q.premultiply(step.setFromAxisAngle(X, down));
  deckSpin.q.normalize();
}

/**
 * The visitor's zoom on the piece on display. At 1 every view has its own
 * framing; once changed it stays as it is from view to view, and only the
 * view changes (scenes/store/WallDeck `DeckStage`).
 */
type ZoomState = { zoom: number; by: (factor: number) => void; reset: () => void };
export const ZOOM = { min: 0.75, max: 2.4 };
export const useZoom = create<ZoomState>((set) => ({
  zoom: 1,
  by: (factor) => set((s) => {
      const zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, s.zoom * factor));
      // Steps back from either end do not land on 1 exactly.
      return { zoom: Math.abs(zoom - 1) < 0.07 ? 1 : zoom };
    }),
  reset: () => set({ zoom: 1 }),
}));

/** A piece has just come off its wall: upright, turned by `yaw`, on its slow turn. */
export function startTurning(yaw: number, hanging = false) {
  deckSpin.q.setFromAxisAngle(Y, yaw);
  useZoom.getState().reset();
  Object.assign(deckSpin, { hanging, spin: 0, spinX: 0, dragging: false, auto: true, goal: null, push: null });
}

/** One step of the turn pad, radians. */
const NUDGE = Math.PI / 12;
export function nudgeDeck(across: number, down: number) {
  deckSpin.auto = false;
  deckSpin.goal = null;
  deckSpin.spin = deckSpin.spinX = 0;
  rollDeck(across * NUDGE, down * NUDGE);
}

/** The parts a visitor can change, and how the board stands to show each (upright: 0 is the graphic to the camera, π the grip). */
export type DeckTab = "graphic" | "trucks" | "wheels" | "top" | "grip";
export type CloseUp = "trucks" | "wheels";
const upright = (yaw: number) => new Quaternion().setFromAxisAngle(Y, yaw);
const SHOW: Record<DeckTab, Quaternion> = {
  graphic: upright(0.3),
  // From underneath, lying away from the camera: one truck close, the other behind it.
  trucks: new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3(0.5652, 0.7790, 0.2715), new Vector3(-0.1068, 0.3955, -0.9123), new Vector3(-0.8180, 0.4866, 0.3067)),
  ).normalize(),
  wheels: upright(0.85),
  // With the grip lifted off: between it and the wood, from one side and from the other.
  top: upright(Math.PI - 1),
  grip: upright(Math.PI + 0.8),
};

/** Turns the deck, the short way round, to stand with `part` in view. */
export const showPart = (part: DeckTab) => turnTo(SHOW[part]);

/** Turns the piece, the short way round, to stand upright with `yaw` to the camera (0: its front). */
export const standUp = (yaw: number) => turnTo(upright(yaw));

function turnTo(goal: Quaternion) {
  deckSpin.goal = goal.clone();
  deckSpin.spin = 0;
  deckSpin.spinX = 0;
  deckSpin.auto = false;
}

/**
 * A saved setup as a link: `/s/<code>` carries the wall deck it belongs to and
 * the setup itself. That page (app/s/[code]) gives social networks the picture
 * of the board and sends people on to the store with `?setup=<code>`, where
 * they see that deck on the wall.
 */
export function shareUrl(art: DeckArtName, setup: SavedSetup) {
  const data = JSON.stringify([art, setup.graphic, setup.trucks, setup.wheels, setup.name, setup.top ?? "", setup.mark ?? ""]);
  const code = btoa(String.fromCharCode(...new TextEncoder().encode(data))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return `${window.location.origin}/s/${code}`;
}

/** The wall deck and setup in a link's code, if it is a valid one. */
export function readSetup(code: string | null): [DeckArtName, SavedSetup] | null {
  try {
    if (!code || code.length > 600) return null;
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
  picked: null,
  pick: (setup) => isCustom(setup) && set({ picked: setup }),
  setName: (name) => set({ name: name.slice(0, 24) }),
  save: () => {
    const { art, name, graphic, trucks, wheels, top, mark, saved } = get();
    if (!art) return;
    // Last in the list: the newest is the one the online store shows.
    const next = { ...saved };
    delete next[art];
    next[art] = toSaved({ graphic, trucks, wheels, top, mark }, name);
    store(next);
    set({ saved: next, name: name.trim(), picked: null });
  },
  reset: () => {
    const { art, saved } = get();
    if (!art) return;
    const next = { ...saved };
    delete next[art];
    store(next);
    set({ saved: next, name: "", picked: null, ...setupOf(art) });
  },
  restore: () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE) ?? "{}") as DeckViewerState["saved"];
      // A shared link shows its setup on the wall for this visit, without replacing the visitor's own.
      const shared = readSetup(new URLSearchParams(window.location.search).get("setup"));
      if (saved && typeof saved === "object") {
        if (shared) delete saved[shared[0]];
        set({ saved: shared ? { ...saved, [shared[0]]: shared[1] } : saved });
      }
      return shared !== null;
    } catch {
      // Unreadable: start from the stock wall.
    }
    return false;
  },
  art: null,
  shown: "01-classic-ivory",
  exploded: false,
  gripOff: false,
  setGripOff: (gripOff) => set({ gripOff }),
  closeUp: null,
  setCloseUp: (closeUp) => set({ closeUp }),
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
    startTurning(START_YAW);
    // A deck saved earlier opens as saved.
    const mine = get().saved[art];
    set({
      art,
      shown: art,
      exploded: false,
      gripOff: false,
      closeUp: null,
      name: mine?.name ?? "",
      ...setupOf(art, mine),
    });
  },
  // The setup stays as chosen while the panel fades out; the deck hangs back as saved (or stock).
  close: () => set({ art: null, exploded: false, gripOff: false, closeUp: null }),
}));

/** The setup the online store shows as the visitor's own: the one last put in the cart, or last saved. */
export const mySetup = (s: Pick<DeckViewerState, "picked" | "saved">): SavedSetup | undefined => s.picked ?? Object.values(s.saved).at(-1);

// Screenshot / test aid, like `window.__checkout`: always in dev, `?debug=1` in production.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  Object.assign(window, {
    __deck: useDeckViewer,
    __deckSpin: deckSpin,
    __deckChoices: { graphics: Object.keys(DECK_INFO), trucks: TRUCK_FINISHES.map((f) => f.id), wheels: WHEEL_COLORS.map((f) => f.id), tops: DECK_TOPS.map((f) => f.id), marks: GRIP_MARKS },
  });
