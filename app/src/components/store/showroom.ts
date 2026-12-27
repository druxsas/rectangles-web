import { walkTo } from "@/components/skate/displayControls";
import { useCheckout } from "@/stores/checkout";
import { COMPLETE_ID, setupOf, useDeckViewer } from "@/stores/deckViewer";
import { garmentProduct, RACK, useGarmentViewer, type GarmentColor, type GarmentSize } from "@/stores/garmentViewer";
import { isMusic, MUSIC_IDS, PART_FINISHES, PART_IDS, usePartViewer, type PartId } from "@/stores/partViewer";
import { useShowroom, type Choice } from "@/stores/showroom";

/**
 * From a product's page to the same thing in the 3D shop, and back: the
 * camera leaves the iMac, walks to where it hangs and takes it down, as it
 * was chosen on the page. "Back to shop" (components/skate/BackToShop)
 * returns to that page with what was chosen in 3D.
 */

/** The deck of the skate wall a custom setup is put on. */
const STAND_IN = "01-classic-ivory";
/** Time to back away from the iMac before setting off, ms. */
const BACK_AWAY_MS = 450;

const garmentOf = (productId: string) => RACK.flat().find((g) => garmentProduct(g.collection, g.kind) === productId);
const isPart = (id: string): id is PartId => (PART_IDS as readonly string[]).includes(id) || (MUSIC_IDS as readonly string[]).includes(id);

/** The stop of the walk where a product can be taken in hand; null when it is not on the shop floor. */
export function stopIn3D(productId: string) {
  if (productId === COMPLETE_ID) return "skate";
  if (isPart(productId)) return isMusic(productId) ? "music" : "skate";
  return garmentOf(productId) ? "apparel" : null;
}

function take({ productId, color, size, setup }: Choice) {
  const garment = garmentOf(productId);
  if (garment) {
    const viewer = useGarmentViewer.getState();
    viewer.open(garment.id);
    if (color) viewer.setColor(color as GarmentColor);
    if (size) viewer.setSize(size as GarmentSize);
  } else if (isPart(productId)) {
    usePartViewer.getState().open(productId);
    const finish = PART_FINISHES[productId]?.find((f) => f.id === color);
    if (finish) usePartViewer.getState().setFinish(finish);
  } else {
    useDeckViewer.getState().open(STAND_IN);
    if (setup) useDeckViewer.setState({ ...setupOf(setup.graphic, setup), name: setup.name });
  }
}

export function seeIn3D(choice: Choice) {
  const stop = stopIn3D(choice.productId);
  if (!stop) return;
  useCheckout.getState().close();
  walkTo(
    stop,
    () => {
      useShowroom.setState({ from: choice.productId, choice });
      take(choice);
    },
    BACK_AWAY_MS,
  );
}

/** Puts the piece back (`close`) and returns to its page. */
export function backToShop(choice: Choice, close: () => void) {
  close();
  // After the view has closed, which forgets the trip.
  window.setTimeout(() => useShowroom.setState({ from: null, choice }));
  walkTo("shop", () => useCheckout.getState().open());
}
