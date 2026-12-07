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
