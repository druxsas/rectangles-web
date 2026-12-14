import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { PRODUCTS } from "@/stores/checkout";
import { Label, Section } from "./parts";

/**
 * The brand and scene assets as they ship in /public. File lists and sizes
 * are read from disk when the page is built, so this section cannot drift
 * from what the site actually serves.
 */

const PUBLIC = path.join(process.cwd(), "public");

function files(dir: string, ext: RegExp) {
  try {
    return readdirSync(path.join(PUBLIC, dir))
      .filter((f) => ext.test(f))
      .sort()
      .map((f) => ({ file: f, src: `/${dir}/${f}`, bytes: statSync(path.join(PUBLIC, dir, f)).size }));
  } catch {
    return [];
  }
}

const kb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);
/** "09-editorial-type.webp" → "Editorial type". */
const nice = (file: string) => {
  const s = file.replace(/\.\w+$/, "").replace(/^\d+-/, "").replaceAll("-", " ").replaceAll("_", " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const LOGOS = [
  { src: "/logo/horizontal-white.svg", name: "Horizontal · white", use: "Nav, intro, facade sign", dark: true },
  { src: "/logo/horizontal-black.svg", name: "Horizontal · black", use: "Store header", dark: false },
  { src: "/logo/framed-white.svg", name: "Framed · white", use: "Inside the store: back-wall sign, door mat, TV card", dark: true },
  { src: "/logo/framed-black.svg", name: "Framed · black", use: "Bag, receipt, vinyl label, A-frame", dark: false },
];

const MODELS: Record<string, string> = {
  arcade_hq: "Arcade cabinet (two on the floor, playable)",
  hokasu: "Track light module",
  hoodie: "Hoodie, cloth-simulated",
  imac: "Counter iMac — runs the store",
  paper_bag: "Kraft bag handed over after a purchase",
  plants_hq: "Planters, inside and on the sidewalk",
  record_player: "Record player — opens the playlist",
  rug: "Rug, 3 × 4 m",
  skate_hq: "Complete skateboard (wall, plinth, counter)",
  speaker_hq: "Speaker tower",
  tee: "T-shirt, cloth-simulated",
  turntable: "Turntable (earlier low-poly, kept as fallback)",
  tv: "Wall TV — plays the skate clips",
  william: "William, the vendor",
};

const COLLECTIONS = ["street", "vinyl", "arcade", "desktop"];

function Tile({ src, alt, ratio, dark, contain }: { src: string; alt: string; ratio: string; dark?: boolean; contain?: boolean }) {
  return (
    <div className="border border-line rounded-xs overflow-hidden" style={{ aspectRatio: ratio, background: dark ? "#0a0b0d" : "#f4f3ef" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: contain ? "contain" : "cover", display: "block" }} />
    </div>
  );
}

function Caption({ title, note }: { title: string; note?: string }) {
  return (
    <figcaption className="mt-2">
      <span className="block font-sans text-body-sm font-semibold leading-tight">{title}</span>
      {note ? <span className="block font-mono text-[11px] text-fg-muted mt-0.5">{note}</span> : null}
    </figcaption>
  );
}

export function AssetsSection() {
  const decks = files("textures/decks", /\.webp$/);
  const posters = files("textures/posters", /\.(jpg|webp)$/);
  const arcade = files("textures/arcade", /\.webp$/).filter((f) => !f.file.includes("mirror"));
  const models = files("models/opt", /\.glb$/);
  const photos = PRODUCTS.filter((p) => p.image);

  return (
    <Section id="assets" title="Assets" subtitle="Everything below is the optimized file the site serves. Sources live outside the app and are never committed at full size.">
      <div className="space-y-12">
        <div>
          <Label>Logo — four files, two lockups</Label>
          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {LOGOS.map((l) => (
              <figure key={l.src}>
                <div className="border border-line rounded-xs flex items-center justify-center p-8" style={{ aspectRatio: "16 / 10", background: l.dark ? "#0a0b0d" : "#f4f3ef" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={l.src} alt={`Rectangle's logo, ${l.name}`} style={{ maxWidth: "100%", maxHeight: 64 }} />
                </div>
                <Caption title={l.name} note={l.use} />
              </figure>
            ))}
          </div>
          <p className="mt-4 text-body-sm text-fg-secondary max-w-2xl">
            Horizontal outside and in the chrome; framed inside the store. The wordmark is never redrawn or set in type: always one of these files.
          </p>
        </div>

        <div>
          <Label>Deck graphics — {decks.length} files · 512 × 2048 WebP</Label>
          <div className="mt-4 grid grid-cols-5 sm:grid-cols-7 lg:grid-cols-[repeat(13,minmax(0,1fr))] gap-3">
            {decks.map((d) => (
              <figure key={d.file}>
                <Tile src={d.src} alt={`Deck graphic: ${nice(d.file)}`} ratio="1 / 4" dark />
                <figcaption className="mt-1.5 font-mono text-[10px] text-fg-muted leading-tight">
                  {d.file.slice(0, 2)}
                  <span className="hidden lg:block">{nice(d.file)}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>

        <div>
          <Label>Apparel prints — 4 collections · front and back · 2048 × 2048 WebP</Label>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {COLLECTIONS.flatMap((c) =>
              (["front", "back"] as const).map((side) => (
                <figure key={`${c}-${side}`}>
                  <Tile src={`/textures/apparel/${c}-tee-offwhite-${side}.webp`} alt={`${c} collection print, ${side}`} ratio="1 / 1" />
                  <Caption title={`${nice(c)} · ${side}`} />
                </figure>
              )),
            )}
          </div>
          <p className="mt-4 text-body-sm text-fg-secondary max-w-2xl">Each print exists for the tee and the hoodie, in off-white and black: 32 textures in all. Off-white tees shown.</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-10">
          <div>
            <Label>Posters — brandbook §11–14 and the entrance A-frame</Label>
            <div className="mt-4 grid grid-cols-5 gap-3">
              {posters.map((p) => (
                <figure key={p.file}>
                  <Tile src={p.src} alt={`Poster: ${nice(p.file)}`} ratio="2 / 3" dark />
                  <Caption title={nice(p.file)} />
                </figure>
              ))}
            </div>
          </div>
          <div>
            <Label>Arcade art — marquee, bezel and side for each cabinet</Label>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {arcade.map((a) => (
                <figure key={a.file}>
                  <Tile src={a.src} alt={`Arcade art: ${nice(a.file)}`} ratio="1 / 1" dark contain />
                  <Caption title={`Cabinet ${a.file.slice(0, 2)} · ${nice(a.file)}`} />
                </figure>
              ))}
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-[2fr_1fr_1fr] gap-10">
          <figure>
            <Label>Sticker sheet — one atlas for every sticker in the scene</Label>
            <div className="mt-4">
              <Tile src="/textures/stickers/atlas.webp" alt="All the store's stickers on one sheet" ratio="2048 / 1988" dark contain />
            </div>
          </figure>
          <figure>
            <Label>Playlist cover</Label>
            <div className="mt-4">
              <Tile src="/music/sessions-cover.webp" alt="Rectangle's Sessions playlist cover" ratio="1 / 1" dark />
            </div>
            <Caption title="Rectangle's Sessions" note="640 × 640 WebP" />
          </figure>
          <figure>
            <Label>Hotspot</Label>
            <div className="mt-4 border border-line rounded-xs flex items-center justify-center" style={{ aspectRatio: "1 / 1", background: "#0a0b0d" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/ui/hotspot.webp" alt="Pulsing ring" width={96} height={96} loading="lazy" />
            </div>
            <Caption title="Pulse ring" note="128 × 128 animated WebP, alpha" />
          </figure>
        </div>

        <div>
          <Label>Product photography — {photos.length} of {PRODUCTS.length} products shot · card 712 × 446 · main 1706 × 1026</Label>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {photos.map((p) => (
              <figure key={p.id}>
                <Tile src={p.image!} alt={p.title} ratio="356 / 223" />
                <Caption title={p.shortTitle} note={`$${p.price}`} />
              </figure>
            ))}
          </div>
          <p className="mt-4 text-body-sm text-fg-secondary max-w-2xl">Products without a photo yet show a branded placeholder in the same frame, so the catalog can grow before the shoot.</p>
        </div>

        <div>
          <Label>3D models — {models.length} files · GLB, meshopt + Draco, WebP textures · {kb(models.reduce((n, m) => n + m.bytes, 0))} in all</Label>
          <div className="mt-4 border border-line rounded-sm bg-surface overflow-x-auto">
            <table className="w-full text-left min-w-[520px]">
              <tbody>
                {models.map((m) => (
                  <tr key={m.file} className="border-b border-line last:border-b-0">
                    <td className="px-4 py-2.5 font-mono text-mono-sm whitespace-nowrap">{m.file}</td>
                    <td className="px-4 py-2.5 text-body-sm text-fg-secondary">{MODELS[m.file.replace(".glb", "")] ?? "—"}</td>
                    <td className="px-4 py-2.5 font-mono text-mono-sm text-right whitespace-nowrap">{kb(m.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-body-sm text-fg-secondary max-w-2xl">Every model is normalized to real metres on load, so a deck is 80 cm and the counter is 1 m high whatever units its source used.</p>
        </div>
      </div>
    </Section>
  );
}
