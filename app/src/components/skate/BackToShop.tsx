import { useEffect } from "react";
import { COMPACT, SIDEWAYS } from "@/components/skate/displayControls";
import { backToShop } from "@/components/store/showroom";
import { useShowroom, type Choice } from "@/stores/showroom";

/** On a piece opened from its page in the store: the way back to it, with what is chosen now. */
export function BackToShop({ isOpen, choice, close }: { isOpen: boolean; choice: Choice; close: () => void }) {
  const from = useShowroom((s) => s.from);
  // Put back on the wall, the visitor is walking the shop again.
  useEffect(() => {
    if (!isOpen) return;
    return () => useShowroom.setState({ from: null, choice: null });
  }, [isOpen]);
  if (!isOpen || from !== choice.productId) return null;
  return (
    <button type="button" className="deck-back" data-cursor="hover" onClick={() => backToShop(choice, close)}>
      ← Back to shop
      <style>{`
.deck-back{position:absolute;z-index:1;top:24px;left:24px;height:40px;padding:0 18px;border-radius:20px;border:1.5px solid rgba(247,247,243,.6);background:rgba(12,13,15,.5);
  font-family:var(--font-sans),Inter,sans-serif;font-weight:600;font-size:14px;white-space:nowrap;transition:background 160ms ease,color 160ms ease}
.deck-back:hover{background:#f7f7f3;color:#101113}
@media ${COMPACT}{
  .deck-back{top:14px;left:14px}
  /* Upright phones: the title goes under it. By its padding, so that the piece is framed again (useDisplayFrame). */
  .deck-view:has(.deck-back) .deck-head{padding-top:42px}
}
@media ${SIDEWAYS}{.deck-view:has(.deck-back) .deck-head{padding-top:0}}
`}</style>
    </button>
  );
}
