"use client";

import { RoundedBox } from "@react-three/drei";
import { useMemo, type ReactNode } from "react";
import { BackSide, BoxGeometry, DoubleSide, ExtrudeGeometry, MeshStandardMaterial, RepeatWrapping, Shape, type Texture } from "three";
import { BackHalo } from "@/scenes/store/BackHalo";
import { MUSIC } from "@/scenes/store/deckPose";
import { Piece, Settle, type Spot, type Vec3 } from "@/scenes/store/Piece";
import { configurePrint, Lightbox, Pin, PRINT_FACE, Tag } from "@/scenes/store/lightbox";
import { useTexture } from "@/scenes/store/useTexture";
import type { PartId } from "@/stores/partViewer";

/**
 * The music panel: what the online store sells for listening besides the
 * record crate, in a lightbox over it, to the left of the turntable. The two
 * Sessions stand on a shelf in their sleeves; the
 * slipmat hangs from a pin and the stylus sits by its boxes. Clicking one
 * takes it off to float in front of the camera and turn (Piece.tsx), like
 * the skate parts across the shop.
 *
 * Real size (m). On the panel x runs to the right, y is the height from the
 * floor and z = 0 is the face of the print.
 */
const WALL_X = 6;


/** The pictures, made by scripts/build-music-panel.mjs: drawing them here kept visitors waiting. */
const art = (name: string) => `/textures/music/${name}.webp`;

function configureRelief(t: Texture | Texture[]) {
  for (const tex of Array.isArray(t) ? t : [t]) {
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.set(2, 2);
  }
}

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

// ---- Stylus ---------------------------------------------------------------------

const BOX = { w: 0.082, h: 0.066, d: 0.046 };

function StylusBox({ position, yaw = 0, print, back }: { position: Vec3; yaw?: number; print: Texture; back?: Texture }) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <RoundedBox args={[BOX.w, BOX.h, BOX.d]} radius={0.0012} smoothness={2} position={[0, BOX.h / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#1c1b1e" roughness={0.8} />
      </RoundedBox>
      <mesh position={[0, BOX.h / 2, BOX.d / 2 + 0.0002]}>
        <planeGeometry args={[BOX.w - 0.0026, BOX.h - 0.0026]} />
        <meshStandardMaterial map={print} roughness={0.8} />
      </mesh>
      {back && (
        <mesh position={[0, BOX.h / 2, -BOX.d / 2 - 0.0002]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[BOX.w - 0.0026, BOX.h - 0.0026]} />
          <meshStandardMaterial map={back} roughness={0.8} />
        </mesh>
      )}
      {/* The lid's fold */}
      <mesh position={[0, BOX.h - 0.0052, 0]}>
        <boxGeometry args={[BOX.w + 0.0003, 0.0005, BOX.d + 0.0003]} />
        <meshStandardMaterial color="#0b0b0c" roughness={1} />
      </mesh>
    </group>
  );
}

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
const AT = { records: 1.81, mat: 1.522, stylus: 1.38 };
/** The sleeves lean back against the print. */
const LEAN = -0.075;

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
        <Ledge x={0} y={AT.records} width={1.06} depth={0.07} />
        <Tag id="sessions-01" position={[-COLUMN, AT.records - 0.036, 0.0735]} />
        <Tag id="sessions-02" position={[COLUMN, AT.records - 0.036, 0.0735]} />

        <Pin at={[-COLUMN, AT.mat]} length={0.026} />
        <Tag id="framed-slipmat" position={[-COLUMN, AT.mat - MAT.r - 0.056, 0.01]} />

        <Ledge x={COLUMN} y={AT.stylus} width={0.46} depth={0.11} />
        <StylusBox position={[COLUMN - 0.06, AT.stylus, 0.036]} yaw={-0.04} print={box} />
        <StylusBox position={[COLUMN - 0.106, AT.stylus + BOX.h, 0.04]} yaw={0.03} print={box} />
        {/* One out of its box, on a block so it can be seen */}
        <RoundedBox args={[0.1, 0.03, 0.06]} radius={0.002} smoothness={2} position={[COLUMN + 0.12, AT.stylus + 0.015, 0.055]} castShadow receiveShadow>
          <meshStandardMaterial color="#cfc8b8" roughness={0.75} />
        </RoundedBox>
        <Tag id="needle-stylus" position={[COLUMN, AT.stylus - 0.036, 0.1135]} />
      </Lightbox>

      {([["01", -COLUMN], ["02", COLUMN]] as const).map(([volume, x]) => (
        <Item key={volume} id={`sessions-${volume}`} home={[x, AT.records + SLEEVE / 2, 0.034]} box={[0.33, 0.33, 0.05]}>
          <Settle id={`sessions-${volume}`} home={{ at: [0, -SLEEVE / 2, 0], pitch: LEAN }} display={{ at: [0, -SLEEVE / 2, 0] }} out={{ at: [-0.157, -SLEEVE / 2, 0] }}>
            <Album volume={volume} />
          </Settle>
        </Item>
      ))}
      <Item id="framed-slipmat" home={[-COLUMN, AT.mat, 0.012]} box={[0.3, 0.3, 0.02]}>
        <Slipmat />
      </Item>
      {/* The one out of its box and the box it came in, from either end of the shelf */}
      <Item id="needle-stylus" home={[COLUMN, AT.stylus + 0.06, 0.05]} box={[0.44, 0.15, 0.1]}>
        <Settle id="needle-stylus" home={{ at: [-0.15, -0.06, -0.005], yaw: 0.1 }} display={{ at: [-0.05, -BOX.h / 2, -0.012], yaw: 0.12 }}>
          <StylusBox position={[0, 0, 0]} print={box} back={boxBack} />
        </Settle>
        <Settle id="needle-stylus" home={{ at: [0.12, -0.03, 0.006], yaw: -0.62 }} display={{ at: [0.058, -BOX.h / 2, 0.02], yaw: -0.55 }}>
          <group scale={1.35}>
            <Cartridge />
          </group>
        </Settle>
      </Item>
    </>
  );
}
