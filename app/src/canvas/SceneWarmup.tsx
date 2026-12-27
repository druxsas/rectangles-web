"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { HalfFloatType, WebGLRenderTarget, type Camera, type Material, type Mesh, type Object3D, type Scene, type Texture, type WebGLRenderer } from "three";
import { useSceneLoad } from "@/stores/sceneLoad";

/** Never hold the store back longer than this: past it, the first frame compiles whatever is left. */
const COMPILE_TIMEOUT = 20_000;
/** Main-thread budget between two yields, ms. */
const SLICE = 24;
/** Shares of this part of the bar: the store built, and its textures up. The shaders are the rest. */
const BUILT = 0.25;
const UPLOADED = 0.88;
/** Images decoded ahead of the upload. */
const DECODE_AHEAD = 6;

/** Lets the browser paint. The timeout covers background tabs, where no frame comes. */
const nextFrame = () =>
  new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 100);
    requestAnimationFrame(() => {
      window.clearTimeout(timer);
      // A task after the frame, so that the frame itself is painted first.
      window.setTimeout(resolve, 0);
    });
  });

const materialsOf = (o: Object3D): Material[] => {
  const m = (o as Mesh).material;
  return m ? (Array.isArray(m) ? m : [m]) : [];
};

/** Every still image the scene's materials use (videos and render targets upload themselves). */
function collectTextures(scene: Scene) {
  const found = new Set<Texture>();
  scene.traverse((o) => {
    for (const material of materialsOf(o))
      for (const value of Object.values(material)) {
        const t = value as (Texture & { isVideoTexture?: boolean }) | null;
        if (t?.isTexture && !t.isVideoTexture && !t.isRenderTargetTexture && t.version > 0 && t.image) found.add(t);
      }
  });
  return [...found];
}

/**
 * Compiles every shader without blocking (KHR_parallel_shader_compile).
 * The programs depend on where they draw: the store is rendered into the
 * post-processing buffer, not the screen, so compile against one like it.
 */
function compile(gl: WebGLRenderer, scene: Scene, camera: Camera) {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const previous = gl.getRenderTarget();
  gl.setRenderTarget(target);
  try {
    return gl.compileAsync(scene, camera);
  } finally {
    gl.setRenderTarget(previous);
    target.dispose();
  }
}

async function warmUp(gl: WebGLRenderer, scene: Scene, camera: Camera, alive: () => boolean) {
  const { setWarm } = useSceneLoad.getState();
  // The store is built.
  setWarm(BUILT);
  await nextFrame();
  if (!alive()) return;

  // Shaders first: the driver compiles them in the background while the
  // textures go up.
  const compiled = Promise.race([compile(gl, scene, camera), new Promise((r) => window.setTimeout(r, COMPILE_TIMEOUT))]);

  const textures = collectTextures(scene);
  // Decode off the main thread; a failed decode is left to the upload.
  const decoding: Promise<void>[] = [];
  const decode = (i: number) => {
    const image = textures[i]?.image as unknown;
    return (decoding[i] ??= image instanceof HTMLImageElement ? image.decode().catch(() => {}) : Promise.resolve());
  };
  let sliceStart = performance.now();
  for (const [i, texture] of textures.entries()) {
    for (let ahead = 1; ahead <= DECODE_AHEAD; ahead++) void decode(i + ahead);
    await decode(i);
    if (!alive()) return;
    gl.initTexture(texture);
    setWarm(BUILT + ((i + 1) / textures.length) * (UPLOADED - BUILT));
    if (performance.now() - sliceStart > SLICE) {
      await nextFrame();
      sliceStart = performance.now();
    }
  }
  await compiled;
}

/**
 * Mounted after <Store/> inside Suspense, so it starts once everything has
 * downloaded. The canvas draws nothing until `onWarm`: without this, the
 * first frame compiled every shader and uploaded every texture at once, and
 * the page froze for seconds with the loader at 100%.
 */
export function SceneWarmup({ onWarm }: { onWarm: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    let live = true;
    warmUp(gl, scene, camera, () => live)
      // Warming up is an optimization: if it fails, the first frame does the work.
      .catch((error) => console.warn("Scene warm-up failed", error))
      .then(() => {
        if (!live) return;
        useSceneLoad.getState().setWarm(1);
        onWarm();
      });
    return () => {
      live = false;
    };
  }, [gl, scene, camera, onWarm]);
  return null;
}
