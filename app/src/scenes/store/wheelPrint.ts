import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshStandardMaterial, SRGBColorSpace } from "three";
import { displayFont, drawLogo, whenBrandReady, type LogoKey } from "@/scenes/store/brandCanvas";

/**
 * The print on the face of the shop's wheels: the framed mark, an R and the
 * size, as in the online store's photo. One picture and one material for all
 * of them: the sets on the parts panel (SkateParts.tsx) and the wheels of
 * every complete (deckParts.ts).
 */

/** The picture covers a wheel this wide, m. */
const ACROSS = 0.053;
const INK = "#15161a";
const COBALT = "#165dfa";

function draw(ctx: CanvasRenderingContext2D, logos: Record<LogoKey, HTMLImageElement>) {
  const S = 512;
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = ctx.strokeStyle = INK;
  drawLogo(ctx, logos["framed-black"], "framed-black", S / 2, 88, 196);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 54px ${displayFont()}`;
  ctx.fillText("R", 80, 262);
  ctx.lineWidth = 5;
  ctx.strokeRect(56, 222, 48, 74);
  ctx.font = `400 46px ${displayFont()}`;
  ctx.fillText("53", 432, 238);
  ctx.font = `400 30px ${displayFont()}`;
  ctx.fillText("MM", 432, 277);
  ctx.fillStyle = COBALT;
  ctx.fillRect(408, 298, 48, 7);
}

let ink: MeshStandardMaterial | undefined;
/** Made on first use: there is no canvas on the server. */
export function wheelInk() {
  if (ink) return ink;
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  ink = new MeshStandardMaterial({ name: "Wheel_Print", map, transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  whenBrandReady(["framed-black"], (logos) => {
    draw(c.getContext("2d")!, logos);
    map.needsUpdate = true;
  });
  return ink;
}

type Place = (right: number, up: number, out: number) => [number, number, number];

/** A ring laid a hair over the round of a face: `rows` are [radius, how far out], m, and `places` where each face looks. */
export function printRing(rows: [number, number][], places: Place[]) {
  const [at, uv, index]: [number[], number[], number[]] = [[], [], []];
  const N = 64;
  for (const place of places) {
    const first = at.length / 3;
    rows.forEach(([r, out], k) => {
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
        at.push(...place(x, y, out + 0.00012));
        uv.push(0.5 + x / ACROSS, 0.5 + y / ACROSS);
        if (k && i < N) {
          const [p, q] = [first + (k - 1) * (N + 1) + i, first + k * (N + 1) + i];
          index.push(p, q, p + 1, q, q + 1, p + 1);
        }
      }
    });
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The outer face of a complete's wheels, measured on the model: [radius, distance from the middle of the board], m. */
const FACE: [number, number][] = [[0.0125, 0.1027], [0.014, 0.1028], [0.016, 0.1029], [0.018, 0.1027], [0.02, 0.1022], [0.022, 0.1014], [0.0235, 0.1005], [0.025, 0.0992], [0.0258, 0.0981]];
const rings = new WeakMap<BufferGeometry, BufferGeometry>();

/** Prints the two wheels of one side of a complete (`side` −1 or 1 along x). The mark reads with the nose up. */
export function printWheels(wheels: Mesh, side: number) {
  let ring = rings.get(wheels.geometry);
  if (!ring) {
    const pos = wheels.geometry.getAttribute("position");
    // The middle of each wheel: front (y > 0) and rear.
    const boxes = [1, -1].map(() => ({ y: [Infinity, -Infinity], z: [Infinity, -Infinity] }));
    for (const i of new Set(wheels.geometry.index!.array)) {
      const box = boxes[pos.getY(i) > 0 ? 0 : 1];
      box.y = [Math.min(box.y[0], pos.getY(i)), Math.max(box.y[1], pos.getY(i))];
      box.z = [Math.min(box.z[0], pos.getZ(i)), Math.max(box.z[1], pos.getZ(i))];
    }
    ring = printRing(
      FACE,
      boxes.map(({ y, z }) => (right, up, out) => [side * out, (y[0] + y[1]) / 2 + up, (z[0] + z[1]) / 2 - side * right]),
    );
    rings.set(wheels.geometry, ring);
  }
  const print = new Mesh(ring, wheelInk());
  // Named after the wheels for the scripts that take pictures by part; not one of `deckParts`' own.
  print.userData.part = "Wheels_Print";
  wheels.add(print);
}
