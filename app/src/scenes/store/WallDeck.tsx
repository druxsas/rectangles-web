"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, MathUtils, Vector3, type Group, type Mesh, type PointLight, type ShaderMaterial } from "three";
import { isInside } from "@/canvas/lookAround";
import { Deck, type DeckArtName } from "@/scenes/store/DeckArt";
import { DeckBackdrop, scrimMaterial } from "@/scenes/store/deckBackdrop";
import { DECK_FOV, DECK_SECONDS, deckView } from "@/scenes/store/deckPose";
import { useArcade } from "@/stores/arcade";
import { useCheckout } from "@/stores/checkout";
import { deckSpin, useDeckViewer } from "@/stores/deckViewer";
import { useListening } from "@/stores/listening";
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
/** How far a deck leans out of the wall under the pointer, m. */
const HOVER_LIFT = 0.06;
/** Turn speed of a deck on display before the visitor drags it, rad/s. */
const AUTO_SPIN = 0.5;
/** How far a deck on display bobs up and down, m. */
const FLOAT = 0.012;

/** The wall decks by graphic, so the stage can leave the chosen one out of its backdrop picture. */
const wallDecks = new Map<DeckArtName, Group>();

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Something else has the camera (store, playlist, cabinet, another deck). */
function busy() {
  return (
    useDeckViewer.getState().art !== null ||
    useCheckout.getState().isOpen ||
    useListening.getState().isOpen ||
    useArcade.getState().cabinet !== null
  );
}

export function WallDeck({ art, home }: { art: DeckArtName; home: [number, number, number] }) {
  const outer = useRef<Group>(null);
  const turn = useRef<Group>(null);
  const anim = useRef({ t: 0, hover: 0, hovered: false, yaw: 0, pitch: 0 });
  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  useEffect(() => {
    if (outer.current) wallDecks.set(art, outer.current);
    return () => void wallDecks.delete(art);
  }, [art]);

  useFrame((state, dt) => {
    const a = anim.current;
    const g = outer.current;
    const s = turn.current;
    if (!g || !s) return;
    const selected = useDeckViewer.getState().art === art;
    const hoverTarget = a.hovered && !busy() ? 1 : 0;
    // Hanging still on the wall: nothing to do.
    if (!selected && a.t === 0 && a.hover === hoverTarget && a.yaw === 0 && a.pitch === 0) return;

    const target = selected ? 1 : 0;
    a.t = reducedMotion ? target : MathUtils.clamp(a.t + Math.sign(target - a.t) * (dt / DECK_SECONDS), 0, 1);
    a.hover = MathUtils.damp(a.hover, hoverTarget, 10, dt);
    if (Math.abs(a.hover - hoverTarget) < 1e-3) a.hover = hoverTarget;

    if (selected) {
      // On display: a slow turn until the visitor takes over.
      if (deckSpin.auto && !reducedMotion && a.t >= 1) deckSpin.yaw += AUTO_SPIN * dt;
      // Keep turning a little after the drag is released.
      if (!deckSpin.dragging && deckSpin.spin !== 0) {
        deckSpin.yaw += deckSpin.spin * dt;
        deckSpin.spin *= Math.exp(-3.2 * dt);
        if (Math.abs(deckSpin.spin) < 0.02) deckSpin.spin = 0;
      }
      a.yaw = MathUtils.damp(a.yaw, deckSpin.yaw, 16, dt);
      a.pitch = MathUtils.damp(a.pitch, deckSpin.pitch, 16, dt);
    } else {
      // Back to the wall by the shortest way round, graphic out.
      a.yaw = MathUtils.damp(Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw)), 0, 7, dt);
      a.pitch = MathUtils.damp(a.pitch, 0, 7, dt);
      if (Math.abs(a.yaw) < 1e-3 && Math.abs(a.pitch) < 1e-3) a.yaw = a.pitch = 0;
    }

    const view = deckView(state.size.width / state.size.height).deck;
    const w = ease(a.t);
    g.position.set(
      MathUtils.lerp(home[0] + a.hover * HOVER_LIFT, view.x, w),
      MathUtils.lerp(home[1], view.y + (reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 1.3) * FLOAT), w),
      MathUtils.lerp(home[2], view.z, w),
    );
    s.rotation.set(a.pitch, a.yaw, 0);

    // The shadow map is only refreshed on demand (SceneCanvas StaticShadows).
    if (a.t > 0 && a.t < 1 && !state.gl.shadowMap.autoUpdate) state.gl.shadowMap.needsUpdate = true;
  });

  return (
    <group ref={outer} position={home} rotation={[0, Math.PI / 2, 0]}>
      <group ref={turn}>
        <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, HALF_HEIGHT]}>
          <Deck art={art} />
        </group>
        {/* Click target: a plain box instead of ray-testing the whole model. */}
        <mesh
          visible={false}
          onClick={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            anim.current.hovered = false;
            document.body.style.cursor = "";
            useDeckViewer.getState().open(art);
          }}
          onPointerOver={(e) => {
            if (busy() || !isInside(useScroll.getState().stop)) return;
            e.stopPropagation();
            anim.current.hovered = true;
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            anim.current.hovered = false;
            document.body.style.cursor = "";
          }}
        >
          <boxGeometry args={[0.25, 0.84, 0.17]} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * The setting for a deck being looked at: the shop behind it goes out of
 * focus and darker (a scrim showing a blurred picture of the wall, see
 * deckBackdrop.ts), and the wall's cobalt glow light comes round to the
 * camera side as a warm key light on the deck. Re-using that light (it
 * only moves and changes colour) keeps the number of lights in the scene
 * constant: no shader rebuild when the viewer opens, no extra per-pixel
 * cost while it is closed.
 */
const GLOW = { color: new Color("#165dfa"), intensity: 0.7 };
const KEY = { color: new Color("#fff1dc"), intensity: 3, offset: new Vector3(1.35, 0.75, 0.55) };
/** Brightness left in the blurred shop behind the deck (1 = as lit). */
const SCRIM_DIM = 0.3;
/** The scrim hangs this far behind the floating deck (toward the wall). */
const SCRIM_BEHIND = 0.5;
const keyPos = new Vector3();

export function DeckStage({ glowAt }: { glowAt: [number, number, number] }) {
  const light = useRef<PointLight>(null);
  const scrim = useRef<Mesh>(null);
  const stage = useRef({ amount: 0, pictured: "" });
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
    const target = art !== null ? 1 : 0;
    if (st.amount === target && target === 0 && !m.visible) return;
    const aspect = state.size.width / state.size.height;
    const view = deckView(aspect);

    // A new deck (or a resized window): take the out-of-focus picture of
    // the shop from where the camera is heading, without that deck.
    const key = art === null ? "" : `${art}:${state.size.width}x${state.size.height}`;
    if (art !== null && key !== st.pictured) {
      st.pictured = key;
      backdrop.capture(state.gl, state.scene, state.camera, view, DECK_FOV, aspect, [m, wallDecks.get(art)]);
    }
    if (art === null && st.amount === 0) st.pictured = "";

    st.amount = reducedMotion ? target : MathUtils.clamp(st.amount + Math.sign(target - st.amount) * (dt / DECK_SECONDS), 0, 1);
    const w = ease(st.amount);

    l.position.lerpVectors(home, keyPos.copy(view.deck).add(KEY.offset), w);
    l.color.lerpColors(GLOW.color, KEY.color, w);
    l.intensity = MathUtils.lerp(GLOW.intensity, KEY.intensity, w);

    m.visible = w > 0;
    m.position.set(view.deck.x - SCRIM_BEHIND, view.deck.y, view.deck.z);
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
