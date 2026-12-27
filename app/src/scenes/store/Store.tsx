"use client";

import { useTexture } from "@/scenes/store/useTexture";
import { useMemo } from "react";
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";
import { useGameScreen } from "@/games/useGameScreen";
import { ImacScreen } from "@/scenes/store/ImacStore";
import { IMAC } from "@/scenes/store/imacPose";
import { useTvTexture } from "@/scenes/store/TvScreen";
import { Exterior } from "@/scenes/store/Exterior";
import { ArcadeArt, type ArcadeArtSet } from "@/scenes/store/ArcadeArt";
import { DeskMat } from "@/scenes/store/DeskMat";
import { LogoPlane } from "@/scenes/store/LogoPlane";
import { BackHalo } from "@/scenes/store/BackHalo";
import { RaisedSign } from "@/scenes/store/RaisedSign";
import { perforatedTexture } from "@/scenes/store/perforated";
import { Stickers } from "@/scenes/store/Stickers";
import { MusicParts } from "@/scenes/store/MusicParts";
import { RecordCrate } from "@/scenes/store/RecordCrate";
import { useListening } from "@/stores/listening";
import { Deck, WALL_DECKS } from "@/scenes/store/DeckArt";
import { ApparelZone } from "@/scenes/store/Apparel";
import { DeckStage, WallDeck } from "@/scenes/store/WallDeck";
import { PARTS } from "@/scenes/store/deckPose";
import { SkateParts } from "@/scenes/store/SkateParts";
import { WallPosters } from "@/scenes/store/Posters";
import { LedStrips, TrackLighting } from "@/scenes/store/Lighting";
import { PurchaseBag } from "@/scenes/store/PurchaseBag";
import { CounterLights, FacadeLights } from "@/scenes/store/LightFixtures";
import { Hotspots } from "@/scenes/store/Hotspots";
import {
  ArcadeHQ,
  ImacHQ,
  PlantsHQ,
  RugHQ,
  SpeakerPairHQ,
  RecordPlayerHQ,
  TvHQ,
  WilliamHQ,
} from "@/scenes/store/models";
import { useShellTextures, type PbrSet } from "@/scenes/store/useShellTextures";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { CABINETS, useArcade, type CabinetId } from "@/stores/arcade";
import { useScroll } from "@/stores/scroll";
import { useCheckout } from "@/stores/checkout";
import { useQuality } from "@/canvas/quality";

/**
 * Rectangle's store interior — the immersive walkthrough scene.
 *
 * Everything is in real-world meters. The shop is a 12 × 10 m boutique
 * with a 4.2 m ceiling; every GLB is normalized to its real size in
 * `models.tsx`, so placement here is literal: position = where it stands.
 *
 *   x: -6 (left wall: arcades by the window, skate wall further in)
 *      +6 (right wall: music)
 *   z: -5 (back wall: sign, counter, vendor) … +5 (glass storefront)
 *
 * Layout follows the approved brandbook §15 storyboard: dark concrete,
 * metal, contained cobalt light, warm lamps; arcades near the entrance,
 * dark perforated-metal counter at the back, bag handover at the counter.
 */

export const ROOM = { w: 12, d: 10, h: 4.2 } as const;
const HALF_W = ROOM.w / 2;
const HALF_D = ROOM.d / 2;

const COL = {
  ceiling: "#0e1012",
  signInk: "#f7f7f3",
  signBg: "#121315",
  frame: "#0b0c0d",
  cobalt: "#165dfa",
  warm: "#ffbc7a",
  woodDark: "#231710",
} as const;

function PbrMat({ set, roughness = 0.8, color }: { set: PbrSet; roughness?: number; color?: string }) {
  return (
    <meshStandardMaterial
      map={set.map}
      normalMap={set.normal}
      aoMap={set.arm}
      roughnessMap={set.arm}
      metalnessMap={set.arm}
      roughness={roughness}
      metalness={0.05}
      color={color}
    />
  );
}

/** Dot-grid texture for the perforated steel counter front. */
function usePerforatedTexture(repeat: [number, number]) {
  return useMemo(() => perforatedTexture(repeat), [repeat]);
}

// ================================================================
// Shell — floor, walls, ceiling
// ================================================================
function Shell() {
  const tex = useShellTextures();
  return (
    <group>
      {/* Floor runs out past the storefront to form the sidewalk */}
      <mesh position={[0, 0, 4.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[32, 19]} />
        <PbrMat set={tex.floor} roughness={0.5} />
      </mesh>
      <mesh position={[0, ROOM.h, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[ROOM.w, ROOM.d]} />
        <meshStandardMaterial color={COL.ceiling} roughness={1} />
      </mesh>
      <mesh position={[0, ROOM.h / 2, -HALF_D]} receiveShadow>
        <planeGeometry args={[ROOM.w, ROOM.h]} />
        <PbrMat set={tex.wall} />
      </mesh>
      <mesh position={[-HALF_W, ROOM.h / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM.d, ROOM.h]} />
        <PbrMat set={tex.wall} />
      </mesh>
      <mesh position={[HALF_W, ROOM.h / 2, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM.d, ROOM.h]} />
        <PbrMat set={tex.wall} />
      </mesh>
      {/* Thin black skirting where walls meet the floor */}
      {[
        { p: [0, 0.06, -HALF_D + 0.01] as const, r: 0, l: ROOM.w },
        { p: [-HALF_W + 0.01, 0.06, 0] as const, r: Math.PI / 2, l: ROOM.d },
        { p: [HALF_W - 0.01, 0.06, 0] as const, r: -Math.PI / 2, l: ROOM.d },
      ].map((s, i) => (
        <mesh key={i} position={[...s.p]} rotation={[0, s.r, 0]}>
          <boxGeometry args={[s.l, 0.12, 0.02]} />
          <meshStandardMaterial color={COL.frame} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

// ================================================================
// Storefront — building face, glazing, door opening, sign band
// ================================================================
function Storefront() {
  const tex = useShellTextures();
  const z = HALF_D;
  const doorHalf = 0.85;
  const doorTop = 2.7;
  const bandY = 3.75;
  const glassBottom = 0.45;
  const glassTop = bandY - 0.4;

  const glassMat = (
    <meshPhysicalMaterial color="#0d1218" roughness={0.04} metalness={0} transparent opacity={0.16} clearcoat={1} />
  );
  const frameMat = <meshStandardMaterial color={COL.frame} roughness={0.45} metalness={0.4} />;

  const paneW = HALF_W - 0.3 - doorHalf;
  const paneX = doorHalf + paneW / 2;

  return (
    <group>
      {/* Building face around the shop */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (HALF_W + 5), 4.5, z + 0.02]}>
          <planeGeometry args={[10, 9]} />
          <PbrMat set={tex.wall} color="#7a7a7a" />
        </mesh>
      ))}
      <mesh position={[0, ROOM.h + 2.4, z + 0.02]}>
        <planeGeometry args={[ROOM.w, 4.8]} />
        <PbrMat set={tex.wall} color="#7a7a7a" />
      </mesh>

      {/* Sign band + wordmark */}
      <mesh position={[0, bandY, z + 0.1]} castShadow>
        <boxGeometry args={[ROOM.w, 0.8, 0.2]} />
        <meshStandardMaterial color={COL.signBg} roughness={0.7} />
      </mesh>
      {/* Official horizontal lock-up, lit. Same brightness as the wall
          lettering (#d9d7d0 ≈ 0.7 linear, not tone mapped): anything brighter
          blooms into the letters and hurts legibility. */}
      <group position={[0, bandY, z + 0.205]}>
        <LogoPlane variant="horizontal" tone="white" width={3.9} glow={0.7} />
      </group>
      {/* Downlights under the sign band + wall sconces */}
      <FacadeLights front={z + 0.2} underside={bandY - 0.4} />

      {/* Pillars at both ends */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (HALF_W - 0.15), ROOM.h / 2, z + 0.05]} castShadow>
          <boxGeometry args={[0.3, ROOM.h, 0.3]} />
          {frameMat}
        </mesh>
      ))}

      {/* Bulkheads + glazing + mullions either side of the door */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * paneX, glassBottom / 2, z]} castShadow receiveShadow>
            <boxGeometry args={[paneW, glassBottom, 0.25]} />
            <PbrMat set={tex.wall} color="#3a3a3a" />
          </mesh>
          <mesh position={[side * paneX, (glassBottom + glassTop) / 2, z]}>
            <planeGeometry args={[paneW, glassTop - glassBottom]} />
            {glassMat}
          </mesh>
          {/* Vertical mullions */}
          {[doorHalf, doorHalf + paneW / 2].map((x) => (
            <mesh key={x} position={[side * x, (glassBottom + glassTop) / 2, z]}>
              <boxGeometry args={[0.06, glassTop - glassBottom, 0.08]} />
              {frameMat}
            </mesh>
          ))}
          {/* Sill */}
          <mesh position={[side * paneX, glassBottom, z]}>
            <boxGeometry args={[paneW, 0.05, 0.12]} />
            {frameMat}
          </mesh>
        </group>
      ))}

      {/* Door mat with the framed mark, just inside the entrance */}
      <mesh position={[0, 0.006, z - 0.7]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.5, 0.95]} />
        <meshStandardMaterial color="#141516" roughness={1} />
      </mesh>
      {/* Woven framed logo — top of the logo points into the shop, so it reads upright for someone walking in */}
      <group position={[0, 0.008, z - 0.7]} rotation={[-Math.PI / 2, 0, 0]}>
        <LogoPlane variant="framed" tone="white" width={1.1} tint="#6b6f74" />
      </group>

      {/* Transom over the door + head rail */}
      <mesh position={[0, doorTop, z]}>
        <boxGeometry args={[doorHalf * 2 + 0.06, 0.06, 0.1]} />
        {frameMat}
      </mesh>
      <mesh position={[0, (doorTop + glassTop) / 2, z]}>
        <planeGeometry args={[doorHalf * 2, glassTop - doorTop]} />
        {glassMat}
      </mesh>
      <mesh position={[0, glassTop, z]}>
        <boxGeometry args={[ROOM.w - 0.6, 0.06, 0.1]} />
        {frameMat}
      </mesh>
    </group>
  );
}

const PERF_REPEAT: [number, number] = [88, 19];

/**
 * Wall TV size. TvHQ is normalized to 1.35 m overall width, which gives a
 * 1.31 × 0.634 m picture (57.3" diagonal); scale the whole group to hit
 * the target diagonal so the picture plane stays aligned.
 */
const TV_DIAGONAL_IN = 100;
const TV_SCALE = (TV_DIAGONAL_IN * 0.0254) / Math.hypot(1.31, 0.634);

// ================================================================
// Back wall — illuminated wordmark, counter, vendor, iMac, bag
// ================================================================
function BackWallHero() {
  const perforated = usePerforatedTexture(PERF_REPEAT);
  const tvTexture = useTvTexture();
  const openCheckout = useCheckout((s) => s.open);
  const counterZ = -3.7;
  const counterH = 1.0;

  return (
    <group>
      {/* Sign — framed lock-up inside the store (facade uses horizontal):
          solid matt black letters held 40 cm off the wall on posts. Not lit from
          within: LED strip on the back of its frame lights the wall behind it. */}
      <group position={[0, 3.5, -HALF_D + 0.002]}>
        <RaisedSign width={2.6} standoff={0.4} backlit />
      </group>

      {/* Counter — dark steel carcass, perforated front, brushed-steel top */}
      <mesh position={[0, counterH / 2 - 0.02, counterZ]} castShadow receiveShadow>
        <boxGeometry args={[4.4, counterH - 0.04, 0.75]} />
        <meshStandardMaterial color="#25282c" roughness={0.42} metalness={0.8} envMapIntensity={1.6} />
      </mesh>
      <mesh position={[0, counterH / 2 - 0.04, counterZ + 0.376]}>
        <planeGeometry args={[4.4, counterH - 0.12]} />
        <meshStandardMaterial map={perforated} color="#c9ccd1" roughness={0.42} metalness={0.55} envMapIntensity={1.6} />
      </mesh>
      <mesh position={[0, counterH - 0.02, counterZ + 0.03]} castShadow receiveShadow>
        <boxGeometry args={[4.5, 0.04, 0.85]} />
        {/* Matte brushed top: a glossy one mirrors the ceiling light into a white glare */}
        <meshStandardMaterial color="#6f747a" roughness={0.78} metalness={0.35} envMapIntensity={0.45} />
      </mesh>
      {/* Toe-kick shadow gap */}
      <mesh position={[0, 0.04, counterZ + 0.33]}>
        <boxGeometry args={[4.4, 0.08, 0.02]} />
        <meshStandardMaterial color="#050505" />
      </mesh>
      {/* Linear ceiling fixture: downlights on the steel counter top */}
      <CounterLights z={counterZ + 0.03} top={counterH} front={counterZ + 0.46} width={4.5} />

      {/* William, the vendor, behind the counter */}
      <WilliamHQ position={[0.6, 0, -4.35]} rotation={[0, -0.15, 0]} />

      {/* Desk mat under the iMac, keyboard and mouse (square to the iMac) */}
      <group position={[IMAC.position[0], counterH, IMAC.position[2]]} rotation={[0, IMAC.yaw, 0]}>
        {/* Pulled toward the vendor: 5 cm of mat in front of the keyboard, the stand's foot still on it */}
        <group position={[0, 0, 0.025]}>
          <DeskMat />
        </group>
      </group>

      {/* iMac on the counter, facing the vendor side (storyboard 08) — click to zoom into the store */}
      <group
        position={IMAC.position}
        rotation={[0, IMAC.yaw, 0]}
        onClick={(e) => {
          e.stopPropagation();
          openCheckout();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <ImacHQ />
        {/* The online store: texture while walking, live page when zoomed in */}
        <ImacScreen />
      </group>

      {/* Wall-hung TV, centred under the sign — looping skate clip */}
      <group position={[0, 1.9, -HALF_D + 0.02]} scale={TV_SCALE}>
        {/* LED strip behind the set, washing the wall around it */}
        <group position={[0, 0.3406, -0.008]}>
          <BackHalo width={1.36} height={0.7} spread={0.6} />
        </group>
        <TvHQ />
        {/* Picture plane over the panel's screen area (normalized model coords) */}
        <mesh position={[0, 0.3406, 0.027]}>
          <planeGeometry args={[1.31, 0.634]} />
          <meshBasicMaterial map={tvTexture} color="#bdbdbd" toneMapped={false} />
        </mesh>
      </group>

      {/* A complete on the counter beside the bag (storyboard 11) */}
      <Deck art="02-classic-outline" position={[1.85, counterH, counterZ + 0.05]} rotation={[0, 1.35, 0]} />

      {/* Rectangle's kraft bag: on the counter, handed over after a purchase, then carried */}
      <PurchaseBag />
    </group>
  );
}

// ================================================================
// Skate — framed editorial backdrop with a wall of decks (left wall)
// ================================================================
function configureWallArt(t: Texture | Texture[]) {
  for (const tex of Array.isArray(t) ? t : [t]) {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
  }
}

function SkateZone() {
  const wallX = -HALF_W;
  const cz = -2.0;
  const cy = 1.75;
  /** Between the two rows of completes, m. */
  const ROW_GAP = 0.88;
  // Lightbox grown to hold both rows.
  const boxY = 1.82;
  const boxH = 1.96;
  // Backdrop print (Images/Skate_Arts/rectangles-skate-wall-*.png → optimize-skate-arts.mjs).
  const wallArt = useTexture("/textures/skate-wall.webp", configureWallArt);
  const glowAt = useMemo<[number, number, number]>(() => [wallX + 1.1, boxY, cz], [wallX, boxY, cz]);

  return (
    <group>
      {/* LED strip behind the lightbox, washing the wall around it */}
      <group position={[wallX + 0.006, boxY, cz]} rotation={[0, Math.PI / 2, 0]}>
        {/* Its light and the parts panel's are one: they are 28 cm apart. */}
        <BackHalo width={2.9} height={boxH + 0.14} spread={0.8} beside={{ at: cz - PARTS.z, width: PARTS.width, height: PARTS.height }} />
      </group>
      {/* Lightbox: black frame + backlit editorial print */}
      <mesh position={[wallX + 0.04, boxY, cz]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[2.9, boxH + 0.14, 0.06]} />
        <meshStandardMaterial color={COL.frame} roughness={0.5} />
      </mesh>
      <mesh position={[wallX + 0.075, boxY, cz]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[2.76, boxH]} />
        {/* Slightly tinted down so the track spot above does not blow the paper out to white. */}
        <meshStandardMaterial map={wallArt} color="#f4f4f4" emissiveMap={wallArt} emissive="#ffffff" emissiveIntensity={0.1} roughness={0.85} />
      </mesh>
      {/* Cobalt glow on the wall; becomes the key light of a deck being looked at. */}
      <DeckStage glowAt={glowAt} />

      {/* Wall-mounted decks: bottom graphic toward the room (Images/Skate_Arts). Click one to look at it up close. */}
      {WALL_DECKS.flatMap((row, r) =>
        row.map((art, i) => <WallDeck key={art} art={art} home={[wallX + 0.17, cy - 0.4 + (WALL_DECKS.length - 1 - r) * ROW_GAP, cz + 1 - i * 0.5]} />),
      )}

      {/* Low plinth with a hero deck in front of the wall */}
      <mesh position={[wallX + 1.25, 0.2, cz]} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.4, 1.2]} />
        <meshStandardMaterial color="#e9e6df" roughness={0.6} />
      </mesh>
      {/* Hero deck shown graphic-up (wheels up), like a shop display */}
      <group position={[wallX + 1.25, 0.4 + 0.125, cz]} rotation={[0, 0.35 + Math.PI, 0]}>
        <group rotation={[0, 0, Math.PI]}>
          <Deck art="09-editorial-type" />
        </group>
      </group>
    </group>
  );
}

// ================================================================
// Music — speaker pair + turntable console (right wall)
// ================================================================
function MusicZone() {
  const high = useQuality((q) => q.tier) === "high";
  const openPlaylist = useListening((s) => s.open);
  const wallX = HALF_W;
  const cz = -1.0;
  return (
    <group>
      <SpeakerPairHQ position={[wallX - 0.35, 0, cz]} rotation={[0, -Math.PI / 2, 0]} />
      {/* Console between the towers */}
      <mesh position={[wallX - 0.35, 0.36, cz]} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.72, 0.58]} />
        <meshStandardMaterial color="#1c120c" roughness={0.6} />
      </mesh>
      {/* Click the turntable to open the Rectangle's Sessions playlist */}
      <RecordPlayerHQ
        position={[wallX - 0.37, 0.72, cz]}
        rotation={[0, -Math.PI / 2, 0]}
        onClick={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "";
          openPlaylist();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      />
      {/* The store's record crate, full of LPs, on a low stand beside the towers */}
      <mesh position={[wallX - 0.45, 0.24, cz - 1.2]} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.48, 0.66]} />
        <meshStandardMaterial color="#1c120c" roughness={0.6} />
      </mesh>
      <RecordCrate position={[wallX - 0.47, 0.48, cz - 1.2]} rotation={[0, -Math.PI / 2 - 0.12, 0]} />
      {/* Over it, the records and what they need */}
      <MusicParts />
      <LeaningBoard />
      {/* Warm accent grazing the speakers */}
      {high && <pointLight position={[wallX - 1.4, 2.4, cz]} color={COL.warm} intensity={2.2} distance={4} decay={1.6} />}
    </group>
  );
}

/**
 * Somebody's own board, left against the back wall past the records: tail on
 * the floor, nose on the wall. `y` and `z` are measured on the model for this
 * lean, so that it touches both without going into either.
 */
const LEANING = { x: 4.75, lean: 0.3, y: 0.0414, z: 0.3561 };

function LeaningBoard() {
  const { x, lean, y, z } = LEANING;
  // No lamp reaches this corner to cast its shadow: it is laid here, darkest where it touches.
  const shade = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,.8)");
    g.addColorStop(0.45, "rgba(0,0,0,.38)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new CanvasTexture(c);
  }, []);
  const shadow = <meshBasicMaterial map={shade} transparent depthWrite={false} toneMapped={false} />;
  return (
    <group position={[x, 0, -HALF_D]}>
      <group rotation={[-Math.PI / 2 - lean, 0, 0]} position={[0, y, z]}>
        <Deck art="11-sticker-composition" position={[0, 0, 0.4]} />
      </group>
      <mesh position={[0.02, 0.004, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.42, 0.36]} />
        {shadow}
      </mesh>
      <mesh position={[0.03, 0.5, 0.003]}>
        <planeGeometry args={[0.44, 0.86]} />
        {shadow}
      </mesh>
    </group>
  );
}

// ================================================================
// Games — two arcade cabinets running Night Shift (left wall, by the window)
// ================================================================
/** Artwork set of each cabinet (stores/arcade.ts CABINETS): 01 by the window, 02 further in. */
const CABINET_ART: ArcadeArtSet[] = ["01", "02"];

const GAMES_STOP = KEYFRAMES.findIndex((k) => k.id === "games");
/** With a finger only from the Games stop: elsewhere a tap in passing would start a game nobody asked for. */
const canPlay = () => !window.matchMedia("(pointer: coarse)").matches || Math.abs(useScroll.getState().stop - GAMES_STOP) < 0.3;

/** One cabinet: the model, its artwork and controls, and its game on the screen. Click it to play. */
function Cabinet({ index, x }: { index: CabinetId; x: number }) {
  const openCabinet = useArcade((s) => s.open);
  const screen = useGameScreen(index);
  return (
    <group
      position={[x, 0, CABINETS[index].z]}
      rotation={[0, Math.PI, 0]}
      onClick={(e) => {
        if (!canPlay()) return;
        e.stopPropagation();
        document.body.style.cursor = "";
        openCabinet(index);
      }}
      onPointerOver={(e) => {
        if (!canPlay()) return;
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      <ArcadeHQ />
      <ArcadeArt set={CABINET_ART[index]} cabinet={index} screen={screen} />
    </group>
  );
}

function GamesZone() {
  const x = -HALF_W + 0.42;
  return (
    <group>
      {/* Two cabinets, each running its own game (keyboard, controller or touch: components/games) */}
      <Cabinet index={0} x={x} />
      <Cabinet index={1} x={x} />
      <pointLight position={[x + 1.0, 1.35, 2.1]} color={COL.cobalt} intensity={1.8} distance={3} decay={1.6} />
    </group>
  );
}

// ================================================================
// Soft furnishings — rug + plant arrangements
// ================================================================
function Furnishings() {
  return (
    <group>
      {/* Simla bordered rug, laid landscape: long side across the shop */}
      <RugHQ position={[0, 0.001, 0.35]} rotation={[0, Math.PI / 2, 0]} />
      <PlantsHQ position={[-5.05, 0, -4.05]} rotation={[0, 0.6, 0]} />
      <PlantsHQ position={[4.95, 0, 3.95]} rotation={[0, -2.4, 0]} />
    </group>
  );
}

// ================================================================
// Complete store
// ================================================================
export function Store() {
  return (
    <group>
      <Shell />
      <Storefront />
      <Exterior />
      <WallPosters />
      <TrackLighting />
      <LedStrips />
      <Hotspots />
      <BackWallHero />
      <SkateZone />
      <SkateParts />
      <MusicZone />
      <ApparelZone />
      <GamesZone />
      <Furnishings />
      <Stickers />
    </group>
  );
}

useTexture.preload("/textures/skate-wall.webp");
