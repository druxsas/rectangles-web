import { useDeckViewer } from "@/stores/deckViewer";
import { useGarmentViewer } from "@/stores/garmentViewer";
import { usePartViewer } from "@/stores/partViewer";

/** What kind of piece floats in front of the camera: a complete, a garment or a part off its wall. */
export type StageKind = "deck" | "garment" | "part";

/** The piece on display now, if any. */
export function onDisplay(): StageKind | null {
  if (useDeckViewer.getState().art !== null) return "deck";
  if (useGarmentViewer.getState().item !== null) return "garment";
  return usePartViewer.getState().item !== null ? "part" : null;
}

/** Whether a piece is on display, for components. */
export function useOnDisplay() {
  const deck = useDeckViewer((s) => s.art !== null);
  const garment = useGarmentViewer((s) => s.item !== null);
  const part = usePartViewer((s) => s.item !== null);
  return deck || garment || part;
}
