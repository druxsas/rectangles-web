"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import { BackSide, BoxGeometry, CustomBlending, CylinderGeometry, DoubleSide, Euler, ExtrudeGeometry, Float32BufferAttribute, Matrix4, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, Path, PlaneGeometry, RepeatWrapping, ShaderMaterial, Shape, Vector2, type BufferGeometry, type Group, type Texture } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BackHalo } from "@/scenes/store/BackHalo";
import { MUSIC } from "@/scenes/store/deckPose";
import { Piece, Settle, type Spot, type Vec3 } from "@/scenes/store/Piece";
import { configurePrint, Lightbox, PRINT_FACE, Tag } from "@/scenes/store/lightbox";
import { useTexture } from "@/scenes/store/useTexture";
import { usePartViewer, type PartId } from "@/stores/partViewer";

/**
 * The music panel: what the online store sells for listening besides the
 * record crate, in a lightbox over it, to the left of the turntable. The two
 * Sessions stand on a shelf in their sleeves, their other copies behind; the
 * Night Shift cassettes have a shelf of their own, spines out; the slipmats lie
 * in a pile, one stood up behind it, and the styluses are in their boxes. Clicking one
 * takes it off to float in front of the camera and turn (Piece.tsx), like
 * the skate parts across the shop.
 *
 * Real size (m). On the panel x runs to the right, y is the height from the
 * floor and z = 0 is the face of the print.
 */
const WALL_X = 6;


/** The pictures, made by scripts/build-music-panel.mjs: drawing them here kept visitors waiting. */
const art = (name: string) => `/textures/music/${name}.webp`;

function configureMoulding(t: Texture | Texture[]) {
  const [skin, grain] = t as Texture[];
  configurePrint(skin);
  grain.wrapS = grain.wrapT = RepeatWrapping;
  grain.anisotropy = 8;
  grain.repeat.set(4, 6.8);
}

function configureRelief(t: Texture | Texture[]) {
  for (const tex of Array.isArray(t) ? t : [t]) {
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.set(2, 2);
  }
}

/** Always the same scatter, -1 to 1: nobody lines stock up to the millimetre. */
const scatter = (i: number) => ((Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1);

// ---- Records --------------------------------------------------------------------

type Volume = "01" | "02";
const SLEEVE = 0.315;
const RECORD = { r: 0.1505, label: 0.05, hole: 0.0036, thick: 0.002 };

/** A flat ring standing up, facing ±z, with its picture laid square across it. */
function Disc({ r, hole, thick, face, back = face, edge }: { r: number; hole: number; thick: number; face: MeshStandardMaterial; back?: MeshStandardMaterial; edge: MeshStandardMaterial }) {
  return (
    <>
      <mesh position={[0, 0, thick / 2]} material={face} castShadow receiveShadow>
        <ringGeometry args={[hole, r, 96]} />
      </mesh>
      <mesh position={[0, 0, -thick / 2]} rotation={[0, Math.PI, 0]} material={back}>
        <ringGeometry args={[hole, r, 96]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={edge}>
        <cylinderGeometry args={[r, r, thick, 96, 1, true]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[hole, hole, thick, 20, 1, true]} />
        <meshStandardMaterial color="#1a1a1b" roughness={0.8} side={BackSide} />
      </mesh>
    </>
  );
}

const vinylEdge = new MeshStandardMaterial({ color: "#0a0a0b", roughness: 0.3 });

const IN_SLEEVE: Spot = { at: [0, SLEEVE / 2, -0.0002] };

/** A sleeve standing at y = 0 with its record inside, which slides out to the right when asked for on display (partViewer `out`). */
function Album({ volume }: { volume: Volume }) {
  const [cover, back, label, face] = useTexture([`sessions-${volume}`, `sessions-${volume}-back`, `label-${volume}`, "record"].map(art), configurePrint);
  const vinyl = useMemo(() => new MeshStandardMaterial({ map: face, roughness: 0.27, metalness: 0.05, envMapIntensity: 1.6 }), [face]);
  return (
    <group>
      <Settle id={`sessions-${volume}`} home={IN_SLEEVE} display={IN_SLEEVE} out={{ at: [0.322, SLEEVE / 2, -0.0002] }}>
        <group rotation={[0, 0, volume === "01" ? -0.05 : 0]}>
          <Disc r={RECORD.r} hole={RECORD.hole} thick={RECORD.thick} face={vinyl} edge={vinylEdge} />
          {[0, Math.PI].map((yaw) => (
            <group key={yaw} rotation={[0, yaw, 0]}>
              <mesh position={[0, 0, RECORD.thick / 2 + 0.0002]} receiveShadow>
                <ringGeometry args={[RECORD.hole, RECORD.label, 72]} />
                <meshStandardMaterial map={label} roughness={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      </Settle>
      {/* Two boards of card with the record between them, closed at the left. */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, SLEEVE / 2, s * 0.0022]} castShadow receiveShadow>
          <boxGeometry args={[SLEEVE, SLEEVE, 0.0014]} />
          {[0, 1, 2, 3, 4, 5].map((i) => ((i === 4 && s === 1) || (i === 5 && s === -1) ? <meshStandardMaterial key={i} attach={`material-${i}`} map={s === 1 ? cover : back} roughness={0.82} /> : <meshStandardMaterial key={i} attach={`material-${i}`} color="#cdc6b7" roughness={0.88} />))}
        </mesh>
      ))}
      <mesh position={[-SLEEVE / 2 + 0.0008, SLEEVE / 2, 0]}>
        <boxGeometry args={[0.0016, SLEEVE, 0.0044]} />
        <meshStandardMaterial color="#cdc6b7" roughness={0.88} />
      </mesh>
    </group>
  );
}

// ---- Slipmat --------------------------------------------------------------------

const MAT = { r: 0.148, thick: 0.0025 };

function Slipmat() {
  const [map, plain] = useTexture(["slipmat", "felt-plain"].map(art), configurePrint);
  const relief = useTexture(art("felt"), configureRelief);
  const [face, back] = useMemo(() => {
    const cloth = { bumpMap: relief, bumpScale: 1.4, roughness: 1, envMapIntensity: 0.5 };
    return [new MeshStandardMaterial({ map, ...cloth }), new MeshStandardMaterial({ map: plain, ...cloth })];
  }, [map, plain, relief]);
  const edge = useMemo(() => new MeshStandardMaterial({ color: "#19191a", roughness: 1 }), []);
  return <Disc r={MAT.r} hole={0.0042} thick={MAT.thick} face={face} back={back} edge={edge} />;
}

/** The pile: how many, and how far out its middle is. */
const PILE = { count: 14, z: 0.176 };

/** Slipmats one on top of another, the framed mark up. */
function Pile() {
  const map = useTexture(art("slipmat"), configurePrint);
  const layers = useMemo(() => {
    const discs = Array.from({ length: PILE.count }, (_, i) => {
      const light = i % 2 ? 1 : 0.62;
      const disc = new CylinderGeometry(MAT.r, MAT.r, MAT.thick, 72).translate(scatter(i + 21) * 0.0022, (i + 0.5) * (MAT.thick + 0.0004), scatter(i + 33) * 0.0022);
      return disc.setAttribute("color", new Float32BufferAttribute(new Float32Array(disc.getAttribute("position").count * 3).fill(light), 3));
    });
    return mergeGeometries(discs);
  }, []);
  return (
    <group>
      <mesh geometry={layers} castShadow receiveShadow>
        <meshStandardMaterial color="#2a2a2c" roughness={1} vertexColors />
      </mesh>
      <mesh position={[0, PILE.count * (MAT.thick + 0.0004) + 0.0003, 0]} rotation={[-Math.PI / 2, 0, 0.12]} receiveShadow>
        <circleGeometry args={[MAT.r, 96]} />
        <meshStandardMaterial map={map} roughness={1} envMapIntensity={0.5} />
      </mesh>
    </group>
  );
}

// ---- Stylus ---------------------------------------------------------------------

const BOX = { w: 0.082, h: 0.066, d: 0.046 };

/** The boxes on the shelf, two high and two deep, but for the one that is the piece. */
const BOXES = { across: 5, apart: 0.0885, front: 0.079 };
const boxAt = (column: number, row: number, behind = 0): Vec3 => [(column - (BOXES.across - 1) / 2) * BOXES.apart, row * (BOX.h + 0.0002), BOXES.front - behind * (BOX.d + 0.003)];
const PICKED = boxAt(3, 1);

/** The rest of the boxes, closed. */
function BoxStock({ print }: { print: Texture }) {
  const [boxes, prints] = useMemo(() => {
    const at: Matrix4[] = [];
    for (const behind of [0, 1])
      for (const row of [0, 1])
        for (let column = 0; column < BOXES.across; column++) {
          if (!behind && row === 1 && column === 3) continue;
          at.push(new Matrix4().makeRotationY(scatter(column + row * 7 + behind * 13) * 0.022).setPosition(...boxAt(column, row, behind)));
        }
    const all = (make: () => BufferGeometry) => mergeGeometries(at.map((m) => make().applyMatrix4(m)));
    return [
      all(() => new RoundedBoxGeometry(BOX.w, BOX.h, BOX.d, 2, 0.0012).translate(0, BOX.h / 2, 0)),
      all(() => new PlaneGeometry(BOX.w - 0.0026, BOX.h - 0.0026).translate(0, BOX.h / 2, BOX.d / 2 + 0.0002)),
    ];
  }, []);
  return (
    <>
      <mesh geometry={boxes} castShadow receiveShadow>
        <meshStandardMaterial color="#1c1b1e" roughness={0.8} />
      </mesh>
      <mesh geometry={prints} receiveShadow>
        <meshStandardMaterial map={print} roughness={0.8} />
      </mesh>
    </>
  );
}

const CARD_THICK = 0.001;
const LID_DOWN: Spot = { at: [0, BOX.h, -BOX.d / 2] };
const LID_UP: Spot = { at: [0, BOX.h, -BOX.d / 2], pitch: -1.95 };

/** A box standing at y = 0, empty but for the foam the stylus lies on; its lid opens when asked for on display (partViewer `out`). */
function StylusBox({ print, back }: { print: Texture; back: Texture }) {
  const [outside, inner] = useMemo(() => [new MeshStandardMaterial({ color: "#1c1b1e", roughness: 0.8 }), new MeshStandardMaterial({ color: "#cfc6b4", roughness: 0.9 })], []);
  const { w, h, d } = BOX;
  const t = CARD_THICK;
  /** A side of the box: dark card, light within. */
  const side = (at: Vec3, size: Vec3, inward: Vec3) => (
    <group key={at.join()} position={at}>
      <mesh material={outside} castShadow receiveShadow>
        <boxGeometry args={size} />
      </mesh>
      <mesh material={inner} position={inward.map((v) => v * t * 0.3) as Vec3}>
        <boxGeometry args={size.map((v, k) => (inward[k] ? v * 0.6 : v - t * 1.2)) as Vec3} />
      </mesh>
    </group>
  );
  return (
    <group>
      {side([0, h / 2, d / 2 - t / 2], [w, h - t, t], [0, 0, -1])}
      {side([0, h / 2, -d / 2 + t / 2], [w, h - t, t], [0, 0, 1])}
      {side([w / 2 - t / 2, h / 2, 0], [t, h - t, d - t * 2], [-1, 0, 0])}
      {side([-w / 2 + t / 2, h / 2, 0], [t, h - t, d - t * 2], [1, 0, 0])}
      {side([0, t / 2, 0], [w, t, d], [0, 1, 0])}
      {([[print, 1], [back, -1]] as const).map(([map, s]) => (
        <mesh key={s} position={[0, h / 2, s * (d / 2 + 0.0002)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[w - 0.0026, h - 0.0026]} />
          <meshStandardMaterial map={map} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, FOAM / 2 + t, 0]} receiveShadow>
        <boxGeometry args={[w - t * 2.4, FOAM, d - t * 2.4]} />
        <meshStandardMaterial color="#29292c" roughness={1} />
      </mesh>
      <Settle id="needle-stylus" home={LID_DOWN} display={LID_DOWN} out={LID_UP} pace={[9, 4]}>
        {side([0, -t / 2, d / 2], [w, t, d], [0, -1, 0])}
        {side([0, -0.0065, d - t * 1.8], [w - 0.006, 0.012, t * 0.7], [0, 0, -1])}
      </Settle>
    </group>
  );
}
const FOAM = 0.02;
/** The stylus on its foam, and held over the open box. */
const STYLUS_IN: Spot = { at: [0.0034, FOAM + CARD_THICK, 0] };
const STYLUS_OUT: Spot = { at: [0.002, BOX.h + 0.008, 0.008], yaw: -0.4 };

/** A solid from its outline, seen from the side or the front, `depth` thick and centred. */
function solid(points: [number, number][], depth: number, bevel: number, holes: [number, number][][] = []) {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  for (const hole of holes) {
    const h = new Shape();
    hole.forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y)));
    shape.holes.push(h);
  }
  const g = new ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}

/** The cartridge with its needle, after the product's photo. The needle points to +x; it rests on it at y = 0. */
function Cartridge() {
  const { body, deck, guard, shell, dark, ivory, metal } = useMemo(
    () => ({
      // From the side: the long slope down to the needle, flat behind.
      body: solid([[-0.017, 0.0042], [-0.017, 0.0168], [-0.0005, 0.0192], [0.0148, 0.0096], [0.0165, 0.0046], [0.012, 0.0036]], 0.0172, 0.0007),
      // The raised plate on top of the slope.
      deck: solid([[0.0006, 0.0194], [0.0014, 0.0201], [0.0142, 0.0112], [0.0143, 0.0101]], 0.0118, 0.0002),
      // From the front: a bridge over the needle.
      guard: solid([[-0.0094, 0.0012], [-0.0082, 0.0086], [0.0082, 0.0086], [0.0094, 0.0012], [0.0052, 0.0012], [0.0046, 0.0052], [-0.0046, 0.0052], [-0.0052, 0.0012]], 0.0066, 0.0005),
      shell: new MeshStandardMaterial({ color: "#2f2f34", roughness: 0.5, metalness: 0.15, envMapIntensity: 2 }),
      dark: new MeshStandardMaterial({ color: "#0c0c0e", roughness: 0.7 }),
      ivory: new MeshStandardMaterial({ color: "#d8cdb4", roughness: 0.45 }),
      metal: new MeshStandardMaterial({ color: "#c9ccd0", roughness: 0.25, metalness: 0.9, envMapIntensity: 1.8 }),
    }),
    [],
  );
  const slot = useMemo(() => new BoxGeometry(0.0062, 0.0042, 0.0004), []);
  return (
    <group>
      <mesh geometry={body} material={shell} castShadow receiveShadow />
      <mesh geometry={deck} material={dark} />
      <mesh geometry={guard} material={ivory} position={[0.0182, 0.0004, 0]} rotation={[0, Math.PI / 2, 0]} castShadow />
      {/* The mount: two lugs over the back, and the plug behind */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[-0.0095, 0.0194, s * 0.0062]} material={shell} castShadow>
          <boxGeometry args={[0.013, 0.0034, 0.003]} />
        </mesh>
      ))}
      <mesh position={[-0.0212, 0.0118, 0]} material={shell} castShadow>
        <boxGeometry args={[0.0088, 0.0062, 0.0098]} />
      </mesh>
      <mesh position={[-0.0252, 0.0158, 0.0022]} material={shell} castShadow>
        <boxGeometry args={[0.0112, 0.0028, 0.0034]} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} geometry={slot} material={dark} position={[-0.0112, 0.0088, s * 0.0087]} />
      ))}
      {/* The needle: a thin tube coming down from under the guard, and the diamond */}
      <mesh position={[0.0206, 0.0033, 0]} rotation={[0, 0, Math.PI / 2 - 0.42]} material={metal}>
        <cylinderGeometry args={[0.0006, 0.0008, 0.0104, 14]} />
      </mesh>
      <mesh position={[0.0252, 0.00085, 0]} rotation={[Math.PI, 0, 0]} material={metal}>
        <coneGeometry args={[0.0007, 0.0017, 8]} />
      </mesh>
    </group>
  );
}

// ---- Cassette -------------------------------------------------------------------

/** The case, after the product's photo: wider than a common one, so the tape shows beside the card. */
const CASE = { w: 0.1, h: 0.109, d: 0.0195 };

/** Where the lights of the photo's studio are, for what has to shine: they stay with the viewer. */
const STUDIO = `const vec3 WINDOW = vec3(-0.6008, 0.4506, 0.6609); const vec3 ABOVE = vec3(0.0964, 0.9645, 0.2411); const vec3 RIM = vec3(0.9488, 0.0999, 0.2996);
vec3 studio(vec3 r) {
  vec3 light = vec3(0.10, 0.10, 0.125) * (0.6 + 0.4 * r.y);
  light += vec3(1.0, 0.94, 0.86) * 2.6 * smoothstep(0.80, 0.98, dot(r, WINDOW));
  light += vec3(0.84, 0.88, 1.0) * 2.0 * smoothstep(0.72, 0.99, dot(r, ABOVE));
  light += vec3(0.78, 0.82, 1.0) * 1.5 * smoothstep(0.84, 0.99, dot(r, RIM));
  return light;
}`;

/**
 * Clear plastic is seen by what it mirrors: a warm window up at the left, a
 * cool one overhead and a rim at the right, as in the product's photo. They stay
 * with the viewer, so the light runs along the case as it turns. `body` is how
 * much plastic one looks through: milky, and dark where it turns away.
 */
const plastic = (body: number, shine: number) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // Light over what is behind, and shade on it, in one go.
    premultipliedAlpha: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: { body: { value: body }, shine: { value: shine } },
    vertexShader: `varying vec3 vN; varying vec3 vView; varying vec3 vAt;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = -at.xyz;
  vAt = position;
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: `uniform float body; uniform float shine; varying vec3 vN; varying vec3 vView; varying vec3 vAt;
${STUDIO}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vView);
  if (dot(n, v) < 0.0) n = -n;
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float away = 1.0 - facing;
  float mirror = shine + (1.0 - shine) * pow(away, 4.0) * 0.6;
  // Moulded, not ground: the light breaks up a little along it.
  float along = 0.8 + 0.2 * sin(vAt.x * 260.0 + vAt.y * 190.0) * sin(vAt.y * 83.0 - vAt.x * 61.0);
  vec3 lit = studio(reflect(-v, n)) * mirror * mix(1.0, along, step(0.01, body));
  lit += vec3(0.50, 0.52, 0.62) * body * (0.35 + 0.65 * n.y * n.y);
  float shade = clamp(body * 0.8 + pow(away, 2.0) * 0.3, 0.0, 0.8);
  gl_FragColor = vec4(lit, shade);
  #include <colorspace_fragment>
}`,
  });
/** The faces of the case, its walls seen on end, and what is moulded in them. */
const PLASTIC = { face: plastic(0, 0.02), wall: plastic(0.11, 0.085), mould: plastic(0.17, 0.24) };

type Bar = [at: Vec3, size: Vec3, round?: number];
type Bars = Record<keyof typeof PLASTIC, Bar[]>;
/** Where the lid turns: along the back of the spine. */
const HINGE: Vec3 = [-CASE.w / 2 + 0.0006, 0, -CASE.d / 2 + 0.0006];
/** How far the lid opens, and the tape's size, m. */
const OPEN = 2.25;
const TAPE = { w: 0.055, h: 0.0935, d: 0.0088 };
/** The hubs, from the middle of the tape. */
const HUB = { x: 0.0071, y: 0.0199 };

/** Where the middle of the tape is in the case. */
const TAPE_X = 0.0143;

/** The case in its two halves: the lid, with the spine, and the tray the cassette lies in. */
const [LID, TRAY]: Bars[] = (() => {
  const { w, h, d } = CASE;
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const t = 0.0021;
  const ends = [1, -1];
  return [
    {
      face: [
        [[0, 0, z - 0.0006], [w, h, 0.0012], 0.0005],
        [[-x + 0.0006, 0, -0.0006], [0.0012, h, d - 0.0012], 0.0005],
      ],
      wall: [],
      mould: [
        // The lip all round, the hinge beside the spine, and where it closes at the other end.
        ...ends.map((a): Bar => [[0, a * (y - 0.0005), z - 0.001], [w - 0.001, 0.001, 0.002]]),
        ...ends.map((a): Bar => [[0, a * (y - t - 0.0006), z - 0.0015], [w - 0.004, 0.0008, 0.0014]]),
        [[-x + 0.0021, 0, z - 0.0007], [0.0009, h - 0.001, 0.0012]],
        [[-x + 0.0037, 0, z - 0.0007], [0.0006, h - 0.001, 0.0012]],
        [[x - 0.0006, 0, z - 0.0008], [0.0012, h - 0.001, 0.0016]],
        // The catches along both ends.
        ...ends.flatMap((a) => [-0.0235, 0.0065, 0.033].map((at): Bar => [[at, a * (y - 0.0017), z - 0.0016], [0.0058, 0.0013, 0.0016]])),
        ...ends.flatMap((a) => [-0.036, -0.008, 0.02, 0.043].map((at): Bar => [[at, a * (y - 0.0017), z - 0.0016], [0.0006, 0.0022, 0.0016]])),
      ],
    },
    {
      face: [[[0.0008, 0, -z + 0.0006], [w - 0.0016, h, 0.0012], 0.0005]],
      wall: [
        ...ends.map((a): Bar => [[0.0008, a * (y - t / 2 - 0.0002), -0.0012], [w - 0.0026, t, d - 0.003], 0.0006]),
        [[x - t / 2 - 0.0002, 0, -0.0012], [t, h - t * 2 - 0.0008, d - 0.003], 0.0006],
      ],
      mould: [
        [[x - 0.0044, 0, z - 0.0034], [0.0008, h - 0.006, 0.0014]],
        ...ends.map((a): Bar => [[0.0008, a * (y - 0.0005), -z + 0.0008], [w - 0.002, 0.001, 0.0016]]),
        [[x - 0.0006, 0, -z + 0.0008], [0.0012, h - 0.001, 0.0016]],
        ...ends.map((a): Bar => [[x - 0.0034, a * 0.029, z - 0.0045], [0.0036, 0.0022, 0.003]]),
        // The pegs that hold the tape by its hubs.
        ...ends.map((a): Bar => [[TAPE_X + HUB.x, a * HUB.y, -0.0052], [0.005, 0.005, 0.004], 0.0022]),
      ],
    },
  ];
})();

const joined = new Map<Bar[], BufferGeometry>();
/** All the bars of one material as a single piece, their edges rounded: that is where the light catches. */
function barsGeometry(bars: Bar[]) {
  if (!joined.has(bars)) joined.set(bars, mergeGeometries(bars.map(([at, size, round]) => new RoundedBoxGeometry(...size, 3, round ?? Math.min(...size) * 0.45).translate(...at))));
  return joined.get(bars)!;
}

/** The shade inside the case: under its rim all round, and beside the card, which stands over the tape. `fold` is where the card ends, 0-1 across; it goes as the lid opens. */
const inside = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { size: { value: [1, 1] }, fold: { value: 0.5 }, shut: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec2 size; uniform float fold; uniform float shut; varying vec2 vUv;
void main() {
  vec2 rim = min(vUv, 1.0 - vUv) * size;
  float past = (vUv.x - fold) * size.x;
  float dark = 0.5 * exp(-rim.y / 0.0035) + 0.4 * exp(-rim.x / 0.003) + 0.55 * step(0.0, past) * exp(-past / 0.0028);
  gl_FragColor = vec4(vec3(0.0), min(dark, 0.75) * shut);
}`,
});

/** Half a case: its clear pieces, over what is inside. */
function Clear({ bars, order }: { bars: Bars; order: number }) {
  return (["wall", "mould", "face"] as const).map((part, i) => bars[part].length > 0 && <mesh key={part} material={PLASTIC[part]} geometry={barsGeometry(bars[part])} renderOrder={order + (i + 1) / 10} />);
}

const LID_SHUT: Spot = { at: HINGE };
const LID_OPEN: Spot = { at: HINGE, yaw: -OPEN };
const CARD = { left: -CASE.w / 2 + 0.0026, right: 0.0165, h: CASE.h - 0.0112, z: CASE.d / 2 - 0.0024 };
/** Where the tape ends in the case. */
const STRIP = { right: TAPE_X + TAPE.w / 2 };
const TAPE_IN: Spot = { at: [TAPE_X, 0, 0.0006] };
const TAPE_OUT: Spot = { at: [0.089, 0, 0.016] };
inside.uniforms.size.value = [STRIP.right - CARD.left, CARD.h];
inside.uniforms.fold.value = (CARD.right - CARD.left) / (STRIP.right - CARD.left);

/**
 * The cassette itself, modelled after the one in the product's photo and
 * standing as it does there: the side that is played to the right. Its middle
 * is the origin; both faces are the same but for their label, one the other turned over. The shade
 * in its corners is in its picture (scripts/music-art.js drawTapeShell, which
 * has these measures too).
 */
const FACE = {
  hub: 0.0054,
  window: { x: 0.0085, w: 0.0076, h: 0.0206 },
  /** The thicker part, where the player's head goes in. */
  head: { x: 0.0185, y: 0.028, flare: 0.0024, high: 0.0011 },
  panel: { x: [-0.0262, 0.0166], y: 0.0432, cut: 0.0022, high: 0.0004 },
  round: { x: 0.0236, y: 0.0214, r: 0.0017 },
  square: { x: 0.0232, y: 0.0124, w: 0.0028, h: 0.0034 },
  screw: { x: 0.0243, y: 0.0432, r: 0.0016 },
};

type Points = [x: number, y: number][];
const outline = (points: Points) => new Shape(points.map(([x, y]) => new Vector2(x, y)));
const circle = (x: number, y: number, r: number) => new Path().absarc(x, y, r, 0, Math.PI * 2, true);
/** A rectangle with round corners; `right` is what its right side does on the way up. */
function slab<T extends Path>(to: T, x: number, y: number, w: number, h: number, r: number, right?: (edge: number) => void): T {
  const [a, b, c, e] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
  to.moveTo(a + r, c).lineTo(b - r, c).quadraticCurveTo(b, c, b, c + r);
  right?.(b);
  to.lineTo(b, e - r).quadraticCurveTo(b, e, b - r, e).lineTo(a + r, e).quadraticCurveTo(a, e, a, e - r).lineTo(a, c + r).quadraticCurveTo(a, c, a + r, c);
  return to;
}
const both = (make: (side: number) => Path) => [1, -1].map(make);

/**
 * The side that is played: a slot from corner to corner, with the tape running
 * along it from roller to roller, behind the posts that part it into a wide
 * opening in the middle, two small ones and two long ones.
 */
const SLOT = { reach: 0.0378, high: 0.0052, deep: 0.0021 };
const POSTS = [0.0081, 0.0143].flatMap((y) => [y, -y]);
const ROLLER = { y: 0.0352, r: 0.0017 };
/** How far in from the edge the tape runs at `y`: pressed out in the middle, slack between the posts, and round the rollers at the ends. */
const runsAt = (y: number) => {
  const past = Math.max(0, Math.abs(y) - ROLLER.y);
  return -0.00085 - 0.0004 * (y / ROLLER.y) ** 2 - 0.00011 * (1 - Math.cos((y / 0.0124) * Math.PI * 2)) - (past ** 2 / ROLLER.r) * 0.6;
};

/** The moulded pieces of one face. Made on first use, and shared by the two. */
let mouldings: Record<"plate" | "core" | "seam" | "panel" | "head" | "lip" | "hub" | "reelFull" | "reelEmpty" | "run" | "screw" | "cross", BufferGeometry> | null = null;
function tapeMouldings() {
  if (mouldings) return mouldings;
  const { hub, window: pane, head, panel, round, square, screw } = FACE;
  const hubs = () => both((s) => circle(HUB.x, s * HUB.y, hub));
  const guides = () => [...both((s) => circle(round.x, s * round.y, round.r)), ...both((s) => slab(new Path(), square.x, s * square.y, square.w, square.h, 0.0006))];
  const opening = () => slab(new Path(), pane.x, 0, pane.w, pane.h, 0.0007);
  const withHoles = (shape: Shape, holes: Path[]) => {
    shape.holes.push(...holes);
    return shape;
  };
  const press = (shape: Shape, depth: number, bevel: number, holes: Path[] = []) => {
    shape.holes.push(...holes);
    return new ExtrudeGeometry(shape, { depth: depth - bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 28 });
  };
  const body = (inset: number) => slab(new Shape(), 0, 0, TAPE.w - inset, TAPE.h - inset, 0.0022);
  /** The middle of the shell, open where the player's heads come in. */
  const core = (inset: number) => {
    const shape = new Shape();
    return slab(shape, 0, 0, TAPE.w - inset, TAPE.h - inset, 0.0022, (edge) => {
      const floor = TAPE.w / 2 - SLOT.deep;
      shape.lineTo(edge, -SLOT.reach).lineTo(floor, -SLOT.reach).lineTo(floor, SLOT.reach).lineTo(edge, SLOT.reach);
    });
  };
  const run = new PlaneGeometry(0.0038, SLOT.reach * 2 - 0.0004, 1, 160).rotateY(Math.PI / 2);
  const along = run.getAttribute("position");
  for (let i = 0; i < along.count; i++) along.setX(i, runsAt(along.getY(i)));
  run.computeVertexNormals();
  const [left, right] = panel.x;
  const { cut } = panel;
  const edge = TAPE.w / 2 - 0.0002;
  // The hub: a ring with six teeth that point in.
  const ring = new Shape();
  ring.absarc(0, 0, hub - 0.0004, 0, Math.PI * 2, false);
  const teeth: Points = [];
  for (let k = 0; k < 6; k++)
    for (const [turn, r] of [[-0.42, 0.0041], [-0.21, 0.0041], [-0.13, 0.0041], [-0.16, 0.0029], [0.16, 0.0029], [0.13, 0.0041], [0.21, 0.0041], [0.42, 0.0041]]) {
      const angle = (k * Math.PI) / 3 + turn;
      teeth.push([Math.cos(angle) * r, Math.sin(angle) * r]);
    }
  ring.holes.push(new Path(teeth.reverse().map(([x, y]) => new Vector2(x, y))));
  const reel = (r: number) => {
    const wound = new Shape();
    wound.absarc(0, 0, r, 0, Math.PI * 2, false);
    wound.holes.push(circle(0, 0, hub - 0.0003));
    return new ExtrudeGeometry(wound, { depth: 0.0038, bevelEnabled: false, curveSegments: 48 });
  };
  const lip = new Shape();
  lip.absarc(0, 0, hub + 0.0013, 0, Math.PI * 2, false);
  mouldings = {
    // From inside the core out, so that nothing shows where they meet.
    plate: press(body(0), 0.0018, 0.0005, [...hubs(), ...guides(), opening(), ...both((s) => circle(screw.x, s * screw.y, screw.r)), ...both((s) => circle(-screw.x, s * screw.y, screw.r))]),
    core: new ExtrudeGeometry(withHoles(core(0), [...hubs(), ...guides(), opening()]), { depth: SLOT.high / 2 - 0.00015, bevelEnabled: false, curveSegments: 28 }),
    run,
    seam: press(core(0.0008), 0.0006, 0.0001, hubs()),
    panel: press(outline([[left + cut, -panel.y], [right - cut, -panel.y], [right, cut - panel.y], [right, panel.y - cut], [right - cut, panel.y], [left + cut, panel.y], [left, panel.y - cut], [left, cut - panel.y]]), panel.high + 0.0006, 0.0003, [...hubs(), opening(), ...both((s) => circle(-screw.x, s * screw.y, screw.r + 0.0003))]),
    head: press(outline([[head.x, -head.y], [edge, -head.y - head.flare], [edge, head.y + head.flare], [head.x, head.y]]), head.high + 0.0006, 0.0005, guides()),
    lip: press(lip, 0.0008, 0.0003, [circle(0, 0, hub)]),
    hub: press(ring, 0.0062, 0.0002),
    reelFull: reel(0.0152),
    reelEmpty: reel(0.013),
    screw: new CylinderGeometry(screw.r - 0.0002, screw.r - 0.0001, 0.0012, 24).rotateX(Math.PI / 2),
    cross: mergeGeometries([new BoxGeometry(0.0018, 0.00042, 0.0002), new BoxGeometry(0.00042, 0.0018, 0.0002)]),
  };
  // Their pictures are laid square across the whole tape, whatever the piece.
  for (const name of ["plate", "core", "panel", "head", "lip"] as const) {
    const [at, uv] = [mouldings[name].getAttribute("position"), mouldings[name].getAttribute("uv")];
    if (name !== "lip") for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / TAPE.w + 0.5, at.getY(i) / TAPE.h + 0.5);
  }
  return mouldings;
}

/**
 * The tape itself: oxide brown, and glossy along its length only, so that light
 * draws a band across it that moves as it turns; on a reel, `wound`, it fans out.
 */
const magnetic = (wound: boolean) =>
  new ShaderMaterial({
    side: DoubleSide,
    defines: wound ? { WOUND: 1 } : {},
    vertexShader: `varying vec3 vN; varying vec3 vView; varying vec3 vAlong; varying float vR;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vView = -at.xyz;
  #ifdef WOUND
  vAlong = normalMatrix * vec3(-position.y, position.x, 0.0) * 100.0;
  #else
  vAlong = normalMatrix * vec3(0.0, 1.0, 0.0);
  #endif
  vR = length(position.xy);
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: `varying vec3 vN; varying vec3 vView; varying vec3 vAlong; varying float vR;
${STUDIO}
float band(vec3 along, vec3 v, vec3 light, float tight) {
  float off = dot(along, normalize(light + v));
  return pow(max(0.0, 1.0 - off * off), tight);
}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vView);
  if (dot(n, v) < 0.0) n = -n;
  vec3 along = normalize(vAlong - n * dot(vAlong, n));
  float turns = 1.0;
  #ifdef WOUND
  turns = 0.9 + 0.1 * sin(vR * 21000.0) * sin(vR * 7300.0);
  #endif
  vec3 brown = vec3(0.066, 0.034, 0.021) * (0.55 + 0.45 * n.z) * turns;
  vec3 shine = vec3(1.0, 0.77, 0.60) * (0.36 * band(along, v, WINDOW, 170.0) + 0.03 * band(along, v, WINDOW, 14.0));
  shine += vec3(1.0, 0.82, 0.68) * 0.16 * band(along, v, RIM, 420.0);
  float graze = 0.028 + 0.35 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
  gl_FragColor = vec4(brown + shine * turns * (0.4 + 0.6 * clamp(dot(n, v), 0.0, 1.0)) + studio(reflect(-v, n)) * vec3(1.0, 0.80, 0.64) * graze, 1.0);
  #include <colorspace_fragment>
}`,
  });
const ribbon = magnetic(false);
const wound = magnetic(true);
const felt = new MeshStandardMaterial({ color: "#a98a63", roughness: 1 });
/** The window over it, glossier than the case. */
const pane = plastic(0, 0.06);
const hollow = new MeshStandardMaterial({ color: "#0d0b0a", roughness: 0.9, envMapIntensity: 0.2 });
const hubPlastic = new MeshStandardMaterial({ color: "#d9d5ca", roughness: 0.42 });
const steel = new MeshStandardMaterial({ color: "#8d8c89", roughness: 0.34, metalness: 0.9 });

function Tape({ labels, order }: { labels: [a: ReactNode, b: ReactNode]; order: number }) {
  const [skin, grain] = useTexture(["ost-shell", "ost-grain"].map(art), configureMoulding);
  const m = tapeMouldings();
  const [shell, smooth, plain] = useMemo(() => {
    // Two finishes, as they come from the mould: a fine grain on the body, and satin on what stands up from it.
    return [
      new MeshStandardMaterial({ map: skin, bumpMap: grain, bumpScale: 0.35, roughness: 0.6, envMapIntensity: 0.8 }),
      new MeshStandardMaterial({ map: skin, roughness: 0.4, envMapIntensity: 0.95 }),
      new MeshStandardMaterial({ color: "#cec5b1", roughness: 0.45, envMapIntensity: 0.9 }),
    ];
  }, [skin, grain]);
  const top = TAPE.d / 2;
  return (
    <>
      <mesh geometry={m.seam} position={[0, 0, -0.0003]} material={hollow} />
      {[0, Math.PI].map((over) => (
        <group key={over} rotation={[over, 0, 0]}>
          <mesh geometry={m.plate} material={[shell, plain]} position={[0, 0, top - 0.0018]} castShadow />
          <mesh geometry={m.core} material={plain} position={[0, 0, 0.00015]} castShadow />
          <mesh geometry={m.panel} material={[smooth, plain]} position={[0, 0, top - 0.0006]} />
          <mesh geometry={m.head} material={[shell, plain]} position={[0, 0, top - 0.0006]} />
          {[1, -1].map((s) => (
            <group key={s}>
              <mesh geometry={m.lip} material={plain} position={[HUB.x, s * HUB.y, top + FACE.panel.high - 0.0003]} />
              {[1, -1].map((side) => (
                <group key={side} position={[side * FACE.screw.x, s * FACE.screw.y, top - 0.0011]} rotation={[0, 0, 0.5 + side + s * 0.7]}>
                  <mesh geometry={m.screw} material={steel} />
                  <mesh geometry={m.cross} material={hollow} position={[0, 0, 0.00056]} />
                </group>
              ))}
            </group>
          ))}
          <mesh position={[-0.0129, 0, top + FACE.panel.high + 0.0001]}>
            <planeGeometry args={[0.0246, TAPE.h - 0.0115]} />
            {labels[over ? 1 : 0]}
          </mesh>
          <mesh position={[FACE.window.x, 0, top - 0.0007]} material={pane} renderOrder={order}>
            <boxGeometry args={[FACE.window.w, FACE.window.h, 0.0006]} />
          </mesh>
        </group>
      ))}
      {/* What turns inside: the hubs, and the tape wound on them, seen through the window. */}
      {[1, -1].map((s) => (
        <group key={s} position={[HUB.x, s * HUB.y, 0]}>
          <mesh geometry={m.hub} material={hubPlastic} position={[0, 0, -0.0031]} rotation={[0, 0, s * 0.24]} />
          <mesh geometry={s > 0 ? m.reelFull : m.reelEmpty} material={wound} position={[0, 0, -0.0019]} />
        </group>
      ))}
      {/* The side that is played: the slot, the tape along it, the felt that presses it to the head, and the posts in front. */}
      <group position={[TAPE.w / 2, 0, 0]}>
        <mesh position={[-SLOT.deep + 0.0001, 0, 0]} material={hollow}>
          <boxGeometry args={[0.0002, SLOT.reach * 2, SLOT.high]} />
        </mesh>
        <mesh geometry={m.run} material={ribbon} />
        <mesh position={[-0.0015, 0, 0]} material={felt}>
          <boxGeometry args={[0.0009, 0.0048, 0.0046]} />
        </mesh>
        {POSTS.map((y) => (
          <RoundedBox key={y} args={[0.0007, 0.0019, SLOT.high]} radius={0.0002} smoothness={2} position={[-0.0004, y, 0]} material={plain} />
        ))}
        {[1, -1].map((side) => (
          <mesh key={side} position={[runsAt(ROLLER.y) - ROLLER.r - 0.0001, side * ROLLER.y, 0]} rotation={[Math.PI / 2, 0, 0]} material={hubPlastic}>
            <cylinderGeometry args={[ROLLER.r, ROLLER.r, SLOT.high - 0.0004, 24]} />
          </mesh>
        ))}
      </group>
      {/* And at the other edge, the two tabs against recording over it. */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[-TAPE.w / 2, s * 0.0375, 0]} material={hollow}>
          <boxGeometry args={[0.0003, 0.0055, 0.0036]} />
        </mesh>
      ))}
    </>
  );
}

/**
 * The cassette in its case, its middle at the origin: the card folds over the
 * spine at the left, and the tape shows at the right. Asked for on display
 * (partViewer `out`), the lid turns open on the spine's side with the card in
 * it, and the cassette comes out.
 */
function Cassette() {
  const [cover, spine, back, sideA, sideB, liner] = useTexture(["ost-front", "ost-spine", "ost-back", "ost-side-a", "ost-side-b", "ost-liner"].map(art), configurePrint);
  // On display, what is clear goes over the blurred shop behind it (WallDeck.tsx DeckStage, 5): drawn before, it would be covered.
  const order = usePartViewer((s) => s.shown === "night-shift-ost") ? 6 : 1;
  const lid = useRef<Group>(null);
  useFrame(() => {
    const turned = lid.current?.parent?.rotation.y ?? 0;
    inside.uniforms.shut.value = Math.max(0, 1 + turned / 0.5);
  });
  const print = (map: Texture) => <meshStandardMaterial map={map} color="#d6d6d6" roughness={0.78} envMapIntensity={0.35} />;
  const middle = (CARD.left + STRIP.right) / 2;
  return (
    <group>
      {/* The tray: the card at the back, seen from both sides. */}
      <mesh position={[middle, 0, -CARD.z]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[STRIP.right - CARD.left, CARD.h]} />
        {print(back)}
      </mesh>
      <mesh position={[middle, 0, -CARD.z + 0.0004]} receiveShadow>
        <planeGeometry args={[STRIP.right - CARD.left, CARD.h]} />
        <meshStandardMaterial color="#111113" roughness={0.8} />
      </mesh>
      <Clear bars={TRAY} order={order} />

      <Settle id="night-shift-ost" home={TAPE_IN} display={TAPE_IN} out={TAPE_OUT}>
        <Tape labels={[print(sideA), print(sideB)]} order={order} />
      </Settle>

      <Settle id="night-shift-ost" home={LID_SHUT} display={LID_SHUT} out={LID_OPEN}>
        <group ref={lid} position={[-HINGE[0], -HINGE[1], -HINGE[2]]}>
          <mesh position={[(CARD.left + CARD.right) / 2, 0, CARD.z]} receiveShadow>
            <planeGeometry args={[CARD.right - CARD.left, CARD.h]} />
            {print(cover)}
          </mesh>
          <mesh position={[(CARD.left + CARD.right) / 2, 0, CARD.z - 0.0004]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[CARD.right - CARD.left, CARD.h]} />
            {print(liner)}
          </mesh>
          {[1, -1].map((s) => (
            <mesh key={s} position={[CARD.left + (s < 0 ? 0 : 0.0004), 0, 0]} rotation={[0, (s * Math.PI) / 2, 0]}>
              <planeGeometry args={[CARD.z * 2, CARD.h]} />
              {s < 0 ? print(spine) : <meshStandardMaterial color="#cdc6b7" roughness={0.85} />}
            </mesh>
          ))}
          <mesh position={[middle, 0, CARD.z + 0.0002]} material={inside} renderOrder={order}>
            <planeGeometry args={[STRIP.right - CARD.left, CARD.h]} />
          </mesh>
          <Clear bars={LID} order={order + 0.4} />
        </group>
      </Settle>
    </group>
  );
}

// ---- The panel ------------------------------------------------------------------

/** Folded steel with a lip at the front, `y` its top. */
function Ledge({ x, y, width, depth }: { x: number; y: number; width: number; depth: number }) {
  return (
    <group position={[x, y, 0]}>
      <mesh position={[0, -0.006, (depth - 0.006) / 2]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.012, depth - 0.006]} />
        <meshStandardMaterial color="#5a5e63" roughness={0.55} metalness={0.5} envMapIntensity={1.4} />
      </mesh>
      <mesh position={[0, -0.034, depth - 0.003]} castShadow>
        <boxGeometry args={[width, 0.084, 0.006]} />
        <meshStandardMaterial color="#2d3034" roughness={0.45} metalness={0.75} envMapIntensity={1.6} side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** Middle of each column, and the heights of the records' shelf, the slipmat and the stylus' shelf. */
const COLUMN = 0.28;
const AT = { records: 1.81, tapes: 1.595, mats: 1.345, stylus: 1.345 };
const DEEP = 0.115;
/** The slipmats lie flat: their shelf is as deep as they are wide. */
const DEEP_MATS = 0.335;
/** The sleeves lean back against the print. */
const LEAN = -0.075;

/** The copies behind a record: how many, how far apart, and where the one in front stands. */
const COPIES = { count: 9, apart: 0.0075, front: 0.0985 };

/** The rest of the pressing, behind the one in front and covered by it but for a hair: both piles stand alike. Two meshes in all. */
function Copies({ volume, x }: { volume: Volume; x: number }) {
  const cover = useTexture(art(`sessions-${volume}`), configurePrint);
  const [boards, fronts] = useMemo(() => {
    const at = Array.from({ length: COPIES.count }, (_, i) => {
      const n = i + 1;
      return new Matrix4()
        .makeRotationFromEuler(new Euler(LEAN + scatter(n) * 0.003, 0, scatter(n * 3) * 0.002))
        .setPosition(scatter(n * 7) * 0.0011, 0, -n * COPIES.apart);
    });
    // Each stands in the shade of the one before it: darker further back, and never two alike.
    const shaded = (piece: BufferGeometry, n: number) => {
      const light = 0.74 - n * 0.045 + (n % 2 ? 0.07 : -0.05);
      return piece.setAttribute("color", new Float32BufferAttribute(new Float32Array(piece.getAttribute("position").count * 3).fill(light), 3));
    };
    const all = (make: () => BufferGeometry) => mergeGeometries(at.map((m, i) => shaded(make().applyMatrix4(m), i)));
    return [all(() => new BoxGeometry(SLEEVE, SLEEVE, 0.0056).translate(0, SLEEVE / 2, 0)), all(() => new PlaneGeometry(SLEEVE, SLEEVE).translate(0, SLEEVE / 2, 0.0029))];
  }, []);
  return (
    <group position={[x, AT.records, COPIES.front]}>
      <mesh geometry={boards} castShadow receiveShadow>
        <meshStandardMaterial color="#cdc6b7" roughness={0.9} vertexColors />
      </mesh>
      <mesh geometry={fronts} receiveShadow>
        <meshStandardMaterial map={cover} roughness={0.82} vertexColors />
      </mesh>
    </group>
  );
}

/** The row of cassettes: how many, how far apart, and how far out their middles are. */
const ROW = { count: 21, apart: 0.0207, z: 0.056 };
const SPINE_OUT = Math.PI / 2;

/** The row but for the one in the middle, which is the piece: cases shut, spines out. What does not show of them is left out. */
function Row() {
  const spine = useTexture(art("ost-spine"), configurePrint);
  const [cards, spines, walls, edges] = useMemo(() => {
    const middle = (ROW.count - 1) / 2;
    const at = Array.from({ length: ROW.count }, (_, i) => i - middle)
      .filter((n) => n !== 0)
      .map((n) => new Matrix4().makeRotationY(SPINE_OUT + scatter(n + 40) * 0.012).setPosition(n * ROW.apart, 0, scatter(n + 11) * 0.0016));
    const { w, h, d } = CASE;
    const all = (make: () => BufferGeometry) => mergeGeometries(at.map((m) => make().applyMatrix4(m)));
    const bars = (list: Bar[]) => () => mergeGeometries(list.map(([where, size]) => new RoundedBoxGeometry(...size, 2, Math.min(...size) * 0.45).translate(...where)));
    const ends = [1, -1];
    return [
      all(() => new BoxGeometry(w - 0.0056, CARD.h, CARD.z * 2 - 0.0002)),
      all(() => new PlaneGeometry(CARD.z * 2, CARD.h).rotateY(-Math.PI / 2).translate(CARD.left, 0, 0)),
      all(bars(ends.map((a): Bar => [[0, a * (h / 2 - 0.0012), 0], [w - 0.0006, 0.0021, d - 0.0008]]))),
      all(bars([
        ...ends.map((a): Bar => [[-w / 2 + 0.0006, a * (h / 2 - 0.0006), 0], [0.0012, 0.0012, d]]),
        ...ends.map((a): Bar => [[-w / 2 + 0.0006, 0, a * (d / 2 - 0.0005)], [0.0012, h, 0.001]]),
      ])),
    ];
  }, []);
  return (
    <group position={[COLUMN, AT.tapes + CASE.h / 2, ROW.z]}>
      <mesh geometry={cards} castShadow receiveShadow>
        <meshStandardMaterial color="#111113" roughness={0.8} />
      </mesh>
      <mesh geometry={spines}>
        <meshStandardMaterial map={spine} color="#d6d6d6" roughness={0.6} envMapIntensity={0.4} />
      </mesh>
      <mesh geometry={walls} material={PLASTIC.wall} renderOrder={1} />
      <mesh geometry={edges} material={PLASTIC.mould} renderOrder={1.1} />
    </group>
  );
}

/** A piece of the panel, `home` being its middle there. */
function Item({ home: [x, y, z], ...piece }: { id: PartId; home: Vec3; box: Vec3; children: ReactNode }) {
  const place = useMemo((): Vec3 => [WALL_X - PRINT_FACE - z, y, MUSIC.z + x], [x, y, z]);
  return <Piece kind="music" place={place} {...piece} />;
}

export function MusicParts() {
  const [box, boxBack] = useTexture(["stylus-box", "stylus-box-back"].map(art), configurePrint);
  return (
    <>
      <group position={[WALL_X - 0.006, MUSIC.y, MUSIC.z]} rotation={[0, -Math.PI / 2, 0]}>
        <BackHalo width={MUSIC.width} height={MUSIC.height} spread={0.6} opacity={0.7} />
      </group>
      <Lightbox print="/textures/music/panel.webp" width={MUSIC.width} height={MUSIC.height} position={[WALL_X, MUSIC.y, MUSIC.z]} yaw={-Math.PI / 2} glow={0.16}>
        <Ledge x={0} y={AT.records} width={1.06} depth={DEEP} />
        <Tag id="sessions-01" position={[-COLUMN, AT.records - 0.036, DEEP + 0.0035]} />
        <Tag id="sessions-02" position={[COLUMN, AT.records - 0.036, DEEP + 0.0035]} />
        <Copies volume="01" x={-COLUMN} />
        <Copies volume="02" x={COLUMN} />

        <Ledge x={COLUMN} y={AT.tapes} width={0.46} depth={DEEP} />
        <Row />
        <Tag id="night-shift-ost" position={[COLUMN, AT.tapes - 0.036, DEEP + 0.0035]} />

        <Ledge x={-COLUMN} y={AT.mats} width={0.46} depth={DEEP_MATS} />
        <group position={[-COLUMN, AT.mats, PILE.z]}>
          <Pile />
        </group>
        <Tag id="framed-slipmat" note="Goes under your record" position={[-COLUMN, AT.mats - 0.036, DEEP_MATS + 0.0035]} />

        <Ledge x={COLUMN} y={AT.stylus} width={0.46} depth={DEEP} />
        <group position={[COLUMN, AT.stylus, 0]}>
          <BoxStock print={box} />
        </group>
        <Tag id="needle-stylus" position={[COLUMN, AT.stylus - 0.036, DEEP + 0.0035]} />
      </Lightbox>

      {([["01", -COLUMN], ["02", COLUMN]] as const).map(([volume, x]) => (
        <Item key={volume} id={`sessions-${volume}`} home={[x, AT.records + SLEEVE / 2, COPIES.front]} box={[0.33, 0.33, 0.05]}>
          <Settle id={`sessions-${volume}`} home={{ at: [0, -SLEEVE / 2, 0], pitch: LEAN }} display={{ at: [0, -SLEEVE / 2, 0] }} out={{ at: [-0.157, -SLEEVE / 2, 0] }}>
            <Album volume={volume} />
          </Settle>
        </Item>
      ))}
      <Item id="night-shift-ost" home={[COLUMN, AT.tapes + CASE.h / 2, ROW.z]} box={[0.45, 0.13, 0.11]}>
        <Settle id="night-shift-ost" home={{ at: [0, 0, 0.005], yaw: SPINE_OUT }} display={{ at: [0, 0, 0] }}>
          <Cassette />
        </Settle>
      </Item>
      {/* The one stood up behind the pile, so that the mark is seen */}
      <Item id="framed-slipmat" home={[-COLUMN, AT.mats + MAT.r, 0.013]} box={[0.32, 0.31, 0.6]}>
        <Settle id="framed-slipmat" home={{ at: [0, 0, 0], pitch: -0.05 }} display={{ at: [0, 0, 0] }}>
          <Slipmat />
        </Settle>
      </Item>
      <Item id="needle-stylus" home={[COLUMN + PICKED[0], AT.stylus + PICKED[1] + BOX.h / 2, PICKED[2]]} box={[0.46, 0.27, 0.05]}>
        <Settle id="needle-stylus" home={{ at: [0, -BOX.h / 2, 0] }} display={{ at: [0, -BOX.h / 2, 0] }} out={{ at: [0, -BOX.h - 0.004, 0] }}>
          <StylusBox print={box} back={boxBack} />
          <Settle id="needle-stylus" home={STYLUS_IN} display={STYLUS_IN} out={STYLUS_OUT} pace={[4, 9]}>
            <group scale={1.35}>
              <Cartridge />
            </group>
          </Settle>
        </Settle>
      </Item>
    </>
  );
}

// Everything on the panel, down to what is inside the sleeve and the case.
useTexture.preload(
  ["panel", "record", "slipmat", "felt", "felt-plain", "stylus-box", "stylus-box-back", "ost-front", "ost-spine", "ost-back", "ost-side-a", "ost-side-b", "ost-liner", "ost-shell", "ost-grain", ...["01", "02"].flatMap((v) => [`sessions-${v}`, `sessions-${v}-back`, `label-${v}`])].map(art),
);
