import { BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Raycaster, SRGBColorSpace, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { drawLogo, LOGO_RATIO, whenBrandReady } from "@/scenes/store/brandCanvas";

/**
 * The shop's trucks, made from the skate model's: the logo's rectangle
 * printed on both slopes of the baseplate, the framed mark on its two flat
 * sides, black bushings, and the nuts the model lacks.
 * The pairs on the parts panel (SkateParts.tsx) and the trucks of every
 * complete (deckParts.ts) are the same ones.
 *
 * A truck is worked on standing on its plate: axle along x, y up, the
 * kingpin's nut toward +z. Metres.
 */

/** Raw cast aluminium, the black steel of the nuts, and the rubber of the bushings. */
export const cast = new MeshStandardMaterial({ name: "Truck_Cast", color: "#b4b7bb", roughness: 0.36, metalness: 0.82, envMapIntensity: 2.4, emissive: "#3a3632", emissiveIntensity: 0.35 });
export const steel = new MeshStandardMaterial({ name: "Truck_Steel", color: "#1b1c1f", roughness: 0.4, metalness: 0.7, envMapIntensity: 1.6 });
export const rubber = new MeshStandardMaterial({ name: "Truck_Rubber", color: "#141416", roughness: 0.55, metalness: 0.05 });

const plates = new Map<string, MeshStandardMaterial>();
/** The baseplate takes the colour; white leaves it raw, like the hanger. */
export function plateFinish(color: string) {
  if (color === "#ffffff") return cast;
  let m = plates.get(color);
  if (!m) plates.set(color, (m = new MeshStandardMaterial({ name: "Truck_Plate", color, roughness: 0.38, metalness: 0.35, envMapIntensity: 1.2 })));
  return m;
}

let ink: MeshStandardMaterial | undefined;
/**
 * The prints, one over the other in a picture: where the middle of each is
 * and its shape. The rectangle is the horizontal logo's (public/logo): 496 ×
 * 122 with a line of 14. It reads the same either way up.
 */
const SHEET = { width: 512, height: 320 };
const PRINTS = {
  framed: { y: 80, ratio: LOGO_RATIO["framed-black"] },
  rectangle: { y: 240, ratio: 510 / 136 },
};

/** The prints' ink. Made on first use: there is no canvas on the server. */
export function truckInk() {
  if (ink) return ink;
  const c = document.createElement("canvas");
  [c.width, c.height] = [SHEET.width, SHEET.height];
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  ink = new MeshStandardMaterial({ name: "Truck_Print", map, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  whenBrandReady(["framed-black"], (logos) => {
    const ctx = c.getContext("2d")!;
    drawLogo(ctx, logos["framed-black"], "framed-black", 256, PRINTS.framed.y, 512);
    ctx.strokeStyle = "#17191b";
    ctx.lineWidth = 14;
    ctx.strokeRect(256 - 248, PRINTS.rectangle.y - 61, 496, 122);
    map.needsUpdate = true;
  });
  return ink;
}

export type Truck = {
  plate: BufferGeometry;
  hanger: BufferGeometry;
  bushings: BufferGeometry;
  /** Nuts and washers of the axle and the kingpin, and their ends. */
  fittings: BufferGeometry;
  /** The rectangle on each slope of the plate, and the framed mark on its flat sides, between the bolts. */
  marks: BufferGeometry;
  /** From the truck standing on its plate back to the skate model. */
  place: Matrix4;
};

/** The triangles of a mesh at one end of the skate (`end` 1 or −1 along y), stood on the plate. */
function atEnd(source: BufferGeometry, end: number, stand: Matrix4) {
  const flat = source.toNonIndexed();
  const [from, normal] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const [at, no]: [number[], number[]] = [[], []];
  const v = new Vector3();
  for (let i = 0; i < from.count; i += 3) {
    if ((from.getY(i) + from.getY(i + 1) + from.getY(i + 2)) * end < 0) continue;
    for (let k = i; k < i + 3; k++) {
      at.push(...v.fromBufferAttribute(from, k).applyMatrix4(stand).toArray());
      no.push(...v.fromBufferAttribute(normal, k).transformDirection(stand).toArray());
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(at, 3));
  g.setAttribute("normal", new Float32BufferAttribute(no, 3));
  g.computeBoundingBox();
  return g;
}

/** Loose pieces of the hanger's mesh: the hanger itself is the one that runs the length of the axle, the rest are the bushings on the kingpin. */
function splitBushings(geometry: BufferGeometry): [hanger: BufferGeometry, bushings: BufferGeometry] {
  const at = geometry.getAttribute("position");
  const ids = new Map<string, number>();
  const parent: number[] = [];
  const own: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map((v) => Math.round(v * 2e4)).join();
    if (!ids.has(key)) {
      ids.set(key, parent.length);
      parent.push(parent.length);
    }
    own.push(ids.get(key)!);
  }
  const find = (x: number) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  for (let i = 0; i < at.count; i += 3) {
    parent[find(own[i + 1])] = find(own[i]);
    parent[find(own[i + 2])] = find(own[i]);
  }
  const reach = new Map<number, number>();
  for (let i = 0; i < at.count; i++) reach.set(find(own[i]), Math.max(reach.get(find(own[i])) ?? 0, Math.abs(at.getX(i))));
  const lists: [number[], number[]] = [[], []];
  for (let i = 0; i < at.count; i++) lists[reach.get(find(own[i]))! > 0.05 ? 0 : 1].push(i);
  return lists.map((list) => {
    const g = new BufferGeometry();
    for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
    g.setIndex(list);
    return g.toNonIndexed();
  }) as [BufferGeometry, BufferGeometry];
}

/** The prints: how wide on a slope and on a flat side, m, and how far out the middle of a flat side is. */
const SLOPE_WIDTH = 0.0195;
const SIDE_MARK = { width: 0.032, x: 0.0205 };

/**
 * A label that follows the round of the metal: a small grid around `middle`,
 * a point off the piece, each of its points where a ray meets the metal.
 * `right` and `up` are the label's own. Null where there is no face to print on.
 */
function printOn(solid: Mesh, print: keyof typeof PRINTS, width: number, middle: Vector3, right: Vector3, up: Vector3) {
  const { y, ratio } = PRINTS[print];
  const g = new PlaneGeometry(width, width / ratio, 10, 6);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (y + (0.5 - uv.getY(i)) * (SHEET.width / ratio)) / SHEET.height);
  const at = g.getAttribute("position");
  const toward = new Vector3().crossVectors(right, up);
  const [from, to, out] = [new Vector3(), toward.clone().negate(), new Vector3()];
  for (let i = 0; i < at.count; i++) {
    from.copy(middle).addScaledVector(right, at.getX(i)).addScaledVector(up, at.getY(i));
    const hit = new Raycaster(from, to).intersectObject(solid)[0];
    if (!hit?.face) return null;
    out.copy(hit.face.normal);
    if (out.dot(toward) < 0) out.negate();
    hit.point.addScaledVector(out, 0.00025);
    at.setXYZ(i, hit.point.x, hit.point.y, hit.point.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Where the nut presses on the bushings. The pin leans, square to the cup washer under the nut, and only fore and aft: the truck is the same on both sides. */
function kingpin(bushings: BufferGeometry) {
  const at = bushings.getAttribute("position");
  const points = Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i));
  const highest = (of: Vector3[]) => of.reduce((y, p) => Math.max(y, p.y), -Infinity);
  // The cup's edge, front and back: the slope between them is the pin's.
  const limit = highest(points) - 0.011;
  const crown = points.filter((p) => p.y > limit);
  const back = crown.reduce((m, p) => (p.z < m.z ? p : m));
  const front = crown.reduce((m, p) => (p.z > m.z ? p : m));
  const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.atan2(front.y - back.y, front.z - back.z));
  const upright = lean.clone().invert();
  const edge = [back, front].map((p) => p.clone().applyQuaternion(upright));
  const top = highest(points.map((p) => p.clone().applyQuaternion(upright)));
  return new Matrix4().compose(new Vector3(0, top, (edge[0].z + edge[1].z) / 2).applyQuaternion(lean), lean, new Vector3(1, 1, 1));
}

/** A round or six-sided bar standing at height `y`. */
function bar(top: number, bottom: number, length: number, sides: number, y = 0) {
  const g = new CylinderGeometry(top, bottom, length, sides).translate(0, y, 0).toNonIndexed();
  g.deleteAttribute("uv");
  return g;
}

/** One truck of the skate model, from its two meshes (deckParts.ts): x across the deck, y along it, wheels toward +z. `scale` takes the model to metres. */
function buildTruck(base: BufferGeometry, axle: BufferGeometry, scale: number, end: 1 | -1): Truck {
  const stand = new Matrix4().makeRotationX(-Math.PI / 2).multiply(new Matrix4().makeScale(scale, scale, scale));
  const middle = (g: BufferGeometry) => g.boundingBox!.getCenter(new Vector3());
  // The kingpin to the front.
  const loose = splitBushings(atEnd(axle, end, stand))[1];
  loose.computeBoundingBox();
  const turned = middle(loose).z < middle(atEnd(base, end, stand)).z;
  if (turned) stand.premultiply(new Matrix4().makeRotationY(Math.PI));
  const box = atEnd(base, end, stand).boundingBox!.union(atEnd(axle, end, stand).boundingBox!);
  const c = box.getCenter(new Vector3());
  stand.premultiply(new Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));

  const plate = atEnd(base, end, stand);
  const whole = atEnd(axle, end, stand);
  const [hanger, bushings] = splitBushings(whole);
  const at = whole.getAttribute("position");
  let [half, y, z, n] = [0, 0, 0, 0];
  for (let i = 0; i < at.count; i++) half = Math.max(half, Math.abs(at.getX(i)));
  for (let i = 0; i < at.count; i++) if (Math.abs(at.getX(i)) > half - 0.012) [y, z, n] = [y + at.getY(i), z + at.getZ(i), n + 1];

  const nut = kingpin(bushings);
  const fittings = [bar(0.0105, 0.0105, 0.0016, 28), bar(0.0074, 0.0074, 0.0062, 6, 0.0038), bar(0.0042, 0.0044, 0.003, 18, 0.0075)].map((g) => g.applyMatrix4(nut));
  for (const s of [-1, 1]) {
    const tip = new Matrix4().makeTranslation(s * (half - 0.012), y / n, z / n).multiply(new Matrix4().makeRotationZ(Math.PI / 2));
    fittings.push(...[bar(0.004, 0.004, 0.036, 20), bar(0.0068, 0.0068, 0.0065, 6, -s * 0.012), bar(0.0074, 0.0074, 0.0012, 24, -s * 0.0075)].map((g) => g.applyMatrix4(tip)));
  }

  // The top of the plate at its corners.
  const b = plate.getAttribute("position");
  let top = 0;
  for (let i = 0; i < b.count; i++) if (Math.abs(b.getX(i)) > 0.022) top = Math.max(top, b.getY(i));
  const solid = new Mesh(plate, new MeshStandardMaterial({ side: DoubleSide }));
  const slopes = [1, -1].flatMap((dir) => printOn(solid, "rectangle", SLOPE_WIDTH, new Vector3(0, top + 0.0072, dir * 0.1), new Vector3(dir, 0, 0), new Vector3(0, 1, 0)) ?? []);
  // Seen from over the plate they read along the board, the same way as its graphic.
  const way = turned ? -1 : 1;
  const sides = [1, -1].flatMap((side) => printOn(solid, "framed", SIDE_MARK.width, new Vector3(side * SIDE_MARK.x, 0.1, 0), new Vector3(0, 0, way), new Vector3(way, 0, 0)) ?? []);
  const marks = [...slopes, ...sides];
  return { plate, hanger, bushings, fittings: mergeGeometries(fittings), marks: marks.length ? mergeGeometries(marks) : new BufferGeometry(), place: stand.invert() };
}

type Dressed = Record<"plate" | "hanger" | "bushings" | "fittings" | "marks", BufferGeometry>;
const dressed = new WeakMap<BufferGeometry, Dressed>();
const single = new WeakMap<BufferGeometry, Truck>();

/** One truck by itself, given the baseplates' geometry of a dressed complete. */
export const truckOf = (plates: BufferGeometry) => single.get(plates) ?? null;

/** Makes the two trucks of a complete the shop's: `base` and `axle` are its baseplates and the rest, as cut from the model. */
export function dressTrucks(base: Mesh, axle: Mesh) {
  const source = base.geometry;
  let set = dressed.get(source);
  if (!set) {
    base.updateWorldMatrix(true, false);
    const scale = new Vector3().setFromMatrixScale(base.matrixWorld).x;
    const both = ([1, -1] as const).map((end) => buildTruck(source, axle.geometry, scale, end));
    const join = (piece: keyof Dressed) => mergeGeometries(both.map((t) => t[piece].clone().applyMatrix4(t.place)));
    set = { plate: join("plate"), hanger: join("hanger"), bushings: join("bushings"), fittings: join("fittings"), marks: join("marks") };
    dressed.set(source, set);
    single.set(set.plate, both[0]);
  }
  base.geometry = set.plate;
  base.material = cast;
  axle.geometry = set.hanger;
  axle.material = cast;
  // Named for the scripts that take pictures by part; not among `deckParts`' own.
  const add = (to: Mesh, geometry: BufferGeometry, material: MeshStandardMaterial, shadow: boolean) => {
    const m = new Mesh(geometry, material);
    m.userData.part = material.name;
    m.castShadow = shadow;
    to.add(m);
  };
  add(base, set.marks, truckInk(), false);
  add(axle, set.bushings, rubber, true);
  add(axle, set.fittings, steel, true);
}
