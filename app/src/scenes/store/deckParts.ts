import "@/canvas/retryDownloads";
import { dressTrucks, plateFinish } from "@/scenes/store/truck";
import { printWheels } from "@/scenes/store/wheelPrint";
import { BackSide, BufferGeometry, Color, FrontSide, MeshStandardMaterial, SRGBColorSpace, TextureLoader, Vector3, type Mesh, type Object3D } from "three";

/**
 * The complete's parts, for the deck viewer's exploded view and custom
 * colours (WallDeck.tsx). The skate model is one node with a mesh per
 * material (Grip, Deck_Bottom, Deck_Side, bolts, Trucks, Bearings1/2,
 * Wheels); in its own space x runs across the deck, y along it and z
 * through it, wheels toward +z.
 *
 * Some of those meshes hold more than one part, so they are cut here:
 *  - Deck_Bottom is a single sheet seen from both sides: a twin of it,
 *    "Deck_Top", shows bare maple from above (under the grip), so the
 *    graphic is only underneath. It is raised by the thickness of the wood:
 *    at the sheet's own height the trucks' baseplates would show through it;
 *  - Trucks becomes "TruckBase" (the baseplates, the part that takes a
 *    colour) and "TruckAxle" (hanger, axle, kingpin);
 *  - the wheels and bearings come as one mesh for all four, split into a
 *    left and a right half: taken apart, each side slides out along its axle.
 */

/** Where each part goes when the complete is taken apart: metres along z, and out along x for the split ones. */
const SPREAD: Record<string, { z: number; x?: number }> = {
  Grip: { z: -0.09 },
  Deck_Top: { z: 0 },
  Deck_Bottom: { z: 0 },
  Deck_Side: { z: 0 },
  bolts: { z: 0.05 },
  TruckBase: { z: 0.1 },
  TruckAxle: { z: 0.15 },
  Bearings1: { z: 0.15, x: 0.05 },
  Bearings2: { z: 0.15, x: 0.05 },
  Wheels: { z: 0.15, x: 0.11 },
};

/**
 * Bare maple: the top of the deck, under the grip tape, carries no graphic.
 * It shows the wood of the "Natural Maple" deck, laid out like the graphics
 * (DeckArt.tsx). Made on first use: there is no loader on the server.
 */
let maple: MeshStandardMaterial | undefined;
function mapleTop() {
  if (maple) return maple;
  const wood = new TextureLoader().load("/textures/decks/13-natural-maple.webp");
  wood.colorSpace = SRGBColorSpace;
  wood.flipY = false;
  wood.repeat.set(1 / 0.254, 1);
  maple = new MeshStandardMaterial({ map: wood, roughness: 0.7, name: "Deck_Top", side: BackSide });
  return maple;
}

/** Where a mark is cut in the grip tape, metres along the deck from its middle (just past the outer bolts, at 0.25), and half its width. */
const MARK_AT = 0.268;
const MARK_HALF = 0.005;

/** From the sheet with the graphic up to the top of the wood, just under the grip tape, m. */
const PLY = 0.0078;
const tops = new WeakMap<BufferGeometry, BufferGeometry>();
const placeOf = (g: BufferGeometry, i: number) => new Vector3().fromBufferAttribute(g.getAttribute("position"), i);
const keyAt = (v: Vector3) => v.toArray().map((n) => Math.round(n * 1e4)).join();

/**
 * The top of the wood, made from the sheet underneath: raised through the
 * thickness of the deck, its outline set on the upper edge of `side` (the
 * plies seen in profile), so colour and wood meet in one clean line.
 */
function raisedTop(sheet: BufferGeometry, side: BufferGeometry) {
  const cached = tops.get(sheet);
  if (cached) return cached;
  const under = new Set<string>();
  for (const i of new Set(sheet.index!.array)) under.add(keyAt(placeOf(sheet, i)));
  // The profile runs between the two outlines: what is not on the lower one is on the upper one.
  const upper = new Map<string, Vector3>();
  const lower = new Set<string>();
  for (const i of new Set(side.index!.array)) {
    const v = placeOf(side, i);
    if (under.has(keyAt(v))) lower.add(keyAt(v));
    else upper.set(keyAt(v), v);
  }
  const rim = [...upper.values()];
  const top = sheet.clone();
  const at = top.getAttribute("position");
  const normal = sheet.getAttribute("normal");
  for (const i of new Set(sheet.index!.array)) {
    const v = placeOf(sheet, i);
    const raised = v.clone().addScaledVector(new Vector3().fromBufferAttribute(normal, i).normalize(), -PLY);
    const to = lower.has(keyAt(v)) && rim.length ? rim.reduce((a, b) => (b.distanceToSquared(v) < a.distanceToSquared(v) ? b : a)) : raised;
    at.setXYZ(i, to.x, to.y, to.z);
  }
  at.needsUpdate = true;
  tops.set(sheet, top);
  return top;
}

export type DeckPart = { mesh: Mesh; name: string; offset: Vector3 };

type Halves = [BufferGeometry, BufferGeometry];
const caches = { x: new WeakMap<BufferGeometry, Halves>(), base: new WeakMap<BufferGeometry, Halves>() };

/** Two geometries sharing `geometry`'s vertices, its triangles dealt out by `second` (false: first, true: second). */
function split(geometry: BufferGeometry, cache: WeakMap<BufferGeometry, Halves>, second: (a: number, b: number, c: number, tri: number) => boolean) {
  const cached = cache.get(geometry);
  if (cached) return cached;
  const index = geometry.index!;
  const sides: [number[], number[]] = [[], []];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    sides[second(a, b, c, i / 3) ? 1 : 0].push(a, b, c);
  }
  const made = sides.map((list) => {
    const g = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) g.setAttribute(name, attribute);
    g.setIndex(list);
    return g;
  }) as Halves;
  cache.set(geometry, made);
  return made;
}

/** Left (x < 0) and right of the middle. */
function splitByX(geometry: BufferGeometry) {
  const pos = geometry.getAttribute("position");
  return split(geometry, caches.x, (a, b, c) => pos.getX(a) + pos.getX(b) + pos.getX(c) >= 0);
}

/**
 * The trucks' baseplates (bolted to the deck) and everything else (hanger
 * and axle, kingpin, bushings). The mesh is several loose pieces: the
 * baseplates are the ones that stay close to the deck (z under 2 cm).
 */
function splitTruckBase(geometry: BufferGeometry) {
  const cached = caches.base.get(geometry);
  if (cached) return cached;
  const pos = geometry.getAttribute("position");
  const index = geometry.index!;
  // Vertices at the same place count as one (UV seams duplicate them).
  const first = new Map<string, number>();
  const parent = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 2e4)},${Math.round(pos.getY(i) * 2e4)},${Math.round(pos.getZ(i) * 2e4)}`;
    if (!first.has(key)) first.set(key, i);
    parent[i] = first.get(key)!;
  }
  const find = (x: number) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  for (let i = 0; i < index.count; i += 3) {
    const a = find(index.getX(i));
    parent[find(index.getX(i + 1))] = a;
    parent[find(index.getX(i + 2))] = a;
  }
  const top = new Map<number, number>();
  for (let i = 0; i < pos.count; i++) {
    const piece = find(i);
    top.set(piece, Math.max(top.get(piece) ?? -Infinity, pos.getZ(i)));
  }
  return split(geometry, caches.base, (a) => top.get(find(a))! >= 0.02);
}

const materialName = (mesh: Mesh) => (mesh.material as MeshStandardMaterial).name;

/** The parts of one skate instance (splitting its wheels and bearings the first time). */
export function deckParts(root: Object3D): DeckPart[] {
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  const parts: DeckPart[] = [];
  for (const mesh of meshes) {
    let name = (mesh.userData.part as string | undefined) ?? materialName(mesh);
    // First visit: cut the meshes that hold more than one part.
    if (mesh.userData.part === undefined && mesh.geometry.index) {
      const cut = (halves: Halves, parts: [string, string], dress?: (twin: Mesh) => void) => {
        const twin = mesh.clone();
        mesh.geometry = halves[0];
        twin.geometry = halves[1];
        name = parts[0];
        twin.userData = { ...mesh.userData, part: parts[1] };
        dress?.(twin);
        mesh.parent!.add(twin);
        meshes.push(twin);
      };
      if (name === "Trucks") cut(splitTruckBase(mesh.geometry), ["TruckBase", "TruckAxle"], (axle) => dressTrucks(mesh, axle));
      else if (name === "Grip") mesh.material = shopGrip(mesh.material as MeshStandardMaterial);
      else if (name === "Deck_Bottom") {
        // One sheet for the whole deck: the graphic keeps its outer side,
        // and a twin shows bare maple from the other.
        const top = mesh.clone();
        const side = meshes.find((m) => materialName(m) === "Deck_Side");
        if (side) top.geometry = raisedTop(mesh.geometry, side.geometry);
        top.material = mapleTop();
        top.userData = { ...mesh.userData, part: "Deck_Top" };
        const art = mesh.material as MeshStandardMaterial;
        if (art.side !== FrontSide) {
          art.side = FrontSide;
          art.needsUpdate = true;
        }
        mesh.parent!.add(top);
        meshes.push(top);
      }
    }
    const spread = SPREAD[name];
    if (!spread) continue;
    mesh.userData.part = name;
    if (spread.x && mesh.userData.side === undefined && mesh.geometry.index) {
      const [left, right] = splitByX(mesh.geometry);
      const twin = mesh.clone();
      mesh.geometry = left;
      mesh.userData.side = -1;
      twin.geometry = right;
      twin.userData = { ...mesh.userData, side: 1 };
      mesh.parent!.add(twin);
      meshes.push(twin);
      // The shop's mark on the outer faces.
      if (name === "Wheels") {
        printWheels(mesh, -1);
        printWheels(twin, 1);
      }
    }
    parts.push({ mesh, name, offset: new Vector3((spread.x ?? 0) * ((mesh.userData.side as number | undefined) ?? 0), 0, spread.z) });
  }
  return parts;
}

/**
 * Colours a part of one instance: its material is swapped for a tinted
 * copy (the stock one is shared by every deck on the wall) and put back
 * when the tint is white.
 */
export function tintPart(parts: DeckPart[], name: string, color: string, flat = false) {
  for (const { mesh, name: part } of parts) {
    if (part !== name) continue;
    // Painted metal, the same as the pairs on the parts panel.
    if (name === "TruckBase") {
      mesh.material = plateFinish(color);
      continue;
    }
    const stock = (mesh.userData.stock as MeshStandardMaterial | undefined) ?? (mesh.material as MeshStandardMaterial);
    mesh.userData.stock = stock;
    const current = mesh.material as MeshStandardMaterial;
    if (color === "#ffffff") {
      if (current !== stock) current.dispose();
      mesh.material = stock;
      continue;
    }
    const tinted = current === stock ? stock.clone() : current;
    tinted.color = new Color(color);
    // A flat colour covers the part's own picture instead of tinting it.
    if (flat && tinted.map) {
      tinted.map = null;
      tinted.needsUpdate = true;
    }
    mesh.material = tinted;
  }
}

/**
 * The shop's frame on the grip, m: its outline, the width of its line, and
 * where its middle is with the sheet seen from the grit and the nose up: left
 * of the middle, and in from the tail. The loose sheet on the parts panel
 * always has it (SkateParts.tsx); on a complete it is a choice.
 */
export const GRIP_FRAME = { w: 0.044, h: 0.0146, line: 0.0016, x: -0.03, fromTail: 0.085, color: "#d8d3c6" };
/** Half the sheet's length, m. */
const GRIP_HALF = 0.41;

/** Where the cut is, and which end the frame is at: 1 the tail, −1 the nose, 0 neither. */
type MarkUniforms = { uMarkAt: { value: number }; uLogo: { value: number } };
/** Off the board: no cut. */
const NO_MARK = 9;

/** The grip of one instance: plain, with a frame and a cut that can be placed at either end (markGrip). Found by the position on the deck, so both follow its kicks. */
function shopGrip(stock: MeshStandardMaterial) {
  const grip = stock.clone();
  const uniforms: MarkUniforms = { uMarkAt: { value: NO_MARK }, uLogo: { value: 0 } };
  grip.userData.mark = uniforms;
  const { w, h, line, x, fromTail, color } = GRIP_FRAME;
  const ink = new Color(color);
  // Seen from above, left and right of the deck change places.
  const middle = `vec2(${(-x).toFixed(4)}, ${(fromTail - GRIP_HALF).toFixed(4)})`;
  const half = (inset: number) => `vec2(${(w / 2 - inset).toFixed(4)}, ${(h / 2 - inset).toFixed(4)})`;
  grip.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGrip;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGrip = position.xy;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vGrip;\nuniform float uMarkAt;\nuniform float uLogo;").replace(
      "#include <map_fragment>",
      `if (abs(vGrip.y - uMarkAt) < ${MARK_HALF.toFixed(4)}) discard;
#include <map_fragment>
// The board turned end for end is the same board; at 0, nowhere near the frame.
vec2 toFrame = abs(vGrip * uLogo - ${middle});
float soft = fwidth(vGrip.x) + fwidth(vGrip.y);
vec2 outer = 1.0 - smoothstep(${half(0)} - soft * 0.5, ${half(0)} + soft * 0.5, toFrame);
vec2 inner = 1.0 - smoothstep(${half(line)} - soft * 0.5, ${half(line)} + soft * 0.5, toFrame);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${ink.r.toFixed(3)}, ${ink.g.toFixed(3)}, ${ink.b.toFixed(3)}), outer.x * outer.y * (1.0 - inner.x * inner.y));`,
    );
  };
  grip.customProgramCacheKey = () => "shop-grip";
  return grip;
}

/**
 * Marks the grip tape of one instance toward the nose (`end` 1) or the tail
 * (−1), with the shop's frame or with a strip cut out right across. The cut
 * is a real gap: the top of the deck shows through, and so does whatever is
 * behind once the grip is lifted off. `end` 0 leaves it plain.
 */
export function markGrip(parts: DeckPart[], end: -1 | 0 | 1, how: "cut" | "logo" = "cut") {
  for (const { mesh, name } of parts) {
    if (name !== "Grip") continue;
    const mark = (mesh.material as MeshStandardMaterial).userData.mark as MarkUniforms;
    mark.uMarkAt.value = how === "cut" && end !== 0 ? end * MARK_AT : NO_MARK;
    mark.uLogo.value = how === "logo" ? -end : 0;
  }
}
