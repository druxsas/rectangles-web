/**
 * Camera keyframes for the Rectangle's store walkthrough.
 *
 * Nine narrative stops derived from the brandbook §15 storyboard. The
 * scroll-driven camera rig interpolates position + lookAt + fov between
 * neighbors with a cubic ease; the DOM overlay shows the matching title.
 *
 * World axes: +X right, +Y up, +Z toward viewer.
 * Store box: 12 × 4.2 × 10 m centered on X/Z, floor at Y=0 (see Store.tsx).
 */

export type Keyframe = {
  id: string;
  title: string;
  body: string;
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
};

export const KEYFRAMES: Keyframe[] = [
  {
    id: "facade",
    title: "Facade",
    body: "Skate, music, games, apparel. Warm light behind the glass.",
    position: [0, 1.75, 15],
    lookAt: [0, 2.3, 4],
    fov: 56,
  },
  {
    id: "entrance",
    title: "Entrance",
    body: "Step inside. See what's over here.",
    position: [0, 1.65, 4.0],
    lookAt: [0, 1.55, -5],
    fov: 58,
  },
  {
    id: "games",
    title: "Games",
    body: "Rooftop Rumble and Night Drive. Pick a cabinet and play.",
    // Square-on to the two cabinets (they stand at z 1.7 and 2.55, facing
    // +x), a touch left of their centre so they sit clear of the caption.
    position: [-2.75, 1.5, 2.4],
    lookAt: [-6, 1.22, 2.4],
    fov: 54,
  },
  {
    id: "skate",
    title: "Skate",
    body: "Completes on the wall. Pick one to turn it around and see what it is made of.",
    position: [-2.3, 1.6, -1.2],
    lookAt: [-6, 1.7, -1.45],
    fov: 52,
  },
  {
    id: "music",
    title: "Music",
    body: "A turntable between two towers. Click or tap it to pick what plays.",
    position: [2.9, 1.45, -1.5],
    lookAt: [5.65, 1.3, -1.35],
    fov: 50,
  },
  {
    id: "apparel",
    title: "Apparel",
    body: "Tees and hoodies on the steel. Pick one to turn it around and choose your size.",
    // Square-on to the apparel wall, a touch left of its middle so the
    // garments sit clear of the caption.
    position: [1.75, 1.5, 0.95],
    lookAt: [6, 1.5, 1.2],
    fov: 54,
  },
  {
    id: "shop",
    title: "Shop",
    body: "Behind the counter, the iMac runs the store. Click it to browse.",
    position: [-0.75, 1.5, -4.75],
    lookAt: [-0.9, 1.25, -3.6],
    fov: 42,
  },
  {
    id: "handoff",
    title: "Handoff",
    body: "Demo purchase confirmed. Your Rectangle's bag is ready.",
    position: [0.3, 1.55, -1.6],
    lookAt: [0.75, 1.3, -4.0],
    fov: 44,
  },
  {
    id: "exit",
    title: "See you soon",
    body: "Out the door with your Rectangle's bag. The receipt has every detail.",
    // Reached by backing out from the counter through the open doorway
    // (the straight line from the handoff crosses the door line at x ≈ 0.2).
    position: [0.1, 1.7, 12.5],
    lookAt: [-0.5, 2.2, 4],
    fov: 54,
  },
];

export const SECTION_COUNT = KEYFRAMES.length;

/**
 * Centre of the open doorway at camera height. Direct flights (menu /
 * hotspot jumps) that cross the storefront are routed through this point so
 * the camera walks in through the door instead of through the glass.
 */
export const DOOR_PASS: [number, number, number] = [0, 1.65, 5];
/** Half-width around the door centre where a straight crossing is already fine. */
export const DOOR_CLEAR = 0.45;
