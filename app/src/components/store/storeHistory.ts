import { create } from "zustand";
import type { Kind } from "@/components/store/search";
import { useCheckout, type Collection } from "@/stores/checkout";
import { useShowroom } from "@/stores/showroom";

/** What the store's home shows: everything, one of the collections, or a kind of product chosen in the search. */
export const useStoreFilter = create<{
  value: Collection | "all";
  /** A kind of product chosen in the search, instead of a collection. */
  kind: Kind | null;
  /** Past the shop window: a collection or a kind was asked for, so the products come first and the hero is gone until the logo or "Shop". */
  browsing: boolean;
  set: (v: Collection | "all", browsing?: boolean) => void;
  showKind: (kind: Kind) => void;
}>((set) => ({
  value: "all",
  kind: null,
  browsing: false,
  set: (value, browsing = value !== "all") => set({ value, kind: null, browsing }),
  showKind: (kind) => set({ value: "all", kind, browsing: true }),
}));

/**
 * The way back inside the store. The page has no addresses of its own, so
 * each place left behind is kept here, with how far down it was read, and
 * "Go back" returns to the last one, wherever that was.
 */
export type Place = Pick<ReturnType<typeof useCheckout.getState>, "screen" | "selectedId"> & Pick<ReturnType<typeof useStoreFilter.getState>, "value" | "kind" | "browsing"> & { top: number };

const root = () => document.querySelector("[data-store-root]");

const now = (): Place => {
  const { screen, selectedId } = useCheckout.getState();
  const { value, kind, browsing } = useStoreFilter.getState();
  return { screen, selectedId, value, kind, browsing, top: 0 };
};
/** What tells one page from another: the filter only counts at home, and the product only on its own page. */
const nameOf = (p: Place) => (p.screen === "home" ? `home:${p.kind?.id ?? p.value}:${p.browsing}` : p.screen === "product" ? `product:${p.selectedId}` : p.screen);

const MOST = 40;
const past: Place[] = [];
let here = now();
let returning = false;
let landing = 0;

/** The page asked for. The one on show follows it, once it has made its way out (StorePage). */
export const usePlace = create<{ name: string; place: Place }>(() => ({ name: nameOf(here), place: here }));

function moved() {
  const next = now();
  const name = nameOf(next);
  if (name !== nameOf(here)) {
    // Once an order is placed there is no going back into its checkout, nor to its thanks.
    if (next.screen === "confirmed") past.length = 0;
    else if (!returning && here.screen !== "confirmed") past.push({ ...here, top: root()?.scrollTop ?? 0 });
    if (past.length > MOST) past.shift();
    if (!returning) landing = 0;
  }
  here = next;
  // What was chosen on a trip to the 3D shop is for the page it was made from.
  if (usePlace.getState().name !== name && useShowroom.getState().choice) useShowroom.setState({ choice: null });
  if (usePlace.getState().name !== name) usePlace.setState({ name, place: next });
}
if (typeof window !== "undefined") {
  useCheckout.subscribe(moved);
  useStoreFilter.subscribe(moved);
}

/** To a collection's products, or with "all" to the store's home. */
export function goToCollection(f: Collection | "all") {
  const from = usePlace.getState().name;
  useStoreFilter.getState().set(f);
  useCheckout.getState().goTo("home");
  // Already there: back up to its top.
  if (usePlace.getState().name === from) root()?.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

/** To the page before this one; to the store's home when this is the first. */
export function goBack() {
  const to = past.pop();
  if (!to) return goToCollection("all");
  returning = true;
  landing = to.top;
  useStoreFilter.setState({ value: to.value, kind: to.kind, browsing: to.browsing });
  useCheckout.setState({ screen: to.screen, selectedId: to.selectedId });
  returning = false;
}

/** How far down the page now on show has to start: where it was left, when coming back to it. */
export function takeLanding() {
  const top = landing;
  landing = 0;
  return top;
}
