"use client";

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  FrontSide,
  LatheGeometry,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Group,
} from "three";
import { drawLogo } from "@/scenes/store/brandCanvas";
import { Deck, type DeckArtName } from "@/scenes/store/DeckArt";
import { Lightbox, Pin, PRINT_FACE, Tag, useDrawn, type Logos } from "@/scenes/store/lightbox";
import { deckParts, GRIP_FRAME } from "@/scenes/store/deckParts";
import { PARTS } from "@/scenes/store/deckPose";
import { straightRay } from "@/scenes/store/straightRay";
import { Piece, Settle, type Spot, type Vec3 } from "@/scenes/store/Piece";
import { cast, plateFinish, rubber, steel, truckInk, truckOf, type Truck } from "@/scenes/store/truck";
import { useTexture } from "@/scenes/store/useTexture";
import { printRing, wheelInk } from "@/scenes/store/wheelPrint";
import { TRUCK_FINISHES, WHEEL_COLORS, type Finish } from "@/stores/deckViewer";
import { STOCK, usePartViewer, type PartId } from "@/stores/partViewer";

/**
 * The parts panel: what the online store sells for skating besides
 * completes, between the skate wall and the cabinets, in a lightbox like the wall's.
 * Bare decks lie on three rests, one behind the other, a sheet of grip hangs beside them; the trucks and the wheels stand
 * on two shelves. Clicking a piece takes it off to float in front of the
 * camera and turn (stores/partViewer.ts), like the completes on the wall
 * (WallDeck.tsx, whose motion and stage it shares).
 *
 * The deck and the trucks are the wall completes' own (deckParts.ts). The
 * wheels and the grip are made here, after the store's photos.
 */

const WALL_X = -6;
/** Two shelves: the trucks above, the wheels below. */
const SHELF = { trucks: 1.53, wheels: 1.14, depth: 0.19, width: 1.06, thick: 0.012 };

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
const urethane = finishMaterials(WHEEL_COLORS, (f) => new MeshStandardMaterial({ color: f.color, roughness: 0.55, envMapIntensity: 0.7 }));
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
const DOWN = new Vector3(0, -1, 0);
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

/** The baseplate in each finish, with its bolt holes. */
const baseplate = finishMaterials(TRUCK_FINISHES, (f) => drilled(plateFinish(f.color), "z", 0));

type LooseTruck = Truck & { bores: { at: Vector3; length: number }[] };

/** One truck of the complete by itself (truck.ts), and the bolt holes of its plate. */
function looseTruck(root: Group): LooseTruck | null {
  const base = deckParts(root).find((p) => p.name === "TruckBase");
  const truck = base && truckOf(base.mesh.geometry);
  if (!truck) return null;
  const solid = straightRay(truck.plate);
  const bores = BOLTS.map(([x, z]) => {
    const top = solid(new Vector3(x, 1, z), DOWN)?.point.y ?? 0;
    return { at: new Vector3(x, top / 2, z), length: top };
  });
  return { ...truck, bores };
}

function OneTruck({ truck, finish }: { truck: LooseTruck; finish: Finish }) {
  return (
    <>
      <mesh geometry={truck.plate} material={baseplate[finish.id]} castShadow receiveShadow />
      <mesh geometry={truck.hanger} material={cast} castShadow receiveShadow />
      <mesh geometry={truck.bushings} material={rubber} castShadow receiveShadow />
      <mesh geometry={truck.fittings} material={steel} castShadow />
      <mesh geometry={truck.marks} material={truckInk()} />
      {truck.bores.map((bore, i) => (
        <Bore key={i} {...bore} color="#2c2d30" metalness={0.4} />
      ))}
    </>
  );
}

/** On the shelf the two of a pair stand one behind the other; on display one over the other, in line. */
const TRUCK_HEIGHT = 0.061;
const PAIR: { shelf: Spot; display: Spot }[] = [
  { shelf: { at: [0, -TRUCK_HEIGHT / 2, 0.041], yaw: 0 }, display: { at: [0, -TRUCK_HEIGHT / 2 + 0.052, 0], yaw: 0 } },
  { shelf: { at: [0, -TRUCK_HEIGHT / 2, -0.041], yaw: 0 }, display: { at: [0, -TRUCK_HEIGHT / 2 - 0.052, 0], yaw: 0 } },
];

/** One pair in its finish. */
function TruckPair({ truck, unit }: { truck: LooseTruck; unit: number }) {
  const finish = useFinish("raw-trucks", unit);
  return PAIR.map(({ shelf, display }, i) => (
    <Settle key={i} id="raw-trucks" unit={unit} home={shelf} display={display}>
      <OneTruck truck={truck} finish={finish} />
    </Settle>
  ));
}

function WheelSet({ unit }: { unit: number }) {
  return <Wheels finish={useFinish("ivory-wheels", unit)} />;
}

/** The pairs in stock, a finish each. */
function Trucks() {
  const source = useRef<Group>(null);
  const [truck, setTruck] = useState<LooseTruck | null>(null);
  useLayoutEffect(() => {
    if (source.current) setTruck(looseTruck(source.current));
  }, []);
  return (
    <>
      <group ref={source} visible={false}>
        <Deck art="01-classic-ivory" />
      </group>
      {[-0.39, -0.13, 0.13, 0.39].map((x, unit) => (
        <Part key={x} id="raw-trucks" unit={unit} home={[x, SHELF.trucks + TRUCK_HEIGHT / 2, SHELF_MIDDLE]} box={[0.25, 0.11, 0.18]}>
          {truck && <TruckPair truck={truck} unit={unit} />}
        </Part>
      ))}
    </>
  );
}

/** How far the wood is from the ground the complete stands on, m. */
const DECK_MIDDLE = 0.102;
/** The holes' walls, the same in every deck: the middle of each, and how long it is. */
let holeWalls: { at: Vector3; length: number }[] | null = null;
/** The wood of a graphic with the holes through it, by the material it is made from. */
const drilledWood = new WeakMap<object, MeshStandardMaterial>();

/** The deck by itself: no grip, no trucks, and the holes where they bolt on. Hangs nose up, graphic to +z. */
function BareDeck({ art }: { art: DeckArtName }) {
  const root = useRef<Group>(null);
  const [walls, setWalls] = useState(holeWalls);
  // A new graphic rebuilds the model.
  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    r.updateWorldMatrix(true, true);
    const back = r.matrixWorld.clone().invert();
    const faces: ReturnType<typeof straightRay>[] = [];
    for (const { mesh, name } of deckParts(r)) {
      if (!name.startsWith("Deck_")) mesh.visible = false;
      if (name !== "Deck_Bottom" && name !== "Deck_Top") continue;
      // The same sheet in the deck's own axes, to find where each hole goes in and out.
      if (!holeWalls) faces.push(straightRay(mesh.geometry, back.clone().multiply(mesh.matrixWorld)));
      const wood = mesh.material as MeshStandardMaterial;
      if (wood.userData.drilled) continue;
      if (!drilledWood.has(wood)) {
        drilledWood.set(wood, drilled(wood, "y", HOLE.truck));
        drilledWood.get(wood)!.userData.drilled = true;
      }
      mesh.material = drilledWood.get(wood)!;
    }
    holeWalls ??= HOLES.flatMap(([x, z]) => {
      const ys = faces.flatMap((f) => {
        const hit = f(new Vector3(x, 1, z), DOWN);
        return hit ? [hit.point.y] : [];
      });
      return ys.length === 2 ? [{ at: new Vector3(x, (ys[0] + ys[1]) / 2, z), length: Math.abs(ys[0] - ys[1]) }] : [];
    });
    setWalls(holeWalls);
  }, [art]);
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, DECK_MIDDLE]}>
      <group ref={root}>
        <Deck art={art} />
        {walls?.map(({ at, length }, i) => (
          <Bore key={i} at={at} length={length} color="#6d4a2c" />
        ))}
      </group>
    </group>
  );
}

/** The front deck of a rest, in the graphic chosen for it on display. */
function StockDeck({ unit }: { unit: number }) {
  const art = useFinish("black-frame-deck", unit).id as DeckArtName;
  return (
    <Settle id="black-frame-deck" unit={unit} home={{ at: [0, 0, 0], pitch: RACK.lean, roll: LYING }} display={{ at: [0, 0, 0] }}>
      <BareDeck art={art} />
    </Settle>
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

/** The four sides of the die-cut frame: middle and size. */
const FRAME_BARS = [1, -1].flatMap((s) => {
  const { w, h, line } = GRIP_FRAME;
  return [[0, (s * (h - line)) / 2, w, line], [(s * (w - line)) / 2, 0, line, h]];
});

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
      {FRAME_BARS.map(([x, y, w, h], i) => (
        <mesh key={i} position={[GRIP_FRAME.x + x, -GRIP.h / 2 + GRIP_FRAME.fromTail + y, 0.002]}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial color={GRIP_FRAME.color} roughness={0.8} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-40} />
        </mesh>
      ))}
    </group>
  );
}

// ---- Off the panel and back ------------------------------------------------------

/** A place on the panel (right, up, out of the print) in the shop. */
const inShop = ([x, y, z]: Vec3): Vec3 => [WALL_X + PRINT_FACE + z, y, PARTS.z - x];

function Part({ home: [x, y, z], ...part }: { id: PartId; unit?: number; home: Vec3; box: Vec3; children: ReactNode }) {
  const place = useMemo(() => inShop([x, y, z]), [x, y, z]);
  return <Piece kind="part" place={place} {...part} />;
}

// ---- The panel ------------------------------------------------------------------

/**
 * The rack: three shelves with the decks lying on their sides, one behind
 * the other and leaning back a little. All stand on the same shelf, so the
 * front one covers the rest but for what shows from above or from the side.
 * `y` is the middle of the decks of the top shelf.
 */
const RACK = { x: -0.14, y: 2.5, step: 0.31, deep: 0.026, front: 0.107, lean: -0.07 };
/** From the middle of a deck lying on its side down to the edge it lies on, m. */
const EDGE = 0.1035;
/** What waits behind the front deck of each rest, nearest first. */
const BEHIND: DeckArtName[][] = [
  ["05-repeat-type", "12-halftone-concrete"],
  ["06-nested-frames", "03-inverted-paper"],
  ["08-blue-label", "10-archive-stripes"],
];
/** Lying down, the name of a deck, which goes from tail to nose, reads level. */
const LYING = -Math.PI / 2;
const SHEET = { x: 0.424, y: 2.226 };
const CARDS = 1.742;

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

/** What a row of decks lies on: a shelf with a lip that keeps the front one from sliding off; with a `card`, deep enough to take it. `y` is the middle of the decks. */
function Rest({ y, card }: { y: number; card?: PartId }) {
  const { x, front } = RACK;
  const [width, thick, lip] = [0.8, 0.012, 0.006];
  // The lip: how far over the shelf it stands, and how far under.
  // Clear of the lower edge of the front deck, which leans out.
  const depth = front + 0.027;
  const [over, under] = [0.016, card ? 0.066 : thick];
  return (
    <group position={[x, y - EDGE, 0]}>
      <mesh position={[0, -thick / 2, depth / 2]} castShadow receiveShadow>
        <boxGeometry args={[width, thick, depth]} />
        <meshStandardMaterial color="#5a5e63" roughness={0.55} metalness={0.5} envMapIntensity={1.4} />
      </mesh>
      <mesh position={[0, (over - under) / 2, depth + lip / 2]} castShadow>
        <boxGeometry args={[width, over + under, lip]} />
        <meshStandardMaterial color="#2d3034" roughness={0.45} metalness={0.75} envMapIntensity={1.6} />
      </mesh>
      {card && <Tag id={card} position={[0, (over - under) / 2 - 0.006, depth + lip + 0.003]} />}
    </group>
  );
}

/** The middle of a shelf, out from the print. */
const SHELF_MIDDLE = SHELF.depth / 2 + 0.01;

export function SkateParts() {
  const rests = BEHIND.map((behind, unit) => ({ y: RACK.y - unit * RACK.step, behind }));
  return (
    <>
      {/* The wall behind it is lit in Store.tsx (SkateZone), together with the skate wall's. */}
      <Lightbox print="/textures/skate-parts-wall.webp" width={PARTS.width} height={PARTS.height} position={[WALL_X, PARTS.y, PARTS.z]} yaw={Math.PI / 2}>
        {rests.map(({ y, behind }, unit) => (
          <group key={y}>
            <Rest y={y} card={unit === rests.length - 1 ? "black-frame-deck" : undefined} />
            {behind.map((art, i) => (
              <group key={art} position={[RACK.x, y, RACK.front - (i + 1) * RACK.deep]} rotation={[RACK.lean, 0, LYING]}>
                <BareDeck art={art} />
              </group>
            ))}
          </group>
        ))}
        <Pin at={[SHEET.x, SHEET.y + GRIP.h / 2 - 0.02]} length={0.03} />
        <Tag id="classic-grip" position={[SHEET.x, CARDS, 0.01]} />
        <Shelf y={SHELF.trucks} id="raw-trucks" />
        <Shelf y={SHELF.wheels} id="ivory-wheels" />
      </Lightbox>

      {/* Its kicks curve back, clear of the print */}
      {rests.map(({ y }, unit) => (
        <Part key={unit} id="black-frame-deck" unit={unit} home={[RACK.x, y, RACK.front]} box={[0.83, 0.23, 0.07]}>
          {/* On display it stands. */}
          <StockDeck unit={unit} />
        </Part>
      ))}
      <Part id="classic-grip" home={[SHEET.x, SHEET.y, 0.012]} box={[GRIP.w, GRIP.h, 0.03]}>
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
