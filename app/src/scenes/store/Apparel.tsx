"use client";

import { want } from "@/canvas/downloads";
import "@/canvas/retryDownloads";
import { useGLTF } from "@react-three/drei";
import { useTexture } from "@/scenes/store/useTexture";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Color,
  DoubleSide,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Group,
  type Material,
  type Mesh,
  type Texture,
  TextureLoader,
  Vector2,
} from "three";
import { wholeUrl } from "@/canvas/assetUrl";
import { isInside } from "@/canvas/lookAround";
import { useQuality } from "@/canvas/quality";
import { BackHalo } from "@/scenes/store/BackHalo";
import { PERF_PER_METRE, perforatedTexture } from "@/scenes/store/perforated";
import { busy, useDisplayMotion } from "@/scenes/store/WallDeck";
import { GARMENT_HEIGHT, GARMENT_SCALE, GARMENT_WIDTH, rackGarments, RACK, useGarmentViewer, type GarmentCollection, type GarmentColor, type GarmentKind, type RackItem } from "@/stores/garmentViewer";
import { useScroll } from "@/stores/scroll";

/**
 * The apparel wall: a perforated steel panel on the right-hand wall, between the
 * turntable and the plants by the window, with the shop's tees and hoodies
 * hanging face-out from iron pegs. Clicking a garment opens the garment
 * viewer (stores/garmentViewer.ts): it comes off its peg to float in front
 * of the camera and follows the visitor's drag, like the decks on the
 * skate wall (WallDeck.tsx, whose motion and stage it shares).
 *
 * The tee is a purchased model prepared by scripts/blender/garment_obj.py;
 * the hoodie is cut and hung by scripts/blender/hoodie.py. Both have their
 * origin where the hanger's hook rests on the peg, front toward +z, and take their fabric and prints from
 * scripts/build-apparel-textures.mjs.
 */

/** Inner face of the right wall, and the middle of the apparel wall along it. */
const WALL_X = 6;
export const APPAREL_Z = 1.6;
const BOARDS = { width: 3.56, bottom: 0.32, top: 2.72, thick: 0.035 };
/** The panel stands off the wall on spacers, with LED strip behind its edges. */
const STANDOFF = 0.07;
/** How far the backlight spills onto the wall around the panel, m. */
const HALO = 0.9;
/** Height of each row's pegs, and the gap between garments along the wall. */
const ROWS = [2.6, 1.52];
const GAP = 0.84;
/** How far the pegs stand out of the panel; the hangers sit near their end. */
const PEG = 0.19;
const HANG = 0.14;

/** From the hook down to the middle of the hanging garment, m (it turns about that point on display). */
const MIDDLE = 0.5;

/** Plain cloth away from the prints (the same colours the textures are made with) and the hoodie's drawstrings. */
/**
 * `dim` scales the whole garment's albedo: under the track spot the
 * off-white cloth burns out (and blooms) at full strength.
 */
const FABRIC: Record<GarmentColor, { body: string; cord: string; dim: number }> = {
  "off-white": { body: "#e4dfd4", cord: "#dcd6ca", dim: 0.78 },
  black: { body: "#2a2b2f", cord: "#303136", dim: 1 },
};

function configureFabric(t: Texture | Texture[]) {
  for (const tex of Array.isArray(t) ? t : [t]) {
    tex.colorSpace = SRGBColorSpace;
    tex.flipY = false; // glTF UV convention
    tex.anisotropy = 8;
  }
}

/** The hoodie's relief and its label (scripts/blender/hoodie.py): shared by every hoodie, whatever its print. */
const DETAIL_URLS = ["/textures/apparel/hoodie-detail.webp", "/textures/apparel/hoodie-label.webp"];
function configureDetail(t: Texture | Texture[]) {
  const [relief, label] = t as Texture[];
  relief.flipY = false;
  relief.channel = 1; // laid out on the pattern, not on the print
  relief.anisotropy = 8;
  label.colorSpace = SRGBColorSpace;
  label.flipY = false;
  label.anisotropy = 8;
}
const RELIEF = new Vector2(1, 1);

const slug = (color: GarmentColor) => color.replace("-", "");

/** Materials of one garment in one colour, by the model's material names. */
/**
 * The back print is only fetched once `withBack` is set (the garment is
 * under the pointer or on display): against the wall nobody sees it, and
 * eight more 2048 px textures are a lot of memory for a phone. Until it
 * arrives the back is plain cloth.
 */
const backs = new Map<string, Texture>();
const frontUrls = (collection: GarmentCollection, kind: GarmentKind, color: GarmentColor) => [
  `/textures/apparel/${collection}-${kind}-${slug(color)}-front.webp`,
  `/textures/apparel/${kind}-hanger.webp`,
];
/** On a phone the wall's prints are small copies: the one on display gets the whole picture, given back when it goes home. */
function useWhole(url: string, on: boolean) {
  const [whole, setWhole] = useState<{ url: string; texture: Texture } | null>(null);
  const needed = useQuality((q) => q.tier) === "low" && on;
  useEffect(() => {
    if (!needed) return;
    let live = true;
    let mine: Texture | null = null;
    new TextureLoader().load(wholeUrl(url), (texture) => {
      if (!live) return texture.dispose();
      configureFabric(texture);
      mine = texture;
      setWhole({ url, texture });
    });
    return () => {
      live = false;
      setWhole(null);
      mine?.dispose();
    };
  }, [needed, url]);
  return needed && whole?.url === url ? whole.texture : null;
}

function useFabric(collection: GarmentCollection, kind: GarmentKind, color: GarmentColor, withBack: boolean, onDisplay: boolean) {
  const urls = frontUrls(collection, kind, color);
  const [print, wood] = useTexture(urls, configureFabric);
  const front = useWhole(urls[0], onDisplay) ?? print;
  const [relief, label] = useTexture(DETAIL_URLS, configureDetail);
  const backUrl = `/textures/apparel/${collection}-${kind}-${slug(color)}-back.webp`;
  // The back print that has arrived, with the address it came from: a
  // colour change asks for another, and the old one must not stay on.
  const [back, setBack] = useState<{ url: string; texture: Texture } | null>(null);
  useEffect(() => {
    if (!withBack) return;
    let live = true;
    const show = (texture: Texture) => live && setBack({ url: backUrl, texture });
    const cached = backs.get(backUrl);
    if (cached) {
      // After paint, like a fresh load: never inside the effect itself.
      queueMicrotask(() => show(cached));
    } else {
      new TextureLoader().load(backUrl, (texture) => {
        configureFabric(texture);
        backs.set(backUrl, texture);
        show(texture);
      });
    }
    return () => {
      live = false;
    };
  }, [withBack, backUrl]);
  const backOf = back?.url === backUrl ? back.texture : null;
  return useMemo<Record<string, Material>>(() => {
    const tone = FABRIC[color];
    const dim = new Color().setScalar(tone.dim);
    // Double-sided: the inside of the back shows through the neck.
    // The hoodie also brings its own shade, baked into the vertices.
    const cloth = {
      roughness: 0.94,
      metalness: 0,
      side: DoubleSide,
      ...(kind === "hoodie" && { vertexColors: true, normalMap: relief, normalScale: RELIEF }),
    };
    return {
      Front: new MeshStandardMaterial({ map: front, color: dim, ...cloth }),
      Back: backOf
        ? new MeshStandardMaterial({ map: backOf, color: dim, ...cloth })
        : new MeshStandardMaterial({ color: new Color(tone.body).multiply(dim), ...cloth }),
      Body: new MeshStandardMaterial({ color: new Color(tone.body).multiply(dim), ...cloth }),
      Cord: new MeshStandardMaterial({ color: new Color(tone.cord).multiplyScalar(tone.dim), roughness: 0.9, vertexColors: true }),
      Trim: new MeshStandardMaterial({ color: "#b9bcc1", roughness: 0.3, metalness: 0.9 }),
      Label: new MeshStandardMaterial({ map: label, color: "#c8c8c8", roughness: 0.7, side: DoubleSide, vertexColors: true }),
      NeckLabel: new MeshStandardMaterial({ color: "#0b259a", roughness: 0.7, side: DoubleSide }),
      HangerWood: new MeshStandardMaterial({ map: wood, color: "#c9a27a", roughness: 0.5 }),
      HangerMetal: new MeshStandardMaterial({ color: "#9a9da1", roughness: 0.35, metalness: 0.9 }),
    };
  }, [front, backOf, wood, relief, label, kind, color]);
}

function Garment({ item, home }: { item: RackItem; home: [number, number, number] }) {
  const outer = useRef<Group>(null);
  const turn = useRef<Group>(null);
  const selected = useGarmentViewer((s) => s.item === item.id);
  // On display the visitor can try the other colour.
  const chosen = useGarmentViewer((s) => (s.item === item.id ? s.color : item.color));
  const scale = GARMENT_SCALE[item.size];
  // The piece turns about its middle, so that is what flies to the display.
  const centre = useMemo<[number, number, number]>(() => [home[0], home[1] - MIDDLE * scale, home[2]], [home, scale]);
  const setHovered = useDisplayMotion(outer, turn, centre, "garment", () => useGarmentViewer.getState().item === item.id);

  const { scene } = useGLTF(`/models/opt/${item.kind}.glb`);
  // Under the pointer once, or opened: from then on it has its back print.
  const [wanted, setWanted] = useState(false);
  const fabric = useFabric(item.collection, item.kind, chosen, wanted || selected, selected);
  const model = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.material = fabric[(mesh.material as Material).name] ?? mesh.material;
      mesh.castShadow = true;
    });
    return copy;
  }, [scene, fabric]);

  useEffect(() => {
    if (outer.current) rackGarments.set(item.id, outer.current);
    return () => void rackGarments.delete(item.id);
  }, [item.id]);


  return (
    <group ref={outer} position={centre} rotation={[0, -Math.PI / 2, 0]}>
      <group ref={turn}>
        <primitive object={model} position={[0, MIDDLE * scale, 0]} scale={scale} />
        {/* Click target: a plain box instead of ray-testing the cloth. */}
        <mesh
          visible={false}
          onClick={(e) => {
            if (selected || busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            setHovered(false);
            useGarmentViewer.getState().open(item.id);
          }}
          onPointerOver={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            setHovered(true);
            setWanted(true);
          }}
          onPointerOut={() => {
            setHovered(false);
          }}
        >
          <boxGeometry args={[GARMENT_WIDTH[item.kind] * scale, GARMENT_HEIGHT * scale, 0.14]} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * The backing panel: the counter's perforated steel (Store.tsx), a dark
 * steel carcass with the dot-grid sheet on its face. It stands off the
 * wall, lit from behind by LED strip that washes the wall around it
 * (BackHalo).
 */
function Panel() {
  const height = BOARDS.top - BOARDS.bottom;
  const perforated = useMemo(
    () => perforatedTexture([Math.round(BOARDS.width * PERF_PER_METRE), Math.round(height * PERF_PER_METRE)]),
    [height],
  );
  useEffect(() => () => perforated.dispose(), [perforated]);
  return (
    <group position={[WALL_X, BOARDS.bottom + height / 2, APPAREL_Z]}>
      <group position={[-0.006, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <BackHalo width={BOARDS.width} height={height} spread={HALO} />
      </group>
      <mesh position={[-STANDOFF - BOARDS.thick / 2, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[BOARDS.thick, height, BOARDS.width]} />
        <meshStandardMaterial color="#25282c" roughness={0.42} metalness={0.8} envMapIntensity={1.6} />
      </mesh>
      <mesh position={[-STANDOFF - BOARDS.thick - 0.001, 0, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[BOARDS.width - 0.04, height - 0.04]} />
        <meshStandardMaterial map={perforated} color="#c9ccd1" roughness={0.42} metalness={0.55} envMapIntensity={1.6} />
      </mesh>
    </group>
  );
}

/** A forged peg with a wall plate: the hanger's hook rests on it. */
function Peg({ at }: { at: [number, number, number] }) {
  return (
    <group position={at}>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[-PEG / 2, -0.008, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.008, PEG, 12]} />
        <meshStandardMaterial color="#141516" roughness={0.5} metalness={0.85} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[-PEG, -0.008, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.012, 14]} />
        <meshStandardMaterial color="#141516" roughness={0.5} metalness={0.85} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.004, -0.008, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.008, 20]} />
        <meshStandardMaterial color="#141516" roughness={0.5} metalness={0.85} />
      </mesh>
    </group>
  );
}

export function ApparelZone() {
  const face = WALL_X - STANDOFF - BOARDS.thick - 0.002;
  return (
    <group>
      <Panel />
      {RACK.map((row, r) =>
        row.map((item, i) => {
          const z = APPAREL_Z + (i - (row.length - 1) / 2) * GAP;
          return (
            <group key={item.id}>
              <Peg at={[face, ROWS[r], z]} />
              <Garment item={item} home={[face - HANG, ROWS[r], z]} />
            </group>
          );
        }),
      )}
    </group>
  );
}

for (const path of ["/models/opt/tee.glb", "/models/opt/hoodie.glb"]) {
  useGLTF.preload(path);
  want(path, () => useGLTF(path));
}
useTexture.preload(DETAIL_URLS);
useTexture.preload([...new Set(RACK.flat().flatMap((item) => frontUrls(item.collection, item.kind, item.color)))]);
