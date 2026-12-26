import { Quaternion, Vector3 } from "three";
import { GARMENT_FULL, GARMENT_SCALE, GARMENT_WIDTH, useGarmentViewer } from "@/stores/garmentViewer";
import { ZOOM } from "@/stores/deckViewer";
import type { StageKind } from "@/stores/onDisplay";
import { PART_OUT, PART_VIEW, usePartViewer } from "@/stores/partViewer";

export type { StageKind };

/**
 * Where a deck floats while it is being looked at, and the camera that
 * looks at it (WallDeck moves the deck, CameraRig the camera).
 *
 * The deck hangs dead centre with the shop still visible behind it; its
 * name sits above it and the price below (components/skate/DeckPanel), so
 * it takes about half the screen height. On phones and portrait screens
 * the panel says what room its title and controls leave (`displayFrame`), and
 * the camera stands and aims so the deck fills exactly that.
 */
export const DECK_SECONDS = 1.1;
export const DECK_FOV = 38;

const DECK = new Vector3(-4.55, 1.6, -2.0);

export const DECK_VIEW = {
  wide: { deck: DECK, cam: new Vector3(-2.29, 1.6, -2.0), look: new Vector3(-4.55, 1.6, -2.0) },
  tall: { deck: DECK, cam: new Vector3(-2.05, 1.52, -2.0), look: new Vector3(-4.55, 1.52, -2.0) },
};

/**
 * The free band of the screen between a panel's title and its controls, as
 * shares of the height from the top, and where the piece goes across the
 * width. Written by the panels (skate/displayControls `useDisplayFrame`);
 * `top` is null where the controls leave the piece clear anyway (desktop).
 */
type Frame = { top: number | null; bottom: number; x: number };
/** Both kinds of part are shown by the one panel (skate/PartPanel). */
const partFrame: Frame = { top: null, bottom: 1, x: 0.5 };
export const displayFrame: Record<StageKind, Frame> = {
  deck: { top: null, bottom: 1, x: 0.5 },
  garment: { top: null, bottom: 1, x: 0.5 },
  part: partFrame,
  music: partFrame,
};

const HALF_FOV = Math.tan((DECK_FOV / 2) * (Math.PI / 180));
const fitted = { deck: new Vector3(), cam: new Vector3(), look: new Vector3() };

/** The pose that fits `height` × `width` metres, at `at`, in the frame. `side`: the way the piece faces along x; `above`: how far its middle is over `at`. */
function fit(at: Vector3, frame: Frame, aspect: number, height: number, width: number, side: 1 | -1, above = 0) {
  const top = frame.top ?? 0;
  // Room across: the whole screen, or the piece's own half of it.
  const across = Math.min(frame.x, 1 - frame.x) * 2 * aspect;
  // Metres seen from top to bottom of the screen, at the piece.
  const seen = Math.max(height / Math.max(frame.bottom - top, 0.2), width / across);
  // Aim so that the middle of the band, not of the screen, falls on the piece.
  const y = at.y + above + ((top + frame.bottom) / 2 - 0.5) * seen;
  // Right on the screen is −z looking at the skate wall, +z at the apparel wall.
  const z = at.z - side * (0.5 - frame.x) * seen * aspect;
  fitted.deck.copy(at);
  fitted.cam.set(at.x + (side * seen) / 2 / HALF_FOV, y, z);
  fitted.look.set(at.x, y, z);
  return fitted;
}

/**
 * What the camera frames of the deck. `at` is the point it looks at, from the
 * middle of the deck and in its own axes (right, up, to the eye), so it stays
 * in view whichever way the deck is turned; `shift` moves the picture from
 * there, right and up; `height` is the room it is given, m.
 */
type Shot = { at: Vector3; shift: Vector3; height: number };
export const SHOTS: Record<"whole" | "trucks" | "wheels", Shot> = {
  // 0.82 m, its float, and a little air.
  whole: { at: new Vector3(), shift: new Vector3(), height: 0.86 },
  trucks: { at: new Vector3(0, 0, 0.035), shift: new Vector3(0.014, -0.043), height: 0.335 },
  // The upper truck's.
  wheels: { at: new Vector3(0, 0.19, 0.03), shift: new Vector3(), height: 0.36 },
};

/** The framing on screen now, on its way from shot to shot (moved by WallDeck's DeckStage). `zoom` is the visitor's, for garments too; `out`, 0–1, how far a record is out of its sleeve. */
export const framing = { at: new Vector3(), shift: new Vector3(), height: SHOTS.whole.height, turn: new Quaternion(), zoom: 1, out: 0 };

const aim = new Vector3();
function deckFitted(aspect: number, { at, shift, height }: Shot, zoom: number) {
  aim.copy(at).applyQuaternion(framing.turn).add(shift);
  aim.set(DECK.x + aim.z, DECK.y + aim.y, DECK.z - aim.x);
  const pose = fit(aim, displayFrame.deck, aspect, height / zoom, 0.3 / zoom, 1);
  pose.deck.copy(DECK);
  return pose;
}

export const deckView = (aspect: number, shot: Shot = framing, zoom = framing.zoom) =>
  displayFrame.deck.top === null ? (aspect < 1 ? DECK_VIEW.tall : DECK_VIEW.wide) : deckFitted(aspect, shot, zoom);

/**
 * The same display on the other side of the shop, for a garment taken off
 * the apparel wall (scenes/store/Apparel.tsx). A garment is as wide as it
 * is tall, so the camera stands further back — a good deal further on
 * portrait screens, where the width is what has to fit.
 */
const GARMENT = new Vector3(4.45, 1.56, 1.6);

export const GARMENT_VIEW = {
  wide: { deck: GARMENT, cam: new Vector3(2.05, 1.56, 1.6), look: new Vector3(4.45, 1.56, 1.6) },
  tall: { deck: GARMENT, cam: new Vector3(0.7, 1.5, 1.6), look: new Vector3(4.45, 1.5, 1.6) },
};

/** Air round a garment, as a share of its size. */
const GARMENT_AIR = 1.06;

export const garmentView = (aspect: number, zoom = framing.zoom) => {
  if (displayFrame.garment.top === null) return aspect < 1 ? GARMENT_VIEW.tall : GARMENT_VIEW.wide;
  const { kind, size } = useGarmentViewer.getState().shown;
  const scale = GARMENT_SCALE[size] * GARMENT_AIR;
  const room = scale / zoom;
  return fit(GARMENT, displayFrame.garment, aspect, GARMENT_FULL.height * room, GARMENT_WIDTH[kind] * room, -1, GARMENT_FULL.above * scale);
};

/** The parts panel's frame (scenes/store/SkateParts): where its middle is, and its size, m. The print inside is 1.16 × 1.96 (Images/Skate_Arts, 1740 × 2940 px). */
export const PARTS = { z: 0.38, y: 1.82, width: 1.3, height: 2.1 };

/** The music panel's frame, on the opposite wall (scenes/store/MusicParts). */
export const MUSIC = { z: -2.15, y: 1.75, width: 1.3, height: 1.32 };

/** In front of the parts panel. The parts go from a deck to a set of wheels: the camera comes as close as each needs. */
const PART = new Vector3(-4.55, 1.6, PARTS.z);
const RECORD = new Vector3(4.55, 1.6, MUSIC.z);
const partView = (kind: StageKind, aspect: number, zoom = framing.zoom, out = framing.out) => {
  const { shown } = usePartViewer.getState();
  const whole = PART_VIEW[shown];
  const apart = PART_OUT[shown] ?? whole;
  const height = whole.height + (apart.height - whole.height) * out;
  const width = whole.width + (apart.width - whole.width) * out;
  return fit(kind === "music" ? RECORD : PART, displayFrame.part, aspect, height / zoom, width / zoom, sideOf(kind));
};

/** The way a piece faces along x: the skate wall and the parts panel look toward +x, the apparel wall and the music panel toward −x. */
export const sideOf = (kind: StageKind) => (kind === "garment" || kind === "music" ? -1 : 1);

/** How far a piece on display bobs up and down, m: less for a small one, seen from closer. */
export const floatOf = (kind: StageKind) => 0.012 * (kind === "part" || kind === "music" ? PART_VIEW[usePartViewer.getState().shown].height / SHOTS.whole.height : 1);

/** Pose of whichever display is up: `deck` is where the piece floats. */
export const stageView = (kind: StageKind, aspect: number) => (kind === "garment" ? garmentView(aspect) : kind === "deck" ? deckView(aspect) : partView(kind, aspect));

/** The widest a display gets: whole, and zoomed all the way out. The picture behind the piece is taken from here. */
export const widestView = (kind: StageKind, aspect: number) => (kind === "garment" ? garmentView(aspect, ZOOM.min) : kind === "deck" ? deckView(aspect, SHOTS.whole, ZOOM.min) : partView(kind, aspect, ZOOM.min, 1));
