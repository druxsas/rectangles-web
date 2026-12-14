"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Euler, MathUtils, Quaternion, Vector3, type Group, type PerspectiveCamera } from "three";
import { LogoPlane } from "@/scenes/store/LogoPlane";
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
 *     for the rest of the visit, out of the door included.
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
/** Distance from the eye at which the carried bag is drawn (scaled to match, so it never reaches into the shop's furniture). */
const HOLD_DISTANCE = 0.55;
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
  const motion = useRef({ offer: 0, held: 0, speed: 0, phase: 0, last: new Vector3(), started: false });

  useFrame((_, dt) => {
    const g = bag.current;
    if (!g) return;
    const m = motion.current;
    const { order, pickedUp, isOpen } = useCheckout.getState();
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
    if (h === 0) {
      g.visible = true;
      g.position.copy(counterPos);
      g.quaternion.copy(counterQuat);
      g.scale.setScalar(1);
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
    m.phase += dt * (1.2 + m.speed * 3.4);
    const sway = reducedMotion ? 0 : Math.min(m.speed, 1.6) / 1.6;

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
        -halfH - height * 0.36 + Math.abs(Math.sin(m.phase)) * 0.012 * sway + Math.sin(m.phase * 0.35) * 0.002,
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
    g.visible = !closeUp;
    g.position.copy(counterPos).lerp(heldPos, h);
    // Lifted off the counter in an arc rather than dragged through it.
    g.position.y += Math.sin(Math.PI * h) * 0.16;
    g.quaternion.copy(counterQuat).slerp(heldQuat, h);
    g.scale.setScalar(MathUtils.lerp(1, scale, h));
  });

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
