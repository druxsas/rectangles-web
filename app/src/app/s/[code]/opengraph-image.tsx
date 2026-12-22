import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import overlay from "@/lib/overlay.json";
import { DECK_INFO, readSetup, setupOf, setupVariant } from "@/stores/deckViewer";

/**
 * The picture of a shared setup: its graphic, trucks and wheels, rendered
 * from the store's own model (scripts/build-og.mjs) and laid one over the
 * other, with the name its owner gave it.
 */

export const alt = "A Rectangle's skateboard, seen from underneath";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const OG = join(process.cwd(), "src", "og");
const picture = async (file: string) => `data:image/png;base64,${(await readFile(join(OG, file))).toString("base64")}`;

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  // Every part comes out of the store's own lists: nothing in the link names a file.
  const shared = readSetup((await params).code) ?? (["01-classic-ivory", undefined] as const);
  const setup = setupOf(shared[0], shared[1]);
  const [anton, logo, ...layers] = await Promise.all([
    readFile(join(process.cwd(), "public", "fonts", "Anton-Regular.ttf")),
    readFile(join(process.cwd(), "public", "logo", "horizontal-white.png")).then((b) => `data:image/png;base64,${b.toString("base64")}`),
    picture(`deck/${setup.graphic}.png`),
    picture(`trucks/${setup.trucks.id}.png`),
    picture(`wheels/${setup.wheels.id}.png`),
  ]);
  // The font has the Latin letters: what it lacks would come out as boxes.
  const name = (shared[1]?.name ?? "").replace(/[^\u0020-\u024f\u2018-\u201d]/g, "").trim() || DECK_INFO[setup.graphic].title;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "radial-gradient(circle at 50% 38%, #4a3a2a 0%, #1d1814 48%, #0a0b0d 100%)", fontFamily: "Anton" }}>
        {layers.map((src, i) => (
           
          <img key={i} src={src} alt="" width={1200} height={630} style={{ position: "absolute", top: 0, left: 0 }} />
        ))}
        { }
        <img src={logo} alt="" width={210} style={{ position: "absolute", top: 40, left: 48 }} />
        <div style={{ position: "absolute", left: 48, right: 48, bottom: 36, display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: name.length > 16 ? 66 : 84, lineHeight: 1, color: overlay.text.paper, textTransform: "uppercase" }}>{name}</div>
          <div style={{ marginTop: 12, fontSize: 24, letterSpacing: 1, color: overlay.text.caption }}>{setupVariant(setup)}</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Anton", data: anton, weight: 400, style: "normal" }] },
  );
}
