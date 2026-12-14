/**
 * How the purchase bag is drawn on screen, for the receipt that comes out
 * of it and goes back into it (components/store/ReceiptPanel). The bag
 * (scenes/store/PurchaseBag) answers from its own geometry, so the receipt
 * is hidden exactly where the bag's front and its front handle cover it,
 * at whatever angle the bag is carried.
 *
 * All points are CSS pixels from the top left of the view.
 */
export type Point = [number, number];

export type BagOutline = {
  /** The two ends of the opening, left then right: the receipt lies along this line. */
  rim: [Point, Point];
  /** The front of the bag, as a closed convex outline: what hides the part of the receipt still inside. */
  front: Point[];
  /** The handle on the visitor's side, as a closed outline: the receipt passes behind it. */
  handle: Point[];
};

export const bagAnchor: {
  /** Set by the bag while it is mounted. Null answer: the bag is out of sight (put away for a close-up, off screen, or on a counter the visitor is not at). */
  measure: (() => BagOutline | null) | null;
} = { measure: null };
