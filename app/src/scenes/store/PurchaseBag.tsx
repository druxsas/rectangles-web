"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Group, type Mesh, type PerspectiveCamera } from "three";
import { LogoPlane } from "@/scenes/store/LogoPlane";
import { bagAnchor, type BagOutline, type Point } from "@/scenes/store/bagAnchor";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { PaperBagHQ } from "@/scenes/store/models";
import { useArcade } from "@/stores/arcade";
import { useCheckout } from "@/stores/checkout";
import { useDeckViewer } from "@/stores/deckViewer";
import { useGarmentViewer } from "@/stores/garmentViewer";
import { useListening } from "@/stores/listening";
import { useScroll } from "@/stores/scroll";

/**
 * The Rectangle's kraft bag, through the three moments of a purchase
 * (storyboard 11 → 12):
 *
 *  1. resting on the counter by the vendor, as shop dressing;
 *  2. pushed across the counter toward the visitor once an order is paid
 *     and they walk up to the handoff stop;
 *  3. taken: it leaves the counter and is carried at the bottom of the view
 *     for the rest of the visit, out of the door included. The nav's "Bag"
 *     button lowers it out of the view, and brings it back.
 *
 * While a close-up is open (the iMac, the turntable, a cabinet, a piece on
 * display) the carried bag is put out of sight.
 */

const COUNTER_TOP = 1.0;
const BAG_HEIGHT = 0.44;

/** Where the bag rests (the vendor's side of the counter). */
const REST = { pos: new Vector3(1.15, COUNTER_TOP, -3.6), yaw: 0.25 };
/** Where the vendor leaves it for the visitor: at the front edge, squared to the handoff stop. */
export const BAG_OFFER = { pos: new Vector3(0.98, COUNTER_TOP, -3.43), yaw: -0.3 };

const HANDOFF = KEYFRAMES.findIndex((k) => k.id === "handoff");

/** Seconds from the counter to the hand. */
const PICKUP_SECONDS = 0.95;
/** Seconds to lower the carried bag out of the view, or raise it again. */
const AWAY_SECONDS = 0.5;
/** Distance from the eye at which the carried bag is drawn (scaled to match, so it never reaches into the shop's furniture). */
const HOLD_DISTANCE = 0.55;
/** The carried bag's walking rhythm, in radians of step cycle per second: standing, and added per m/s of pace. */
const STEP_IDLE = 0.9;
const STEP_PER_SPEED = 1.35;
/** Carried bag height, as a share of the view's half height. */
const HOLD_SIZE = 0.9;
/** How the carried bag is turned in the hand (toward the middle of the view, a touch tilted). */
const HOLD_TURN = new Quaternion().setFromEuler(new Euler(0.1, -0.42, -0.07));

const UP = new Vector3(0, 1, 0);
const counterPos = new Vector3();
const counterQuat = new Quaternion();
const heldPos = new Vector3();
const heldQuat = new Quaternion();
const swing = new Quaternion();
const swingEuler = new Euler();

/**
 * The bag's shape in its own space, read once from the model: the front of
 * the body, the two ends of the opening, and the handle on the visitor's
 * side. The handles rise above the body, so the top of the
 * body is taken from the outer parts of the width, where there is no handle.
 */
type BagShape = { front: Vector3[]; rim: [Vector3, Vector3]; handle: Vector3[]; handleFoot: Vector3 };

function readShape(g: Group): BagShape | null {
  g.updateMatrixWorld(true);
  const toBag = new Matrix4().copy(g.matrixWorld).invert();
  const points: Vector3[] = [];
  g.traverse((o) => {
    const mesh = o as Mesh;
    const position = mesh.isMesh ? mesh.geometry.getAttribute("position") : null;
    if (!position || position.count < 50) return;
    const m = new Matrix4().multiplyMatrices(toBag, mesh.matrixWorld);
    for (let i = 0; i < position.count; i++) points.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(m));
  });
  if (points.length < 500) return null; // the model has not loaded yet
  const half = points.reduce((w, p) => Math.max(w, Math.abs(p.x)), 0);
  const top = points.reduce((y, p) => (Math.abs(p.x) > half * 0.65 ? Math.max(y, p.y) : y), 0);
  const front = points.filter((p) => p.y <= top + 1e-4 && p.z >= 0);
  const handle = points.filter((p) => p.y > top && p.z > 0);
  const depth = handle.reduce((z, p) => z + p.z, 0) / Math.max(handle.length, 1);
  return { front, rim: [new Vector3(-half, top, 0), new Vector3(half, top, 0)], handle, handleFoot: new Vector3(0, top, depth) };
}

/**
 * The outline of the handle as drawn: around the foot of its arch in equal
 * angles, the farthest and the nearest point of each slice, the outer edge
 * one way and the inner edge back.
 */
function archOutline(points: Point[], foot: Point): Point[] {
  const SLICES = 18;
  const outer: ({ p: Point; d: number } | null)[] = Array(SLICES).fill(null);
  const inner: ({ p: Point; d: number } | null)[] = Array(SLICES).fill(null);
  for (const p of points) {
    const d = Math.hypot(p[0] - foot[0], p[1] - foot[1]);
    const slice = Math.min(SLICES - 1, Math.max(0, Math.floor((Math.atan2(foot[1] - p[1], p[0] - foot[0]) / Math.PI) * SLICES)));
    if (!outer[slice] || d > outer[slice].d) outer[slice] = { p, d };
    if (!inner[slice] || d < inner[slice].d) inner[slice] = { p, d };
  }
  const edge = (list: typeof outer) => list.filter((e) => e !== null).map((e) => e.p);
  return [...edge(outer), ...edge(inner).reverse()];
}

const projected = new Vector3();

/** The convex outline of a set of screen points (monotone chain). */
function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** True while the visitor stands at the handoff stop with a bag waiting for them. */
function canTake() {
  const { order, pickedUp, isOpen } = useCheckout.getState();
  return order !== null && !pickedUp && !isOpen && Math.abs(useScroll.getState().stop - HANDOFF) < 0.3;
}

export function PurchaseBag() {
  const bag = useRef<Group>(null);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const motion = useRef({ offer: 0, held: 0, away: 0, speed: 0, phase: 0, last: new Vector3(), started: false, inReach: false });

  useFrame((_, dt) => {
    const g = bag.current;
    if (!g) return;
    const m = motion.current;
    const { order, pickedUp, bagAway, isOpen } = useCheckout.getState();
    const stop = useScroll.getState().stop;

    // --- On the counter: resting, or pushed toward the visitor.
    const offered = order !== null && !pickedUp && stop > HANDOFF - 0.45;
    m.offer = reducedMotion ? Number(offered) : MathUtils.damp(m.offer, Number(offered), 3.2, dt);
    const o = ease(m.offer);
    counterPos.copy(REST.pos).lerp(BAG_OFFER.pos, o);
    counterQuat.setFromAxisAngle(UP, MathUtils.lerp(REST.yaw, BAG_OFFER.yaw, o));

    // --- In the hand. A new order puts a fresh bag on the counter at once.
    if (!pickedUp) m.held = 0;
    else m.held = reducedMotion ? 1 : Math.min(1, m.held + dt / PICKUP_SECONDS);
    const h = ease(m.held);
    if (!pickedUp) m.away = 0;
    else m.away = reducedMotion ? Number(bagAway) : MathUtils.clamp(m.away + (bagAway ? dt : -dt) / AWAY_SECONDS, 0, 1);
    if (h === 0) {
      g.visible = true;
      g.position.copy(counterPos);
      g.quaternion.copy(counterQuat);
      g.scale.setScalar(1);
      // On the counter: the receipt only comes out of it while the visitor stands in front.
      m.inReach = order !== null && !isOpen && Math.abs(stop - HANDOFF) < 0.3;
      return;
    }

    // Walking pace, for the sway of the bag.
    if (!m.started) {
      m.started = true;
      m.last.copy(camera.position);
    }
    const speed = dt > 0 ? Math.min(camera.position.distanceTo(m.last) / dt, 4) : 0;
    m.last.copy(camera.position);
    m.speed = MathUtils.damp(m.speed, speed, 4, dt);
    // An unhurried step: about one a second at full pace, however fast the view glides between stops.
    const pace = Math.min(m.speed, 1.6);
    m.phase += dt * (STEP_IDLE + pace * STEP_PER_SPEED);
    const sway = reducedMotion ? 0 : pace / 1.6;
    // One soft rise per step (a squared sine has no sharp bounce at the bottom).
    const step = Math.sin(m.phase) ** 2;

    // Bottom right of the view, the upper part of the bag showing; sized
    // from the view so it reads the same at every stop and on phones.
    const aspect = size.width / size.height;
    const halfH = Math.tan(MathUtils.degToRad(camera.fov / 2)) * HOLD_DISTANCE;
    const halfW = halfH * aspect;
    const height = HOLD_SIZE * Math.min(halfH, halfW * 1.15);
    const scale = height / BAG_HEIGHT;
    heldPos
      .set(
        halfW * (aspect < 1 ? 0.42 : 0.56) + Math.sin(m.phase * 0.5) * 0.006 * sway,
        -halfH - height * (0.36 + ease(m.away)) + step * 0.008 * sway + Math.sin(m.phase * 0.35) * 0.002,
        -HOLD_DISTANCE,
      )
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    swing.setFromEuler(swingEuler.set(Math.sin(m.phase) * 0.03 * sway, 0, Math.sin(m.phase * 0.5) * 0.045 * sway));
    heldQuat.copy(camera.quaternion).multiply(HOLD_TURN).multiply(swing);

    const closeUp =
      isOpen ||
      useListening.getState().isOpen ||
      useArcade.getState().cabinet !== null ||
      useDeckViewer.getState().art !== null ||
      useGarmentViewer.getState().item !== null;
    const gone = m.away === 1;
    g.visible = !closeUp && !gone;
    g.position.copy(counterPos).lerp(heldPos, h);
    // Lifted off the counter in an arc rather than dragged through it.
    g.position.y += Math.sin(Math.PI * h) * 0.16;
    g.quaternion.copy(counterQuat).slerp(heldQuat, h);
    g.scale.setScalar(MathUtils.lerp(1, scale, h));
    // Put away, or on its way: the receipt fades in place instead.
    m.inReach = h === 1 && m.away === 0 && !closeUp;
  });

  // Where the bag is on screen, for the receipt (scenes/store/bagAnchor); worked out when asked, from the model itself.
  const view = useRef({ camera, size });
  useEffect(() => {
    view.current = { camera, size };
  }, [camera, size]);
  useEffect(() => {
    let shape: BagShape | null = null;
    const measure = (): BagOutline | null => {
      const g = bag.current;
      if (!g || !motion.current.inReach || !g.visible) return null;
      shape ??= readShape(g);
      if (!shape) return null;
      const { camera: cam, size: s } = view.current;
      g.updateMatrixWorld(true);
      let behind = false;
      const toScreen = (p: Vector3): Point => {
        projected.copy(p).applyMatrix4(g.matrixWorld).project(cam);
        if (projected.z > 1) behind = true;
        return [(projected.x * 0.5 + 0.5) * s.width, (-projected.y * 0.5 + 0.5) * s.height];
      };
      const ends = shape.rim.map(toScreen).sort((a, b) => a[0] - b[0]) as [Point, Point];
      const front = hull(shape.front.map(toScreen));
      const handle = archOutline(shape.handle.map(toScreen), toScreen(shape.handleFoot));
      const middle: Point = [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2];
      // An opening out of frame gives the slip nowhere to come from.
      if (behind || ends[1][0] - ends[0][0] < 30 || middle[0] < 0 || middle[0] > s.width || middle[1] < 0 || middle[1] > s.height) return null;
      return { rim: ends, front, handle };
    };
    bagAnchor.measure = measure;
    return () => {
      if (bagAnchor.measure === measure) bagAnchor.measure = null;
    };
  }, []);

  return (
    <group
      ref={bag}
      position={REST.pos}
      rotation={[0, REST.yaw, 0]}
      onClick={(e) => {
        if (!canTake()) return;
        e.stopPropagation();
        document.body.style.cursor = "";
        useCheckout.getState().pickUp();
      }}
      onPointerOver={() => {
        if (canTake()) document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      <group rotation={[0, -Math.PI / 2, 0]}>
        <PaperBagHQ />
      </group>
      <group position={[0, 0.25, 0.073]}>
        <LogoPlane variant="framed" tone="black" width={0.16} />
      </group>
    </group>
  );
}
