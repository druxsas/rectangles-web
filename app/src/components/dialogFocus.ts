import { useEffect, type RefObject } from "react";

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex]:not([tabindex='-1'])";

/**
 * Keyboard focus for a panel laid over the scene: goes into it as it opens
 * (to the panel itself, which needs `tabIndex={-1}`, so no key pressed next
 * works a button by accident) and back to where it was as it closes.
 * `trap` keeps Tab going round inside, for panels that leave the page
 * behind them within reach.
 */
export function useDialogFocus(root: RefObject<HTMLElement | null>, isOpen: boolean, trap = false) {
  useEffect(() => {
    const el = root.current;
    if (!isOpen || !el) return;
    const before = document.activeElement as HTMLElement | null;
    // A field that takes the focus by itself keeps it.
    if (!el.contains(before)) el.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const stops = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((s) => s.tabIndex >= 0 && s.getClientRects().length > 0);
      if (stops.length === 0) return;
      const at = document.activeElement;
      const [first, last] = [stops[0], stops[stops.length - 1]];
      if (e.shiftKey ? at === first || at === el : at === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    if (trap) el.addEventListener("keydown", onKey);

    return () => {
      el.removeEventListener("keydown", onKey);
      // Only if nothing else has taken it in the meantime.
      const now = document.activeElement;
      if (now && now !== document.body && !el.contains(now)) return;
      if (before && before !== document.body && before.isConnected && !el.contains(before)) before.focus({ preventScroll: true });
    };
  }, [root, isOpen, trap]);
}
