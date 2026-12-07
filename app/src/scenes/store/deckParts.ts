import { BackSide, BufferGeometry, Color, FrontSide, MeshStandardMaterial, Vector3, type Mesh, type Object3D } from "three";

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
 *    graphic is only underneath;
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

/** Bare maple: the top of the deck, under the grip tape, carries no graphic. */
const maple = new MeshStandardMaterial({ color: "#b48a5a", roughness: 0.7, name: "Deck_Top", side: BackSide });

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
      if (name === "Trucks") cut(splitTruckBase(mesh.geometry), ["TruckBase", "TruckAxle"]);
      else if (name === "Deck_Bottom") {
        // One sheet for the whole deck: the graphic keeps its outer side,
        // and a twin shows bare maple from the other.
        const top = mesh.clone();
        top.material = maple;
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
export function tintPart(parts: DeckPart[], name: string, color: string) {
  for (const { mesh, name: part } of parts) {
    if (part !== name) continue;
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
    mesh.material = tinted;
  }
}
