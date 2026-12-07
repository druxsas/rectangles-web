import { Vector3 } from "three";

/**
 * Where a deck floats while it is being looked at, and the camera that
 * looks at it (WallDeck moves the deck, CameraRig the camera).
 *
 * The deck hangs dead centre with the shop still visible behind it; its
 * name sits above it and the price below (components/skate/DeckPanel), so
 * it takes about half the screen height. On portrait screens the camera
 * stands a little further back and aims slightly below the deck, which
 * leaves more room for the controls at the bottom.
 */
export const DECK_SECONDS = 1.1;
export const DECK_FOV = 38;

const DECK = new Vector3(-4.55, 1.6, -2.0);

export const DECK_VIEW = {
  wide: { deck: DECK, cam: new Vector3(-2.29, 1.6, -2.0), look: new Vector3(-4.55, 1.6, -2.0) },
  tall: { deck: DECK, cam: new Vector3(-2.05, 1.52, -2.0), look: new Vector3(-4.55, 1.52, -2.0) },
};

export const deckView = (aspect: number) => (aspect < 1 ? DECK_VIEW.tall : DECK_VIEW.wide);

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

export const garmentView = (aspect: number) => (aspect < 1 ? GARMENT_VIEW.tall : GARMENT_VIEW.wide);

export type StageKind = "deck" | "garment";

/** Pose of whichever display is up: `deck` is where the piece floats. */
export const stageView = (kind: StageKind, aspect: number) => (kind === "garment" ? garmentView(aspect) : deckView(aspect));
