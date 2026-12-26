"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Group,
  type Material,
  type Texture,
} from "three";
import { isInside } from "@/canvas/lookAround";
import { displayFont, drawLogo, LOGO_RATIO, sansFont, whenBrandReady, type LogoKey } from "@/scenes/store/brandCanvas";
import { Deck } from "@/scenes/store/DeckArt";
import { deckParts } from "@/scenes/store/deckParts";
import { PARTS } from "@/scenes/store/deckPose";
import { useTexture } from "@/scenes/store/useTexture";
import { busy, useDisplayMotion } from "@/scenes/store/WallDeck";
import { printRing, wheelInk } from "@/scenes/store/wheelPrint";
import { productById } from "@/stores/checkout";
import { TRUCK_FINISHES, WHEEL_COLORS, type Finish } from "@/stores/deckViewer";
import { panelParts, partKey, STOCK, usePartViewer, type PartId } from "@/stores/partViewer";
import { useScroll } from "@/stores/scroll";

/**
 * The parts panel: what the online store sells for skating besides
 * completes, between the skate wall and the cabinets, in a lightbox like the wall's.
 * A bare deck and a sheet of grip hang on it; the trucks and the wheels stand
 * on two shelves. Clicking a piece takes it off to float in front of the
 * camera and turn (stores/partViewer.ts), like the completes on the wall
 * (WallDeck.tsx, whose motion and stage it shares).
 *
 * The deck and the trucks are the wall completes' own (deckParts.ts). The
 * wheels and the grip are made here, after the store's photos.
 */

const WALL_X = -6;
type Vec3 = [number, number, number];
type Spot = { at: Vec3; yaw: number };
/** Two shelves: the trucks above, the wheels below. */
const SHELF = { trucks: 1.53, wheels: 1.14, depth: 0.19, width: 1.06, thick: 0.012 };
const COBALT = "#165dfa";

type Logos = Record<LogoKey, HTMLImageElement>;

/** A canvas texture, drawn again once the brand's faces and logos are in. */
function useDrawn(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, logos?: Logos) => void) {
  const [texture] = useState(() => {
    const c = document.createElement("canvas");
    [c.width, c.height] = [width, height];
    draw(c.getContext("2d")!);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
  useLayoutEffect(() => {
    let live = true;
    whenBrandReady(["framed-black"], (logos) => {
      if (!live) return;
      draw((texture.image as HTMLCanvasElement).getContext("2d")!, logos);
      texture.needsUpdate = true;
    });
    return () => {
      live = false;
    };
    // Drawn once: what is on it does not change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texture]);
  return texture;
}

/** One material per finish, by its id; the first of the list is the stock one. */
const finishMaterials = (list: Finish[], make: (finish: Finish, stock: boolean) => MeshStandardMaterial) => Object.fromEntries(list.map((f, i) => [f.id, make(f, i === 0)]));

/** The finish a unit shows: its own on the shelf, the visitor's choice on display. */
const useFinish = (id: PartId, unit: number) => usePartViewer((s) => (s.item === id && s.unit === unit && s.finish) || STOCK[id]![unit]);

// ---- Wheels -------------------------------------------------------------------

/** 53 mm across, 32 mm wide, m. */
const WHEEL = { r: 0.0265, half: 0.016, bore: 0.0112, seat: 0.0085 };

/** Round lips, a flat face that dips to the bearing seat. Its axis is y. */
const wheelProfile = () => {
  const { r, half, bore, seat } = WHEEL;
  const side: [number, number][] = [[seat, 0.004], [bore - 0.0006, 0.0046], [bore, 0.0075], [bore + 0.0004, half - 0.0032], [bore + 0.0016, half - 0.0018], [0.0165, half - 0.0006], [0.0192, half - 0.0009]];
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    side.push([0.0192 + (r - 0.0192) * Math.sin(a), 0.0075 + (half - 0.0009 - 0.0075) * Math.cos(a)]);
  }
  const lower = side.map(([x, y]) => new Vector2(x, -y));
  return [...lower, ...side.reverse().map(([x, y]) => new Vector2(x, y))];
};

/** Where the print lies on the face: [radius, how far out], m. */
const PRINT: [number, number][] = [[0.0126, WHEEL.half - 0.0015], [0.0165, WHEEL.half - 0.0006], [0.0192, WHEEL.half - 0.0009], [0.0213, WHEEL.half - 0.0013], [0.0232, WHEEL.half - 0.0023], [0.0246, WHEEL.half - 0.0037]];

/** The set of four, as in the store's photo: two lying down, two standing on them. */
const wheelBody = new LatheGeometry(wheelProfile(), 64);
const wheelRing = printRing(PRINT, [(x, y, out) => [x, y, out]]);
const urethane = finishMaterials(WHEEL_COLORS, (f, stock) => new MeshStandardMaterial({ color: stock ? "#d9d0b8" : f.color, roughness: 0.42, envMapIntensity: 0.7 }));
/** From the shelf to the top of the set, m. */
const SET_HEIGHT = WHEEL.half * 2 + WHEEL.r * 2;
function Wheels({ finish }: { finish: Finish }) {
  const { r, half } = WHEEL;
  // Facing +z.
  const wheel = (key: string, position: [number, number, number], rotation: [number, number, number]) => (
    <group key={key} position={position} rotation={rotation}>
      <mesh geometry={wheelBody} material={urethane[finish.id]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow />
      <mesh geometry={wheelRing} material={wheelInk()} />
    </group>
  );
  return (
    <group>
      {[-1, 1].flatMap((s) => [wheel(`l${s}`, [s * (r + 0.0006), half, 0], [-Math.PI / 2, 0, 0]), wheel(`s${s}`, [s * (r + 0.0006), half * 2 + r, -0.004], [-0.05, 0, 0])])}
    </group>
  );
}

// ---- Trucks and deck: cut out of the complete ------------------------------------

/**
 * The bolt holes: four for each truck, on the same rectangle in the trucks'
 * baseplates and in the deck (1 5/8 × 2 1/8 in), where the middle of each
 * rectangle is `truck` from the middle of the wood. Metres.
 */
const HOLE = { x: 0.0205, z: 0.0265, truck: 0.2133, r: 0.0028 };
const BOLTS = [1, -1].flatMap((x) => [1, -1].map((z) => [x * HOLE.x, z * HOLE.z] as const));
const HOLES = [1, -1].flatMap((end) => BOLTS.map(([x, z]) => [x, end * HOLE.truck + z] as const));

/** The same material with the holes cut through it: `across` and `along` are the piece's own axes, `middle` how far along the rectangles are from its middle. */
function drilled(stock: MeshStandardMaterial, along: "y" | "z", middle: number) {
  const m = stock.clone();
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vDrill;").replace("#include <begin_vertex>", `#include <begin_vertex>\nvDrill = position.x${along};`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vDrill;")
      .replace("#include <map_fragment>", `if (length(abs(vec2(abs(vDrill.x), abs(abs(vDrill.y) - ${middle.toFixed(4)}))) - vec2(${HOLE.x.toFixed(4)}, ${HOLE.z.toFixed(4)})) < ${HOLE.r.toFixed(4)}) discard;\n#include <map_fragment>`);
  };
  m.customProgramCacheKey = () => `drilled-${along}-${middle}`;
  return m;
}

/** The wall of a hole through `length` of material. */
function Bore({ at, length, color, metalness = 0 }: { at: Vector3; length: number; color: string; metalness?: number }) {
  return (
    <mesh position={at}>
      <cylinderGeometry args={[HOLE.r, HOLE.r, length, 24, 1, true]} />
      <meshStandardMaterial color={color} roughness={metalness ? 0.5 : 0.9} metalness={metalness} side={BackSide} />
    </mesh>
  );
}

type Piece = { geometry: BufferGeometry; material: Material };
/** Raw cast aluminium, and the black steel of nuts and bushings. */
const cast = new MeshStandardMaterial({ color: "#b4b7bb", roughness: 0.36, metalness: 0.82, envMapIntensity: 2.4, emissive: "#3a3632", emissiveIntensity: 0.35 });
const steel = new MeshStandardMaterial({ color: "#1b1c1f", roughness: 0.4, metalness: 0.7, envMapIntensity: 1.6 });

/** One truck of the complete by itself, standing on its baseplate: axle along x, y up. */
function truckPieces(root: Group): Piece[] {
  root.updateWorldMatrix(true, true);
  const back = root.matrixWorld.clone().invert();
  const pieces = deckParts(root)
    .filter((p) => p.name === "TruckBase" || p.name === "TruckAxle")
    .map(({ mesh }) => {
      const m = new Matrix4().multiplyMatrices(back, mesh.matrixWorld);
      const flat = mesh.geometry.toNonIndexed();
      const [from, normal, uv] = [flat.getAttribute("position"), flat.getAttribute("normal"), flat.getAttribute("uv")];
      const [at, no, tx]: [number[], number[], number[]] = [[], [], []];
      const v = [new Vector3(), new Vector3(), new Vector3()];
      const n = new Vector3();
      for (let i = 0; i < from.count; i += 3) {
        v.forEach((p, k) => p.fromBufferAttribute(from, i + k).applyMatrix4(m));
        // The complete lies along z: this half has the one truck.
        if (v[0].z + v[1].z + v[2].z < 0) continue;
        v.forEach((p, k) => {
          at.push(p.x, p.y, p.z);
          no.push(...n.fromBufferAttribute(normal, i + k).transformDirection(m).toArray());
          if (uv) tx.push(uv.getX(i + k), uv.getY(i + k));
        });
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(at, 3));
      geometry.setAttribute("normal", new Float32BufferAttribute(no, 3));
      geometry.setAttribute("uv", new Float32BufferAttribute(tx, 2));
      // Wheels down under a board; upside down it stands on its plate.
      geometry.rotateX(Math.PI);
      geometry.computeBoundingBox();
      return { geometry, material: cast };
    });
  const box = pieces[0].geometry.boundingBox!.clone();
  for (const p of pieces) box.union(p.geometry.boundingBox!);
  const c = box.getCenter(new Vector3());
  for (const p of pieces) p.geometry.translate(-c.x, -box.min.y, -c.z);
  return pieces;
}

/** The baseplate takes the colour, as on the custom setups; the hanger stays raw. */
const baseplate = finishMaterials(TRUCK_FINISHES, (f, stock) => drilled(stock ? cast : new MeshStandardMaterial({ color: f.color, roughness: 0.38, metalness: 0.35, envMapIntensity: 1.2 }), "z", 0));

/** Rubber of the bushings. */
const rubber = new MeshStandardMaterial({ color: "#141416", roughness: 0.55, metalness: 0.05 });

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
    return g;
  }) as [BufferGeometry, BufferGeometry];
}

type Truck = {
  pieces: Piece[];
  /** Where the hardware goes, measured on the model. */
  half: number;
  axle: number;
  axleZ: number;
  /** The bolt holes of the baseplate. */
  bores: { at: Vector3; length: number }[];
  /** Where the kingpin's nut sits, and the way the pin leans. */
  nut: { at: Vector3; lean: Quaternion };
  /** The mark on each sloping face of the base. */
  marks: BufferGeometry[];
};

/** The framed mark, printed on the trucks: how wide, m. */
const MARK_WIDTH = 0.0195;

/**
 * A label that follows the round of the metal: a small grid, each point where
 * a ray from the front (`dir` 1) or the back (−1) meets the piece. Null where
 * there is no face to print on.
 */
function printOn(solid: BufferGeometry, dir: number, middle: number) {
  const [w, h] = [MARK_WIDTH, MARK_WIDTH / LOGO_RATIO["framed-black"]];
  const target = new Mesh(solid, new MeshStandardMaterial({ side: DoubleSide }));
  const g = new PlaneGeometry(w, h, 10, 6);
  const at = g.getAttribute("position");
  const [from, to, out] = [new Vector3(), new Vector3(0, 0, -dir), new Vector3()];
  for (let i = 0; i < at.count; i++) {
    // Seen from the back, right is the other way.
    const hit = new Raycaster(from.set(at.getX(i) * dir, middle + at.getY(i), dir * 0.1), to).intersectObject(target)[0];
    if (!hit?.face) return null;
    out.copy(hit.face.normal);
    if (out.z * dir < 0) out.negate();
    hit.point.addScaledVector(out, 0.00025);
    at.setXYZ(i, hit.point.x, hit.point.y, hit.point.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Where the nut presses on the bushings. The pin leans, square to the cup washer under the nut, and only fore and aft: the truck is the same on both sides. */
function kingpin(bushings: BufferGeometry) {
  const at = bushings.getAttribute("position");
  const points = Array.from(new Set(bushings.index!.array), (i) => new Vector3().fromBufferAttribute(at, i));
  const highest = (of: Vector3[]) => of.reduce((y, p) => Math.max(y, p.y), -Infinity);
  // The cup's edge, front and back: the slope between them is the pin's.
  const crown = points.filter((p) => p.y > highest(points) - 0.011);
  const back = crown.reduce((m, p) => (p.z < m.z ? p : m));
  const front = crown.reduce((m, p) => (p.z > m.z ? p : m));
  const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.atan2(front.y - back.y, front.z - back.z));
  const upright = lean.clone().invert();
  const edge = [back, front].map((p) => p.clone().applyQuaternion(upright));
  const top = highest(points.map((p) => p.clone().applyQuaternion(upright)));
  return { at: new Vector3(0, top, (edge[0].z + edge[1].z) / 2).applyQuaternion(lean), lean };
}

function buildTruck(root: Group): Truck {
  const [base, whole] = truckPieces(root);
  const [hanger, bushings] = splitBushings(whole.geometry);
  const at = whole.geometry.getAttribute("position");
  let [half, y, z, n] = [0, 0, 0, 0];
  for (let i = 0; i < at.count; i++) half = Math.max(half, Math.abs(at.getX(i)));
  for (let i = 0; i < at.count; i++) if (Math.abs(at.getX(i)) > half - 0.012) [y, z, n] = [y + at.getY(i), z + at.getZ(i), n + 1];
  // The top of the plate at its corners.
  const b = base.geometry.getAttribute("position");
  let plate = 0;
  for (let i = 0; i < b.count; i++) if (Math.abs(b.getX(i)) > 0.022) plate = Math.max(plate, b.getY(i));
  const marks = [1, -1].flatMap((dir) => printOn(base.geometry, dir, plate + 0.0072) ?? []);
  const solid = new Mesh(base.geometry, new MeshStandardMaterial({ side: DoubleSide }));
  const bores = BOLTS.map(([x, z]) => {
    const top = new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0)).intersectObject(solid)[0]?.point.y ?? plate;
    return { at: new Vector3(x, top / 2, z), length: top };
  });
  return {
    pieces: [base, { geometry: hanger, material: cast }, { geometry: bushings, material: rubber }],
    half,
    axle: y / n,
    axleZ: z / n,
    bores,
    nut: kingpin(bushings),
    marks,
  };
}

function OneTruck({ truck, mark, finish }: { truck: Truck; mark: Texture; finish: Finish }) {
  return (
    <>
      {truck.pieces.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={i === 0 ? baseplate[finish.id] : p.material} castShadow receiveShadow />
      ))}
      {/* Axle ends with their nuts */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (truck.half - 0.012), truck.axle, truck.axleZ]} rotation={[0, 0, Math.PI / 2]}>
          <mesh material={steel}>
            <cylinderGeometry args={[0.004, 0.004, 0.036, 20]} />
          </mesh>
          <mesh material={steel} position={[0, -s * 0.012, 0]} castShadow>
            <cylinderGeometry args={[0.0068, 0.0068, 0.0065, 6]} />
          </mesh>
          <mesh material={steel} position={[0, -s * 0.0075, 0]}>
            <cylinderGeometry args={[0.0074, 0.0074, 0.0012, 24]} />
          </mesh>
        </group>
      ))}
      {/* The kingpin's washer, nut and end */}
      <group position={truck.nut.at} quaternion={truck.nut.lean}>
        <mesh material={steel}>
          <cylinderGeometry args={[0.0105, 0.0105, 0.0016, 28]} />
        </mesh>
        <mesh material={steel} position={[0, 0.0038, 0]} castShadow>
          <cylinderGeometry args={[0.0074, 0.0074, 0.0062, 6]} />
        </mesh>
        <mesh material={steel} position={[0, 0.0075, 0]}>
          <cylinderGeometry args={[0.0042, 0.0044, 0.003, 18]} />
        </mesh>
      </group>
      {truck.bores.map((bore, i) => (
        <Bore key={i} {...bore} color="#2c2d30" metalness={0.4} />
      ))}
      {truck.marks.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial map={mark} transparent depthWrite={false} roughness={0.6} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} />
        </mesh>
      ))}
    </>
  );
}

const drawMark = (ctx: CanvasRenderingContext2D, logos?: Logos) => {
  ctx.clearRect(0, 0, 512, 140);
  if (logos) drawLogo(ctx, logos["framed-black"], "framed-black", 256, 70, 506);
};

/** On the shelf the two of a pair stand one behind the other; on display one over the other, in line. */
const TRUCK_HEIGHT = 0.061;
const PAIR: { shelf: Spot; display: Spot }[] = [
  { shelf: { at: [0, -TRUCK_HEIGHT / 2, 0.041], yaw: 0 }, display: { at: [0, -TRUCK_HEIGHT / 2 + 0.052, 0], yaw: 0 } },
  { shelf: { at: [0, -TRUCK_HEIGHT / 2, -0.041], yaw: 0 }, display: { at: [0, -TRUCK_HEIGHT / 2 - 0.052, 0], yaw: 0 } },
];

/** One pair in its finish. */
function TruckPair({ truck, mark, unit }: { truck: Truck; mark: Texture; unit: number }) {
  const finish = useFinish("raw-trucks", unit);
  return PAIR.map(({ shelf, display }, i) => (
    <Settle key={i} id="raw-trucks" unit={unit} home={shelf} display={display}>
      <OneTruck truck={truck} mark={mark} finish={finish} />
    </Settle>
  ));
}

function WheelSet({ unit }: { unit: number }) {
  return <Wheels finish={useFinish("ivory-wheels", unit)} />;
}

/** The pairs in stock, a finish each. */
function Trucks() {
  const source = useRef<Group>(null);
  const [truck, setTruck] = useState<Truck | null>(null);
  const mark = useDrawn(512, 140, drawMark);
  useLayoutEffect(() => {
    if (source.current) setTruck(buildTruck(source.current));
  }, []);
  return (
    <>
      <group ref={source} visible={false}>
        <Deck art="01-classic-ivory" />
      </group>
      {[-0.39, -0.13, 0.13, 0.39].map((x, unit) => (
        <Part key={x} id="raw-trucks" unit={unit} home={[x, SHELF.trucks + TRUCK_HEIGHT / 2, SHELF_MIDDLE]} box={[0.25, 0.11, 0.18]}>
          {truck && <TruckPair truck={truck} mark={mark} unit={unit} />}
        </Part>
      ))}
    </>
  );
}

/** How far the wood is from the ground the complete stands on, m. */
const DECK_MIDDLE = 0.102;
/** The deck by itself: no grip, no trucks, and the holes where they bolt on. Hangs nose up, graphic to +z. */
function BareDeck() {
  const root = useRef<Group>(null);
  /** The holes' walls: the middle of each, and how long it is. */
  const [walls, setWalls] = useState<{ at: Vector3; length: number }[]>([]);
  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    r.updateWorldMatrix(true, true);
    const back = r.matrixWorld.clone().invert();
    const faces: Mesh[] = [];
    for (const { mesh, name } of deckParts(r)) {
      if (!name.startsWith("Deck_")) mesh.visible = false;
      if (name !== "Deck_Bottom" && name !== "Deck_Top") continue;
      mesh.material = drilled(mesh.material as MeshStandardMaterial, "y", HOLE.truck);
      // The same sheet in the deck's own axes, to find where each hole goes in and out.
      const face = new Mesh(mesh.geometry, new MeshStandardMaterial({ side: DoubleSide }));
      face.matrixAutoUpdate = false;
      face.matrixWorld.multiplyMatrices(back, mesh.matrixWorld);
      faces.push(face);
    }
    setWalls(
      HOLES.flatMap(([x, z]) => {
        const ray = new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0));
        const ys = faces.flatMap((f) => {
          const hit = ray.intersectObject(f)[0];
          return hit ? [hit.point.y] : [];
        });
        return ys.length === 2 ? [{ at: new Vector3(x, (ys[0] + ys[1]) / 2, z), length: Math.abs(ys[0] - ys[1]) }] : [];
      }),
    );
  }, []);
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, DECK_MIDDLE]}>
      <group ref={root}>
        <Deck art="02-classic-outline" />
        {walls.map(({ at, length }, i) => (
          <Bore key={i} at={at} length={length} color="#6d4a2c" />
        ))}
      </group>
    </group>
  );
}

// ---- Grip tape ------------------------------------------------------------------

/** 9 × 33 in, m, with the corner that peels off. */
const GRIP = { w: 0.229, h: 0.838, round: 0.12 };

/** The sheet, cut to the shape of a board, its lower right corner rolling up off the wall. */
function gripSheet() {
  const [NX, NY] = [44, 150];
  const { w, h, round } = GRIP;
  const [at, uv, index]: [number[], number[], number[]] = [[], [], []];
  // The peel: everything past this line rolls round a cylinder of radius R.
  const dir = new Vector2(0.72, -0.69).normalize();
  const line = new Vector2(w / 2, -h / 2 + 0.105).dot(dir) - 0.052;
  const R = 0.013;
  for (let j = 0; j <= NY; j++) {
    // Rows closer together at the ends, where the outline turns.
    const y = (h / 2) * Math.sin(((j / NY) * 2 - 1) * (Math.PI / 2));
    const into = Math.max(0, Math.abs(y) - (h / 2 - round)) / round;
    const half = (w / 2) * Math.sqrt(Math.max(0, 1 - into ** 2.3));
    for (let i = 0; i <= NX; i++) {
      const x = ((i / NX) * 2 - 1) * half;
      const past = x * dir.x + y * dir.y - line;
      let [px, py, pz] = [x, y, 0];
      if (past > 0) {
        const a = Math.min(past / R, Math.PI * 0.8);
        const rest = Math.max(0, past - R * Math.PI * 0.8);
        const along = R * Math.sin(a) + rest * Math.cos(a) - past;
        px += dir.x * along;
        py += dir.y * along;
        pz = R * (1 - Math.cos(a)) + rest * Math.sin(a);
      }
      at.push(px, py, pz);
      uv.push(x / w + 0.5, y / h + 0.5);
      if (i < NX && j < NY) {
        const p = j * (NX + 1) + i;
        index.push(p, p + 1, p + NX + 1, p + 1, p + NX + 2, p + NX + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Grit: a tile of grains, most of them dark, a few that catch the light. */
function gritTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  const data = ctx.createImageData(256, 256);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = rnd() > 0.975 ? 130 + rnd() * 120 : 24 + rnd() ** 2 * 58;
    data.data.set([v, v, v * 1.03, 255], i);
  }
  ctx.putImageData(data, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(3, 11);
  t.anisotropy = 8;
  return t;
}

/** The release paper on its back, with the shop's mark. */
function drawBacking(ctx: CanvasRenderingContext2D, logos?: Logos) {
  const [W, H] = [280, 1024];
  ctx.fillStyle = "#a98a68";
  ctx.fillRect(0, 0, W, H);
  if (!logos) return;
  ctx.save();
  // Seen from behind, left and right change places.
  ctx.translate(W, 0);
  ctx.scale(-1, 1);
  ctx.globalAlpha = 0.72;
  for (let y = 128; y < H; y += 256) drawLogo(ctx, logos["framed-black"], "framed-black", W / 2, y, 150);
  ctx.restore();
}

function GripTape() {
  const backing = useDrawn(280, 1024, drawBacking);
  const { sheet, grit, paper } = useMemo(() => {
    const map = gritTexture();
    return {
      sheet: gripSheet(),
      grit: new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.2, roughness: 0.92, side: FrontSide }),
      paper: new MeshStandardMaterial({ map: backing, roughness: 0.85, side: BackSide }),
    };
  }, [backing]);
  return (
    <group>
      <mesh geometry={sheet} material={grit} castShadow />
      <mesh geometry={sheet} material={paper} />
      {/* The die-cut frame, at the tail */}
      {([[0, 0.0065, 0.044, 0.0016], [0, -0.0065, 0.044, 0.0016], [-0.0212, 0, 0.0016, 0.0146], [0.0212, 0, 0.0016, 0.0146]] as const).map(([x, y, w, h], i) => (
        <mesh key={i} position={[-0.03 + x, -GRIP.h / 2 + 0.085 + y, 0.002]}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial color="#d8d3c6" roughness={0.8} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-40} />
        </mesh>
      ))}
    </group>
  );
}

// ---- Off the panel and back ------------------------------------------------------

const PRINT_FACE = 0.076;
/** A place on the panel (right, up, out of the print) in the shop. */
const inShop = ([x, y, z]: Vec3): Vec3 => [WALL_X + PRINT_FACE + z, y, PARTS.z - x];

/** One piece in stock: hangs or stands at `home` until it is clicked, then floats in front of the camera (WallDeck.tsx `useDisplayMotion`). */
function Part({ id, unit = 0, home, box, children }: { id: PartId; unit?: number; home: Vec3; box: Vec3; children: ReactNode }) {
  const outer = useRef<Group>(null);
  const turn = useRef<Group>(null);
  const [x, y, z] = home;
  const place = useMemo(() => inShop([x, y, z]), [x, y, z]);
  const setHovered = useDisplayMotion(outer, turn, place, "part", () => {
    const s = usePartViewer.getState();
    return s.item === id && s.unit === unit;
  });
  useEffect(() => {
    const key = partKey(id, unit);
    if (outer.current) panelParts.set(key, outer.current);
    return () => void panelParts.delete(key);
  }, [id, unit]);
  return (
    <group ref={outer} position={place} rotation={[0, Math.PI / 2, 0]}>
      <group ref={turn}>
        {children}
        {/* Click target: a plain box instead of ray-testing the model. */}
        <mesh
          visible={false}
          onClick={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            setHovered(false);
            usePartViewer.getState().open(id, unit);
          }}
          onPointerOver={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <boxGeometry args={box} />
        </mesh>
      </group>
    </group>
  );
}

/** Moves what it holds from how it stands on the shelf to how it is shown on display, and back. */
function Settle({ id, unit, home, display, children }: { id: PartId; unit: number; home: Spot; display: Spot; children: ReactNode }) {
  const ref = useRef<Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    const s = usePartViewer.getState();
    const target = s.item === id && s.unit === unit ? 1 : 0;
    if (t.current === target || !ref.current) return;
    t.current = MathUtils.damp(t.current, target, 5, dt);
    if (Math.abs(t.current - target) < 1e-3) t.current = target;
    const mix = (a: number, b: number) => MathUtils.lerp(a, b, t.current);
    ref.current.position.set(mix(home.at[0], display.at[0]), mix(home.at[1], display.at[1]), mix(home.at[2], display.at[2]));
    ref.current.rotation.y = mix(home.yaw, display.yaw);
  });
  return (
    <group ref={ref} position={home.at} rotation={[0, home.yaw, 0]}>
      {children}
    </group>
  );
}

// ---- The panel ------------------------------------------------------------------

/** A shelf card: name and price, from the store's catalog. */
function Tag({ id, position }: { id: PartId; position: [number, number, number] }) {
  const p = productById(id)!;
  const map = useDrawn(640, 176, (ctx) => {
    ctx.fillStyle = "#17181b";
    ctx.fillRect(0, 0, 640, 176);
    ctx.fillStyle = COBALT;
    ctx.fillRect(0, 0, 14, 176);
    ctx.fillStyle = "#ece8df";
    ctx.textBaseline = "middle";
    ctx.font = `600 50px ${sansFont()}`;
    ctx.fillText(p.shortTitle, 44, 90, 420);
    ctx.textAlign = "right";
    ctx.font = `400 92px ${displayFont()}`;
    ctx.fillText(`$${p.price}`, 612, 94);
    ctx.textAlign = "left";
  });
  return (
    <mesh position={position} rotation={[-0.06, 0, 0]}>
      <boxGeometry args={[0.25, 0.0688, 0.002]} />
      <meshStandardMaterial map={map} roughness={0.7} />
    </mesh>
  );
}

/** A steel pin a sheet or a deck rests on. */
function Pin({ at, length }: { at: [number, number]; length: number }) {
  return (
    <mesh position={[at[0], at[1], length / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.005, 0.005, length, 12]} />
      <meshStandardMaterial color="#141516" roughness={0.5} metalness={0.85} />
    </mesh>
  );
}

function configurePrint(t: Texture | Texture[]) {
  for (const tex of Array.isArray(t) ? t : [t]) {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
  }
}

/** The skate wall's lightbox again, narrower (Store.tsx SkateZone, which also lights the wall behind both). */
function Panel({ children }: { children: ReactNode }) {
  const { z, y, width, height } = PARTS;
  const print = useTexture("/textures/skate-parts-wall.webp", configurePrint);
  return (
    <group position={[WALL_X, 0, z]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, y, 0.04]} castShadow>
        <boxGeometry args={[width, height, 0.06]} />
        <meshStandardMaterial color="#0b0c0d" roughness={0.5} />
      </mesh>
      <mesh position={[0, y, 0.075]} receiveShadow>
        <planeGeometry args={[width - 0.14, height - 0.14]} />
        <meshStandardMaterial map={print} color="#f4f4f4" emissiveMap={print} emissive="#ffffff" emissiveIntensity={0.1} roughness={0.85} />
      </mesh>
      {/* From here on, z = 0 is the face of the print. */}
      <group position={[0, 0, PRINT_FACE]}>{children}</group>
    </group>
  );
}

/** Middle of the hanging pieces, and how far each side of the panel's. */
const HANG = { y: 2.25, x: 0.28 };

/** Folded steel, with a lip at the front that takes the card. */
function Shelf({ y, id }: { y: number; id: PartId }) {
  const { depth, width, thick } = SHELF;
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, -thick / 2, (depth - 0.006) / 2]} castShadow receiveShadow>
        <boxGeometry args={[width, thick, depth - 0.006]} />
        <meshStandardMaterial color="#5a5e63" roughness={0.55} metalness={0.5} envMapIntensity={1.4} />
      </mesh>
      <mesh position={[0, -0.039, depth - 0.003]} castShadow>
        <boxGeometry args={[width, 0.078, 0.006]} />
        <meshStandardMaterial color="#2d3034" roughness={0.45} metalness={0.75} envMapIntensity={1.6} />
      </mesh>
      <Tag id={id} position={[0, -0.039, depth + 0.003]} />
    </group>
  );
}

/** The middle of a shelf, out from the print. */
const SHELF_MIDDLE = SHELF.depth / 2 + 0.01;

export function SkateParts() {
  const low = HANG.y - GRIP.h / 2;
  return (
    <>
      <Panel>
        <Pin at={[-HANG.x - 0.05, low + 0.004]} length={0.1} />
        <Pin at={[-HANG.x + 0.05, low + 0.004]} length={0.1} />
        <Tag id="black-frame-deck" position={[-HANG.x, low - 0.05, 0.01]} />
        <Pin at={[HANG.x, HANG.y + GRIP.h / 2 - 0.02]} length={0.03} />
        <Tag id="classic-grip" position={[HANG.x, low - 0.05, 0.01]} />
        <Shelf y={SHELF.trucks} id="raw-trucks" />
        <Shelf y={SHELF.wheels} id="ivory-wheels" />
      </Panel>

      {/* Its kicks curve back, clear of the print */}
      <Part id="black-frame-deck" home={[-HANG.x, HANG.y, 0.053]} box={[0.25, 0.84, 0.07]}>
        <BareDeck />
      </Part>
      <Part id="classic-grip" home={[HANG.x, HANG.y, 0.012]} box={[GRIP.w, GRIP.h, 0.03]}>
        <GripTape />
      </Part>
      <Trucks />
      {[-0.42, -0.21, 0, 0.21, 0.42].map((x, unit) => (
        <Part key={x} id="ivory-wheels" unit={unit} home={[x, SHELF.wheels + SET_HEIGHT / 2, SHELF_MIDDLE]} box={[0.16, 0.13, 0.12]}>
          <Settle id="ivory-wheels" unit={unit} home={{ at: [0, -SET_HEIGHT / 2, 0], yaw: [0.12, -0.06, 0.05, -0.08, -0.14][unit] }} display={{ at: [0, -SET_HEIGHT / 2, 0], yaw: 0 }}>
            <WheelSet unit={unit} />
          </Settle>
        </Part>
      ))}
    </>
  );
}

useTexture.preload("/textures/skate-parts-wall.webp");
