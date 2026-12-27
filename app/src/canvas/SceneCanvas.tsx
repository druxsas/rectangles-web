"use client";

import { Environment, Lightformer, Stats } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CameraRig } from "@/canvas/CameraRig";
import { PostProcessing } from "@/canvas/PostProcessing";
import { Downloaded } from "@/canvas/downloads";
import { detectTier, useQuality } from "@/canvas/quality";
import { SceneWarmup } from "@/canvas/SceneWarmup";
import { FlatStore } from "@/components/store/FlatStore";
import { useCompactStore } from "@/components/store/MobileStore";
import { useStoreMorph } from "@/components/store/storeMorph";
import { useCheckout } from "@/stores/checkout";
import { SceneSkeleton } from "@/components/scene-skeleton";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { Store } from "@/scenes/store/Store";
import { useSceneLoad } from "@/stores/sceneLoad";
import { useArcade } from "@/stores/arcade";
import { useScroll } from "@/stores/scroll";

/**
 * Global persistent R3F canvas — the store is here and nothing else.
 * Scroll drives the camera through the brandbook §15 storyboard.
 *
 * Quality tier (canvas/quality.ts) is detected before the canvas mounts so
 * shadows, lights and post-processing are set once, without recompiles.
 */
/**
 * The shadow map is re-rendered only when something that casts can have
 * moved, instead of every frame: the scene is static except the entrance
 * doors (scroll-driven: facade → entrance, and closing again on the way out). A slow heartbeat picks up
 * anything that streams in late. Skipping the pass saves drawing every
 * shadow caster a second time per frame.
 */
function StaticShadows() {
  const get = useThree((s) => s.get);
  const frame = useRef(0);
  const lastStop = useRef(-1);
  useEffect(() => {
    const { shadowMap } = get().gl;
    shadowMap.autoUpdate = false;
    shadowMap.needsUpdate = true;
    return () => {
      shadowMap.autoUpdate = true;
    };
  }, [get]);
  useFrame(({ gl }) => {
    const stop = useScroll.getState().stop;
    const doorsMoving = (stop < 1.2 || stop > KEYFRAMES.length - 1.6) && Math.abs(stop - lastStop.current) > 1e-4;
    lastStop.current = stop;
    frame.current += 1;
    if (frame.current < 120 || doorsMoving || frame.current % 120 === 0) gl.shadowMap.needsUpdate = true;
  });
  return null;
}

/** Mounted after <Store/> inside Suspense: flags the scene as ready a few frames after it first renders. */
function SceneReady() {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 4) useSceneLoad.getState().setReady();
  });
  return null;
}

/** The scene could not be built (a file that never came, a driver error): the store goes on without it. */
class SceneBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("The 3D store could not be shown", error);
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Time a lost graphics context has to come back before the store goes on without the scene, ms. */
const CONTEXT_GRACE = 5000;

/** Tells whether this browser can draw the scene at all. */
function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    // Browsers allow a handful of contexts: give this one back.
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

export function SceneCanvas() {
  const flat = useSceneLoad((s) => s.flat);
  const onFail = useSceneLoad((s) => s.goFlat);
  const ready = useQuality((s) => s.ready);
  const tier = useQuality((s) => s.tier);
  const dpr = useQuality((s) => s.dpr);
  const high = tier === "high";
  // A game filling a phone's screen, or the online store open on it, hides
  // the shop: nothing to draw, battery and memory saved.
  const playing = useArcade((s) => s.fullscreen);
  const compact = useCompactStore();
  // Asked only on phones: drawing this component again puts the canvas back to
  // its full resolution at once, which empties it. On a computer the shop is
  // in sight around the iMac, and went black as the camera arrived.
  const inStore = useStoreMorph((s) => compact && s.arrived);
  const storeOpen = useCheckout((s) => compact && s.isOpen);
  const covered = playing || (inStore && storeOpen);
  // Nothing is drawn until the shaders and textures are on the GPU.
  const [warm, setWarm] = useState(false);
  const onWarm = useCallback(() => setWarm(true), []);
  // `?debug=1`: FPS / frame-time panel for measuring on real devices.
  const debug = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

  useEffect(() => {
    if (!hasWebGL()) onFail();
    else useQuality.getState().setTier(detectTier());
  }, [onFail]);

  if (flat) return <FlatStore />;

  if (!ready)
    return (
      <div data-walkthrough className="fixed inset-0 z-0" style={{ background: "#0a0b0d" }}>
        <SceneSkeleton />
      </div>
    );

  return (
    <div data-walkthrough className="fixed inset-0 z-0">
      <SceneBoundary onFail={onFail}>
      <Canvas
        frameloop={warm && !covered ? "always" : "never"}
        dpr={[1, dpr]}
        gl={{ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false }}
        // PCF. "soft" looks the same: three dropped it and swaps in PCF during
        // the first frame, which throws away every shader compiled before it.
        shadows={high ? "percentage" : false}
        camera={{ position: [0, 1.75, 15], fov: 56, near: 0.05, far: 80 }}
        onCreated={(state) => {
          // Expose the renderer for profiling: always in dev, `?debug=1` in production.
          if (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug"))
            (window as unknown as { __r3f: unknown }).__r3f = state;
          // The browser may take the graphics card away (another app, a phone short of memory). It usually gives it back.
          let timer = 0;
          const el = state.gl.domElement;
          el.addEventListener("webglcontextlost", () => {
            // Also fired as the canvas is taken down on purpose.
            timer = window.setTimeout(() => el.isConnected && onFail(), CONTEXT_GRACE);
          });
          el.addEventListener("webglcontextrestored", () => window.clearTimeout(timer));
        }}
      >
        <color attach="background" args={["#0a0b0d"]} />
        <fog attach="fog" args={["#0a0b0d", 14, 34]} />

        <Suspense fallback={null}>
          <Downloaded>
          {/* Procedural environment (no HDR download): a few soft warm/cool
              panels for reflections on metal, glass and lacquer. */}
          <Environment resolution={high ? 128 : 32} environmentIntensity={0.35} frames={1}>
            <Lightformer form="rect" intensity={2} color="#ffd2a0" position={[0, 4, -3]} scale={[8, 1.5, 1]} />
            <Lightformer form="rect" intensity={1.2} color="#ffbc7a" position={[-5, 3, 2]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} />
            <Lightformer form="rect" intensity={0.8} color="#8bb3e0" position={[5, 2, 4]} rotation-y={-Math.PI / 2} scale={[6, 2, 1]} />
            <Lightformer form="rect" intensity={0.6} color="#f1dfc6" position={[0, 2, 8]} rotation-y={Math.PI} scale={[10, 3, 1]} />
            {/* Soft ceiling panel on the visitor side: gives the steel counter its sheen */}
            <Lightformer form="rect" intensity={1.4} color="#fff3e2" position={[0, 3.8, -1.2]} rotation-x={Math.PI / 2} scale={[5, 2.2, 1]} />
          </Environment>
          {/* General light: the indirect glow of the LED strips (Lighting.tsx) */}
          <ambientLight intensity={high ? 2.6 : 2.7} color="#a88868" />
          <hemisphereLight args={["#8a7f72", "#3a2e22", high ? 2.2 : 2.3]} />
          <directionalLight
            position={[4, 9, 7]}
            intensity={0.55}
            color="#f1dfc6"
            castShadow={high}
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-camera-near={0.5}
            shadow-camera-far={24}
            shadow-camera-left={-8}
            shadow-camera-right={8}
            shadow-camera-top={8}
            shadow-camera-bottom={-6}
            shadow-bias={-0.0005}
          />
          <directionalLight position={[0, 5, 14]} intensity={0.6} color="#8bb3e0" />
          <Store />
          {high && <StaticShadows />}
          <SceneWarmup onWarm={onWarm} />
          <SceneReady />
          </Downloaded>
        </Suspense>
        <CameraRig />
        <PostProcessing />
        {debug && <Stats showPanel={0} />}
      </Canvas>
      </SceneBoundary>
      <SceneSkeleton />
    </div>
  );
}
