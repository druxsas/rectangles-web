import "@/canvas/retryDownloads";
import type { ReactNode } from "react";

/**
 * Everything the store needs before it can be built, asked for as the page
 * opens. React starts the whole store over each time one of its pieces has
 * to wait for a file: with the pieces waiting in turns, a phone built it
 * more than thirty times, stuck at 85%. So nothing is built until all of it
 * is here (<Downloaded>), and then once.
 *
 * Each entry reads its file the way its component does: it returns, or
 * throws the promise React waits on.
 */
const wanted = new Map<string, () => unknown>();

/** Have `read` answered before the store is built. A new piece with a file of its own calls this (useTexture.preload does). */
export function want(key: string, read: () => unknown) {
  wanted.set(key, read);
}

/** Its children, once every file wanted is here. One wait for all of them. */
export function Downloaded({ children }: { children: ReactNode }) {
  const waits: PromiseLike<unknown>[] = [];
  for (const read of wanted.values()) {
    try {
      read();
    } catch (thrown) {
      // A file that failed for good is an error, not a wait: it goes up.
      if (typeof (thrown as PromiseLike<unknown> | null)?.then !== "function") throw thrown;
      waits.push(thrown as PromiseLike<unknown>);
    }
  }
  if (waits.length > 0) throw Promise.all(waits);
  return children;
}
