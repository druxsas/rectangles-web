import { FadingImage } from "@/components/store/FadingImage";
import { setupLayers, setupVariant, type Setup, type SetupView } from "@/stores/deckViewer";

/**
 * A complete as somebody built it: its deck, trucks and wheels, rendered from
 * the store's own model (scripts/build-store-shots.mjs), one over the other.
 */
export function SetupPicture({ setup, view = "graphic", ratio, width = "100%", alt }: { setup: Setup; view?: SetupView; ratio: string; width?: number | string; alt?: string }) {
  const [backdrop, ...layers] = setupLayers(setup, view);
  return (
    <span role="img" aria-label={alt ?? `Complete: ${setupVariant(setup)}`} style={{ position: "relative", display: "block", width, aspectRatio: ratio, overflow: "hidden", background: `#262322 url(${backdrop}) center / cover` }}>
      {layers.map((src, i) => (
        // By its place: a new choice takes over from the old one without a gap.
        <FadingImage key={i} src={src} />
      ))}
    </span>
  );
}
