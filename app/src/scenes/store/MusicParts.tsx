"use client";

import { RoundedBox } from "@react-three/drei";
import { useMemo } from "react";
import { BackSide, BoxGeometry, CanvasTexture, DoubleSide, ExtrudeGeometry, MeshStandardMaterial, RepeatWrapping, Shape, SRGBColorSpace, type Texture } from "three";
import { BackHalo } from "@/scenes/store/BackHalo";
import { displayFont, drawLogo, sansFont } from "@/scenes/store/brandCanvas";
import { Lightbox, Pin, Tag, useDrawn, type Logos } from "@/scenes/store/lightbox";
import { useTexture } from "@/scenes/store/useTexture";

/**
 * The music panel: what the online store sells for listening besides the
 * record crate, in a lightbox over it, to the left of the turntable. The two
 * Sessions stand on a shelf with the record half out, as in their photos; the
 * slipmat hangs from a pin and the stylus sits by its boxes.
 *
 * Real size (m). On the panel x runs to the right, y is the height from the
 * floor and z = 0 is the face of the print.
 */
export const MUSIC = { x: 6, z: -2.15, y: 1.75, width: 1.3, height: 1.32 };

const COBALT = "#1a2ab4";
const IVORY = "#e4dfd3";
const INK = "#131416";

/** A steady random sequence: the same print every time. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// ---- Records --------------------------------------------------------------------

const SLEEVE = 0.315;
const RECORD = { r: 0.1505, label: 0.05, hole: 0.0036, thick: 0.002 };

/** The sleeve of Vol. 01, drawn after the product's photo: a worn paper, the name, and a moon coming up in coarse grain. */
function drawVol01(ctx: CanvasRenderingContext2D) {
  const S = 1024;
  const rnd = random(11);
  ctx.fillStyle = "#d9d2c3";
  ctx.fillRect(0, 0, S, S);
  // The night, and the moon with its light from the upper left.
  const [x, y, w, h] = [122, 392, 780, 520];
  ctx.fillStyle = "#17171a";
  ctx.fillRect(x, y, w, h);
  const moon = { x: x + w * 0.92, y: y + h * 1.62, r: w * 0.93 };
  const image = ctx.getImageData(x, y, w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [dx, dy] = [(i + x - moon.x) / moon.r, (j + y - moon.y) / moon.r];
      const d = Math.hypot(dx, dy);
      const grain = rnd();
      let v = grain > 0.93 ? 70 + rnd() * 60 : 20 + grain * 22;
      if (d < 1) {
        // Bright at the edge, falling off inside; craters as slow waves.
        const rough = Math.sin(dx * 41 + Math.sin(dy * 33) * 2) * Math.sin(dy * 37 + Math.sin(dx * 29) * 2);
        const light = Math.max(0, 1 - (1 - d) * 2.1) * (0.82 - dx * 0.22) + rough * 0.09;
        v = light * 225 > grain * 235 ? 176 + rnd() * 42 : 30 + rnd() * 26;
      }
      const k = (j * w + i) * 4;
      [image.data[k], image.data[k + 1], image.data[k + 2]] = [v, v * 0.975, v * 0.93];
    }
  ctx.putImageData(image, x, y);
  ctx.fillStyle = INK;
  ctx.textBaseline = "alphabetic";
  ctx.font = `400 142px ${displayFont()}`;
  ctx.fillText("SESSIONS —", 122, 208);
  ctx.fillText("VOL. 01", 122, 352);
  // Handled: specks, and the ring of the record rubbed through.
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = rnd() > 0.5 ? "rgba(90,78,58,.10)" : "rgba(255,250,238,.13)";
    ctx.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1 + rnd() * 3);
  }
  ctx.strokeStyle = "rgba(255,250,238,.10)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.468, 0, Math.PI * 2);
  ctx.stroke();
  wear(ctx, S, rnd);
}

/** Edges and corners gone soft and brown. */
function wear(ctx: CanvasRenderingContext2D, S: number, rnd: () => number) {
  for (let i = 0; i < 900; i++) {
    const [along, deep] = [rnd() * S, Math.pow(rnd(), 3) * 9];
    const [x, y] = [[along, deep], [along, S - deep], [deep, along], [S - deep, along]][i % 4];
    ctx.fillStyle = `rgba(118,100,72,${0.05 + rnd() * 0.12})`;
    ctx.fillRect(x - 2, y - 2, 2 + rnd() * 5, 2 + rnd() * 5);
  }
}

/** The whole face of a record: grooves with the light across them, and the label. */
function drawRecord(volume: "01" | "02") {
  return (ctx: CanvasRenderingContext2D, logos?: Logos) => {
    const S = 1024;
    const c = S / 2;
    const rnd = random(volume === "01" ? 5 : 9);
    ctx.fillStyle = "#0b0b0c";
    ctx.fillRect(0, 0, S, S);
    const label = (RECORD.label / RECORD.r) * c;
    // The two fans of light a record always shows.
    const shine = ctx.createConicGradient(-0.75, c, c);
    for (const [at, v] of [[0, 0.34], [0.045, 0.1], [0.12, 0], [0.38, 0], [0.455, 0.1], [0.5, 0.26], [0.545, 0.1], [0.62, 0], [0.88, 0], [0.955, 0.1], [1, 0.34]] as const) shine.addColorStop(at, `rgba(214,206,194,${v})`);
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.975, 0, Math.PI * 2);
    ctx.fill();
    // Grooves, with a wider gap between songs.
    const songs = [0.5, 0.62, 0.73, 0.85];
    for (let r = label + 26; r < c * 0.965; r += 1.7) {
      const gap = songs.some((s) => Math.abs(r / c - s) < 0.0035);
      ctx.strokeStyle = gap ? "rgba(4,4,5,.95)" : `rgba(5,5,6,${0.3 + rnd() * 0.45})`;
      ctx.lineWidth = gap ? 3 : 1;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#d9d3c5";
    ctx.beginPath();
    ctx.arc(c, c, label, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(40,36,30,.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, label * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    if (logos) drawLogo(ctx, logos["framed-black"], "framed-black", c, c - label * 0.5, label * 0.86);
    ctx.fillStyle = COBALT;
    ctx.fillRect(c + label * 0.5, c - 5, label * 0.28, 10);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.font = `400 ${label * 0.24}px ${displayFont()}`;
    ctx.fillText("SESSIONS", c, c + label * 0.6);
    ctx.fillText(`VOL. ${volume}`, c, c + label * 0.84);
    ctx.textAlign = "left";
  };
}

/** A flat ring standing up, facing ±z, with its picture laid square across it. */
function Disc({ r, hole, thick, face, edge }: { r: number; hole: number; thick: number; face: MeshStandardMaterial; edge: MeshStandardMaterial }) {
  return (
    <>
      <mesh position={[0, 0, thick / 2]} material={face} castShadow receiveShadow>
        <ringGeometry args={[hole, r, 96]} />
      </mesh>
      <mesh position={[0, 0, -thick / 2]} rotation={[0, Math.PI, 0]} material={face}>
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

/** A sleeve standing at y = 0, its record out to the right. */
function Album({ volume, cover }: { volume: "01" | "02"; cover: Texture }) {
  const face = useDrawn(1024, 1024, useMemo(() => drawRecord(volume), [volume]));
  const vinyl = useMemo(() => new MeshStandardMaterial({ map: face, roughness: 0.34, metalness: 0.05, envMapIntensity: 0.9 }), [face]);
  return (
    <group>
      <group position={[0.128, RECORD.r + 0.003, -0.0002]} rotation={[0, 0, volume === "01" ? -0.05 : 0]}>
        <Disc r={RECORD.r} hole={RECORD.hole} thick={RECORD.thick} face={vinyl} edge={vinylEdge} />
      </group>
      {/* Two boards of card with the record between them, closed at the left. */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, SLEEVE / 2, s * 0.0022]} castShadow receiveShadow>
          <boxGeometry args={[SLEEVE, SLEEVE, 0.0014]} />
          {[0, 1, 2, 3, 4, 5].map((i) => (i === 4 && s === 1 ? <meshStandardMaterial key={i} attach={`material-${i}`} map={cover} roughness={0.82} /> : <meshStandardMaterial key={i} attach={`material-${i}`} color="#cdc6b7" roughness={0.88} />))}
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

/** Pressed fibres, for the felt's relief and its colour. */
function felt(base: string, contrast: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d")!;
  const rnd = random(23);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 15000; i++) {
    const [x, y, a] = [rnd() * 512, rnd() * 512, rnd() * Math.PI * 2];
    const length = 3 + rnd() * 8;
    ctx.strokeStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},${rnd() * contrast})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.7) * length * 0.6, y + Math.sin(a + 0.7) * length * 0.6, x + Math.cos(a) * length, y + Math.sin(a) * length);
    ctx.stroke();
  }
  return c;
}

function drawMat(ctx: CanvasRenderingContext2D) {
  const S = 1024;
  ctx.drawImage(felt("#1b1b1c", 0.13), 0, 0, S, S);
  ctx.strokeStyle = ctx.fillStyle = IVORY;
  // The logo's rectangle, around the hole, and the name under it.
  const [w, h, line] = [S * 0.72, S * 0.142, S * 0.03];
  ctx.lineWidth = line;
  ctx.strokeRect((S - w) / 2, (S - h) / 2, w, h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 62px ${displayFont()}`;
  ctx.fillText("RECTANGLE’S", S / 2, S * 0.655);
  // The ink sits in the felt: fibres show through.
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.5;
  ctx.drawImage(felt("#ffffff", 0.22), 0, 0, S, S);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

function Slipmat() {
  const map = useDrawn(1024, 1024, drawMat);
  const face = useMemo(() => {
    const relief = new CanvasTexture(felt("#808080", 0.5));
    relief.wrapS = relief.wrapT = RepeatWrapping;
    relief.repeat.set(2, 2);
    return new MeshStandardMaterial({ map, bumpMap: relief, bumpScale: 1.4, roughness: 1, envMapIntensity: 0.5 });
  }, [map]);
  const edge = useMemo(() => new MeshStandardMaterial({ color: "#19191a", roughness: 1 }), []);
  return <Disc r={MAT.r} hole={0.0042} thick={MAT.thick} face={face} edge={edge} />;
}

// ---- Stylus ---------------------------------------------------------------------

const BOX = { w: 0.082, h: 0.066, d: 0.046 };

function drawBox(ctx: CanvasRenderingContext2D, logos?: Logos) {
  const [W, H] = [656, 528];
  ctx.fillStyle = "#1c1b1e";
  ctx.fillRect(0, 0, W, H);
  if (logos) {
    // The black logo, turned light.
    ctx.filter = "invert(1) brightness(.86)";
    drawLogo(ctx, logos["framed-black"], "framed-black", W / 2, 190, 430);
    ctx.filter = "none";
  }
  ctx.fillStyle = "#1d2fd0";
  ctx.fillRect(W / 2 - 58, 290, 116, 13);
  ctx.fillStyle = "#cfccc5";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `500 34px ${sansFont()}`;
  ctx.letterSpacing = "4px";
  ctx.fillText("REPLACEMENT STYLUS", W / 2, 356);
  ctx.letterSpacing = "0px";
}

function StylusBox({ position, yaw = 0, print }: { position: [number, number, number]; yaw?: number; print: Texture }) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <RoundedBox args={[BOX.w, BOX.h, BOX.d]} radius={0.0012} smoothness={2} position={[0, BOX.h / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#1c1b1e" roughness={0.8} />
      </RoundedBox>
      <mesh position={[0, BOX.h / 2, BOX.d / 2 + 0.0002]}>
        <planeGeometry args={[BOX.w - 0.0026, BOX.h - 0.0026]} />
        <meshStandardMaterial map={print} roughness={0.8} />
      </mesh>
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
      shell: new MeshStandardMaterial({ color: "#232326", roughness: 0.62, metalness: 0.1, envMapIntensity: 1.3 }),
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

const configureCover = (t: Texture | Texture[]) => {
  for (const tex of Array.isArray(t) ? t : [t]) {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
  }
};

/** Middle of each column, and the heights of the records' shelf, the slipmat and the stylus' shelf. */
const COLUMN = 0.28;
const AT = { records: 1.81, mat: 1.522, stylus: 1.38 };

export function MusicParts() {
  const vol01 = useDrawn(1024, 1024, drawVol01);
  const vol02 = useTexture("/textures/music/sessions-02.webp", configureCover);
  const box = useDrawn(656, 528, drawBox);
  return (
    <>
      <group position={[MUSIC.x - 0.006, MUSIC.y, MUSIC.z]} rotation={[0, -Math.PI / 2, 0]}>
        <BackHalo width={MUSIC.width} height={MUSIC.height} spread={0.6} opacity={0.7} />
      </group>
      <Lightbox print="/textures/music/panel.webp" width={MUSIC.width} height={MUSIC.height} position={[MUSIC.x, MUSIC.y, MUSIC.z]} yaw={-Math.PI / 2} glow={0.16}>
        <Ledge x={0} y={AT.records} width={1.06} depth={0.07} />
        {([["01", vol01, -COLUMN], ["02", vol02, COLUMN]] as const).map(([volume, cover, x]) => (
          <group key={volume} position={[x - 0.062, AT.records, 0.034]} rotation={[-0.075, 0, 0]}>
            <Album volume={volume} cover={cover} />
          </group>
        ))}
        <Tag id="sessions-01" position={[-COLUMN, AT.records - 0.036, 0.0735]} />
        <Tag id="sessions-02" position={[COLUMN, AT.records - 0.036, 0.0735]} />

        <group position={[-COLUMN, AT.mat, 0.012]}>
          <Slipmat />
        </group>
        <Pin at={[-COLUMN, AT.mat]} length={0.026} />
        <Tag id="framed-slipmat" position={[-COLUMN, AT.mat - MAT.r - 0.056, 0.01]} />

        <Ledge x={COLUMN} y={AT.stylus} width={0.46} depth={0.11} />
        <StylusBox position={[COLUMN - 0.15, AT.stylus, 0.045]} yaw={0.1} print={box} />
        <StylusBox position={[COLUMN - 0.06, AT.stylus, 0.036]} yaw={-0.04} print={box} />
        <StylusBox position={[COLUMN - 0.106, AT.stylus + BOX.h, 0.04]} yaw={0.03} print={box} />
        {/* One out of its box, on a block so it can be seen */}
        <RoundedBox args={[0.1, 0.03, 0.06]} radius={0.002} smoothness={2} position={[COLUMN + 0.12, AT.stylus + 0.015, 0.055]} castShadow receiveShadow>
          <meshStandardMaterial color="#cfc8b8" roughness={0.75} />
        </RoundedBox>
        <group position={[COLUMN + 0.12, AT.stylus + 0.03, 0.056]} rotation={[0, -0.62, 0]} scale={1.35}>
          <Cartridge />
        </group>
        <Tag id="needle-stylus" position={[COLUMN, AT.stylus - 0.036, 0.1135]} />
      </Lightbox>
    </>
  );
}
