import { useDeckViewer } from "@/stores/deckViewer";
import { useGarmentViewer } from "@/stores/garmentViewer";
import { isMusic, usePartViewer } from "@/stores/partViewer";

/** What kind of piece floats in front of the camera: a complete, a garment, a skate part, or a record or its gear. */
export type StageKind = "deck" | "garment" | "part" | "music";

/** The piece on display now, if any. */
export function onDisplay(): StageKind | null {
  if (useDeckViewer.getState().art !== null) return "deck";
  if (useGarmentViewer.getState().item !== null) return "garment";
  const { item } = usePartViewer.getState();
  return item === null ? null : isMusic(item) ? "music" : "part";
}

/** Whether a piece is on display, for components. */
export function useOnDisplay() {
  const deck = useDeckViewer((s) => s.art !== null);
  const garment = useGarmentViewer((s) => s.item !== null);
  const part = usePartViewer((s) => s.item !== null);
  return deck || garment || part;
}
