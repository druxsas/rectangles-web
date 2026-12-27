import { useGLTF } from "@react-three/drei";
import { DefaultLoadingManager, FileLoader, ImageLoader } from "three";
import { assetUrl, phoneUrl } from "@/canvas/assetUrl";
import { detectTier } from "@/canvas/quality";

/**
 * Every model, texture and SVG of the store is downloaded by one of these two
 * three.js loaders (useGLTF, useTexture and useLoader all end up here). They
 * try once, and one lost file took the whole page down with it: on a phone
 * with a weak signal, that is a matter of time. Here a failed download is
 * asked for again before anyone hears about it.
 *
 * It also says where from: versioned addresses the browser can keep and, on
 * phones, smaller pictures (canvas/assetUrl.ts), and the Draco decoder from this site instead of
 * Google's servers (public/draco, copied from three/examples/jsm/libs/draco/gltf:
 * copy it again when three is updated).
 *
 * Imported for its side effect by every module that downloads something. Not
 * just once at the top of the scene: downloads start as those modules load,
 * and the bundler can run them before the scene's own imports.
 */

/** Wait before each new attempt, ms. After the last one, the error goes through. */
const DELAYS = [500, 1500, 4000];

/** Not worth repeating: cancelled on purpose, or the server says the file is not there. */
function isFinal(error: unknown) {
  const { name, response } = (error ?? {}) as { name?: string; response?: Response };
  if (name === "AbortError") return true;
  const status = response?.status ?? 0;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** After `ms`, or once back online if there is no connection at all. */
function later(ms: number, run: () => void) {
  window.setTimeout(() => {
    if (navigator.onLine) run();
    else window.addEventListener("online", run, { once: true });
  }, ms);
}

type Load = (url: string, onLoad?: unknown, onProgress?: unknown, onError?: (error: unknown) => void) => unknown;

function withRetry(loader: { prototype: object }) {
  const proto = loader.prototype as { load: Load & { retries?: true } };
  const load = proto.load;
  // Already done (hot reload runs this module again).
  if (load.retries) return;

  const retrying: typeof load = function (this: unknown, url, onLoad, onProgress, onError) {
    const attempt = (n: number): unknown =>
      load.call(this, url, onLoad, onProgress, (error) => {
        const local = /^(data|blob):/.test(url);
        if (local || n >= DELAYS.length || isFinal(error)) onError?.(error);
        else later(DELAYS[n], () => attempt(n + 1));
      });
    return attempt(0);
  };
  retrying.retries = true;
  proto.load = retrying;
}

// Decided once, before the first download.
const phone = typeof window !== "undefined" && detectTier() === "low";
DefaultLoadingManager.setURLModifier((url) => assetUrl(phone ? phoneUrl(url) : url));
useGLTF.setDecoderPath("/draco/");

withRetry(FileLoader);
withRetry(ImageLoader);
