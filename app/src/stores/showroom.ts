import { create } from "zustand";
import type { SavedSetup } from "@/stores/deckViewer";

/** What was chosen of a product, carried between its page in the store and its 3D view. */
export type Choice = { productId: string; color?: string; size?: string; setup?: SavedSetup };

/**
 * The trips between a product's page and the same thing in the 3D shop
 * (components/store/showroom.ts).
 */
export const useShowroom = create<{
  /** The product whose page the visitor came from: its 3D view then offers the way back. */
  from: string | null;
  choice: Choice | null;
}>(() => ({ from: null, choice: null }));

/** What was chosen of this product on the last trip, if it was this one. */
export const choiceOf = (productId: string) => {
  const { choice } = useShowroom.getState();
  return choice?.productId === productId ? choice : null;
};
