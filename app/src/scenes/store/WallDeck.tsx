"use client";

import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Color, MathUtils, Quaternion, Vector3, type Group, type Mesh, type PointLight, type ShaderMaterial } from "three";
import { isInside } from "@/canvas/lookAround";
import { Deck, type DeckArtName } from "@/scenes/store/DeckArt";
import { DeckBackdrop, scrimMaterial } from "@/scenes/store/deckBackdrop";
import { deckParts, markGrip, tintPart, type DeckPart } from "@/scenes/store/deckParts";
import { DECK_FOV, DECK_SECONDS, displayFrame, floatOf, framing, SHOTS, sideOf, stageView, widestView, type StageKind } from "@/scenes/store/deckPose";
import { useArcade } from "@/stores/arcade";
import { useCheckout } from "@/stores/checkout";
import { deckSpin, deckTop, gripMark, rollDeck, truckFinish, useDeckViewer, useZoom, wheelColor } from "@/stores/deckViewer";
import { rackGarments, useGarmentViewer } from "@/stores/garmentViewer";
import { useListening } from "@/stores/listening";
import { onDisplay } from "@/stores/onDisplay";
import { panelParts, partKey, usePartViewer } from "@/stores/partViewer";
import { useScroll } from "@/stores/scroll";

/**
 * A complete hanging on the skate wall, graphic toward the room. Clicking
 * it opens the deck viewer (stores/deckViewer.ts): the deck comes off the
 * wall to float in front of the camera and follows the visitor's drag;
 * closing the viewer hangs it back.
 *
 * `home` is the deck's centre on the wall. The model lies flat with its
 * wheels on the ground, so it is stood up and shifted by half its height:
 * the deck then turns about its own middle.
 */
const HALF_HEIGHT = 0.07;
/** How far a piece leans out of the wall under the pointer, m. */
const HOVER_LIFT = 0.06;
/** Turn speed of a piece on display before the visitor drags it, rad/s. */
const AUTO_SPIN = 0.5;
/** Turn speed of a piece while an arrow of the turn pad is held, rad/s. */
const PUSH_SPIN = 2.2;
/** The end of the model that hangs uppermost on the wall, along its own y: the nose. */
const NOSE = 1 as 1 | -1;
/** Time the complete takes to come apart, s. */
const APART_SECONDS = 0.7;


/** The wall decks by graphic, so the stage can leave the chosen one out of its backdrop picture. */
const wallDecks = new Map<DeckArtName, Group>();

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Something else has the camera (store, playlist, cabinet, a piece on display). */
export function busy() {
  return (
    onDisplay() !== null ||
    useCheckout.getState().isOpen ||
    useListening.getState().isOpen ||
    useArcade.getState().cabinet !== null
  );
}

type Motion = { t: number; hover: number; hovered: boolean; q: Quaternion };
const ON_WALL = new Quaternion();

/**
 * Moves a piece between its place on a wall and the display: `outer` flies
 * from `home` to where the display floats (deckPose.ts) while `turn`
 * follows the visitor's drag (`deckSpin`), then both go back. Shared by the
 * decks, the garments on the apparel wall (Apparel.tsx) and the parts and
 * music panels (Part.tsx).
 * Returns a setter for "the pointer is over it" (the piece leans out).
 */
export function useDisplayMotion(
  outer: RefObject<Group | null>,
  turn: RefObject<Group | null>,
  home: [number, number, number],
  kind: StageKind,
  isSelected: () => boolean,
) {
  const anim = useRef<Motion>({ t: 0, hover: 0, hovered: false, q: new Quaternion() });
  const side = sideOf(kind);
  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  useFrame((state, dt) => {
    const a = anim.current;
    const g = outer.current;
    const s = turn.current;
    if (!g || !s) return;
    const selected = isSelected();
    const hoverTarget = a.hovered && !busy() ? 1 : 0;
    // Hanging still on the wall: nothing to do.
    if (!selected && a.t === 0 && a.hover === hoverTarget && a.q.equals(ON_WALL)) return;

    const target = selected ? 1 : 0;
    a.t = reducedMotion ? target : MathUtils.clamp(a.t + Math.sign(target - a.t) * (dt / DECK_SECONDS), 0, 1);
    a.hover = MathUtils.damp(a.hover, hoverTarget, 10, dt);
    if (Math.abs(a.hover - hoverTarget) < 1e-3) a.hover = hoverTarget;

    if (selected) {
      // On display: a slow turn until the visitor takes over.
      if (deckSpin.auto && !reducedMotion && a.t >= 1) {
        rollDeck(AUTO_SPIN * dt, 0);
      }
      // Turning by itself to the part being changed.
      if (deckSpin.goal !== null) {
        deckSpin.q.slerp(deckSpin.goal, reducedMotion ? 1 : 1 - Math.exp(-4.5 * dt));
        if (deckSpin.q.angleTo(deckSpin.goal) < 0.004) deckSpin.goal = null;
      }
      if (deckSpin.push) rollDeck(deckSpin.push.across * PUSH_SPIN * dt, deckSpin.push.down * PUSH_SPIN * dt);
      // Keep turning a little after the drag is released.
      if (!deckSpin.dragging && (deckSpin.spin !== 0 || deckSpin.spinX !== 0)) {
        rollDeck(deckSpin.spin * dt, deckSpin.spinX * dt);
        const slow = Math.exp(-3.2 * dt);
        deckSpin.spin *= slow;
        deckSpin.spinX *= slow;
        if (Math.hypot(deckSpin.spin, deckSpin.spinX) < 0.02) deckSpin.spin = deckSpin.spinX = 0;
      }
      a.q.slerp(deckSpin.q, 1 - Math.exp(-16 * dt));
    } else {
      // Back to the wall by the shortest way round, face out.
      a.q.slerp(ON_WALL, 1 - Math.exp(-7 * dt));
      if (a.q.angleTo(ON_WALL) < 2e-3) a.q.identity();
    }

    const view = stageView(kind, state.size.width / state.size.height).deck;
    const w = ease(a.t);
    g.position.set(
      MathUtils.lerp(home[0] + a.hover * HOVER_LIFT * side, view.x, w),
      MathUtils.lerp(home[1], view.y + (reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 1.3) * floatOf(kind)), w),
      MathUtils.lerp(home[2], view.z, w),
    );
    s.quaternion.copy(a.q);

    // The shadow map is only refreshed on demand (SceneCanvas StaticShadows).
    if (a.t > 0 && a.t < 1 && !state.gl.shadowMap.autoUpdate) state.gl.shadowMap.needsUpdate = true;
  });

  return useCallback((hovered: boolean) => {
    anim.current.hovered = hovered;
    document.body.style.cursor = hovered ? "pointer" : "";
  }, []);
}

export function WallDeck({ art, home }: { art: DeckArtName; home: [number, number, number] }) {
  const outer = useRef<Group>(null);
  const turn = useRef<Group>(null);
  const setHovered = useDisplayMotion(outer, turn, home, "deck", () => useDeckViewer.getState().art === art);

  // On display the visitor can change the graphic and the colour of the
  // trucks and wheels, and take the complete apart (stores/deckViewer.ts).
  // Hung back on the wall it shows the setup saved for it, or the stock one.
  const model = useRef<Group>(null);
  const parts = useRef<DeckPart[]>([]);
  /** How far apart, 0–1: the grip tape, which can come off alone, and everything else. */
  const apart = useRef({ grip: 0, rest: 0 });
  const spread = () => {
    const grip = ease(apart.current.grip);
    const rest = ease(apart.current.rest);
    for (const p of parts.current) {
      p.mesh.position.copy(p.offset).multiplyScalar(p.name === "Grip" ? grip : rest);
    }
  };
  const graphic = useDeckViewer((s) => (s.art === art ? s.graphic : (s.saved[art]?.graphic ?? art)));
  const trucks = useDeckViewer((s) => (s.art === art ? s.trucks : truckFinish(s.saved[art]?.trucks)).color);
  const wheels = useDeckViewer((s) => (s.art === art ? s.wheels : wheelColor(s.saved[art]?.wheels)).color);
  const top = useDeckViewer((s) => (s.art === art ? s.top : deckTop(s.saved[art]?.top)).color);
  const mark = useDeckViewer((s) => (s.art === art ? s.mark : gripMark(s.saved[art]?.mark)));
  useLayoutEffect(() => {
    if (!model.current) return;
    // A new graphic rebuilds the model, so its parts are looked up again.
    parts.current = deckParts(model.current);
    tintPart(parts.current, "TruckBase", trucks);
    tintPart(parts.current, "Wheels", wheels);
    tintPart(parts.current, "Deck_Top", top, true);
    // The mark is a cut in the grip: it shows the top of the deck.
    markGrip(parts.current, mark === "none" ? 0 : mark === "nose" ? NOSE : (-NOSE as 1 | -1));
    spread();
  }, [graphic, trucks, wheels, top, mark]);
  useFrame((state, dt) => {
    const viewer = useDeckViewer.getState();
    const a = apart.current;
    const rest = viewer.art === art && viewer.exploded ? 1 : 0;
    const grip = rest || (viewer.art === art && viewer.gripOff) ? 1 : 0;
    if (a.rest === rest && a.grip === grip) return;
    const toward = (from: number, to: number) => MathUtils.clamp(from + Math.sign(to - from) * (dt / APART_SECONDS), 0, 1);
    a.rest = toward(a.rest, rest);
    a.grip = toward(a.grip, grip);
    spread();
    if (!state.gl.shadowMap.autoUpdate) state.gl.shadowMap.needsUpdate = true;
  });

  useEffect(() => {
    if (outer.current) wallDecks.set(art, outer.current);
    return () => void wallDecks.delete(art);
  }, [art]);

  return (
    <group ref={outer} position={home} rotation={[0, Math.PI / 2, 0]}>
      <group ref={turn}>
        <group ref={model} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, HALF_HEIGHT]}>
          <Deck art={graphic} />
        </group>
        {/* Click target: a plain box instead of ray-testing the whole model. */}
        <mesh
          visible={false}
          onClick={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            setHovered(false);
            useDeckViewer.getState().open(art);
          }}
          onPointerOver={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => {
            setHovered(false);
          }}
        >
          <boxGeometry args={[0.25, 0.84, 0.17]} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * The setting for a piece on display — a deck off the skate wall or a
 * garment off the apparel wall: the shop behind it goes out of focus and
 * darker (a scrim showing a blurred picture of the wall, see
 * deckBackdrop.ts), and the skate wall's cobalt glow light becomes a warm
 * key light on the camera side of the piece. Re-using that one light keeps
 * the number of lights in the scene constant: no shader rebuild when a
 * display opens, no extra per-pixel cost while it is closed.
 *
 * For a deck or a skate part the light simply swings round from the wall. The apparel wall
 * and the music panel are across the shop, so there it goes dark, moves, and comes up again
 * instead of sweeping through the room.
 */
const GLOW = { color: new Color("#165dfa"), intensity: 0.7 };
const KEY = { color: new Color("#fff1dc"), intensity: 3, offset: new Vector3(1.35, 0.75, 0.55) };
/** Garments are matt and half of them black: they take more light than a varnished deck. */
const GARMENT_KEY = 5.5;
/** Pale sleeves take less than what is black all over: the slipmat, the stylus and its box. */
const MUSIC_KEY = { pale: 3.4, black: 4.6 };
/** Brightness left in the blurred shop behind the piece (1 = as lit). */
const SCRIM_DIM = 0.3;
/** The scrim hangs this far behind the floating piece (toward the wall). */
const SCRIM_BEHIND = 0.5;
const keyPos = new Vector3();

export function DeckStage({ glowAt }: { glowAt: [number, number, number] }) {
  const light = useRef<PointLight>(null);
  const scrim = useRef<Mesh>(null);
  const stage = useRef({ amount: 0, pictured: "", kind: "deck" as StageKind, height: SHOTS.whole.height });
  const home = useMemo(() => new Vector3(...glowAt), [glowAt]);
  const backdrop = useMemo(() => new DeckBackdrop(), []);
  const material = useMemo(() => scrimMaterial(backdrop), [backdrop]);
  useEffect(
    () => () => {
      backdrop.dispose();
      material.dispose();
    },
    [backdrop, material],
  );
  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  useFrame((state, dt) => {
    const l = light.current;
    const m = scrim.current;
    const st = stage.current;
    if (!l || !m) return;
    const art = useDeckViewer.getState().art;
    const garment = useGarmentViewer.getState().item;
    const { item: part, unit } = usePartViewer.getState();
    const piece = art ?? garment ?? (part && partKey(part, unit));
    const target = piece !== null ? 1 : 0;
    if (st.amount === target && target === 0 && !m.visible) return;
    st.kind = onDisplay() ?? st.kind;
    const aspect = state.size.width / state.size.height;
    // Closer to the trucks or the wheels while they are being changed, and as close as the visitor asks.
    const { closeUp, exploded } = useDeckViewer.getState();
    const shot = SHOTS[art !== null && closeUp && !exploded ? closeUp : "whole"];
    const k = reducedMotion ? 1 : 1 - Math.exp(-4.5 * dt);
    framing.at.lerp(shot.at, k);
    framing.shift.lerp(shot.shift, k);
    // Zoomed by the visitor, the size stays what it was when they did, whatever the view.
    const { zoom } = useZoom.getState();
    if (zoom === 1) st.height = shot.height;
    framing.height += (st.height - framing.height) * k;
    framing.zoom += (zoom - framing.zoom) * (reducedMotion ? 1 : 1 - Math.exp(-9 * dt));
    framing.out += (Number(usePartViewer.getState().out) - framing.out) * k;
    framing.turn.slerp(deckSpin.q, 1 - Math.exp(-16 * dt));
    const side = sideOf(st.kind);

    // A new piece (or a resized window): take the out-of-focus picture of
    // the shop from where the camera is heading, without that piece.
    const frame = displayFrame[st.kind];
    const key = piece === null ? "" : `${piece}:${state.size.width}x${state.size.height}:${frame.top}-${frame.bottom}-${frame.x}`;
    if (piece !== null && key !== st.pictured) {
      st.pictured = key;
      const lifted = art !== null ? wallDecks.get(art) : part !== null ? panelParts.get(piece) : rackGarments.get(piece);
      backdrop.capture(state.gl, state.scene, state.camera, widestView(st.kind, aspect), DECK_FOV, aspect, [m, lifted]);
    }
    const view = stageView(st.kind, aspect);
    if (piece === null && st.amount === 0) st.pictured = "";

    st.amount = reducedMotion ? target : MathUtils.clamp(st.amount + Math.sign(target - st.amount) * (dt / DECK_SECONDS), 0, 1);
    const w = ease(st.amount);

    keyPos.set(KEY.offset.x * side, KEY.offset.y, KEY.offset.z).add(view.deck);
    if (side > 0) {
      l.position.lerpVectors(home, keyPos, w);
      l.color.lerpColors(GLOW.color, KEY.color, w);
      l.intensity = MathUtils.lerp(GLOW.intensity, KEY.intensity, w);
    } else {
      // Out on the skate wall during the first third, up on the piece after.
      const there = w > 1 / 3;
      const pale = usePartViewer.getState().shown.startsWith("sessions");
      const key = st.kind === "garment" ? GARMENT_KEY : pale ? MUSIC_KEY.pale : MUSIC_KEY.black;
      l.position.copy(there ? keyPos : home);
      l.color.copy(there ? KEY.color : GLOW.color);
      l.intensity = there ? key * ((w - 1 / 3) * 1.5) : GLOW.intensity * (1 - w * 3);
    }

    m.visible = w > 0;
    m.position.set(view.deck.x - SCRIM_BEHIND * side, view.deck.y, view.deck.z);
    m.rotation.y = (Math.PI / 2) * side;
    const uniforms = (m.material as ShaderMaterial).uniforms;
    uniforms.opacity.value = w;
    // Blurred first, then darker: the dimming trails the focus pull a little.
    uniforms.dim.value = MathUtils.lerp(1, SCRIM_DIM, w * w);
  });

  return (
    <>
      <pointLight ref={light} position={glowAt} color={GLOW.color} intensity={GLOW.intensity} distance={4} decay={1.6} />
      <mesh ref={scrim} visible={false} rotation={[0, Math.PI / 2, 0]} renderOrder={5} material={material}>
        <planeGeometry args={[16, 8]} />
      </mesh>
    </>
  );
}

// For scripts/build-og.mjs, like `window.__deck`: always in dev, `?debug=1` in production.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  Object.assign(window, { __wallDecks: wallDecks });
