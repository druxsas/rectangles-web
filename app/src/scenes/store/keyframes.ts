/**
 * Camera keyframes for the Rectangle's store walkthrough.
 *
 * Nine narrative stops derived from the brandbook §15 storyboard. The
 * scroll-driven camera rig interpolates position + lookAt + fov between
 * neighbors with a cubic ease; the DOM overlay shows the matching title.
 *
 * Inside the shop each stop faces its subject dead centre: the caption sits
 * at the bottom of the screen, and phones have no width to spare.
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
  /**
   * Framing on phones: the fov is worked out so that `span` metres, at the
   * distance of `lookAt`, fill the width of the screen whatever its shape.
   * Aimed a little low, so the subject sits above the caption.
   */
  phone?: { position: [number, number, number]; lookAt: [number, number, number]; span: number };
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
    // Square-on to the middle of the two cabinets (z 1.7 and 2.55, facing +x).
    position: [-2.75, 1.5, 2.125],
    lookAt: [-6, 1.22, 2.125],
    fov: 54,
    phone: { position: [-2.4, 1.4, 2.125], lookAt: [-5.2, 0.85, 2.125], span: 2.0 },
  },
  {
    id: "skate",
    title: "Skate",
    body: "Completes on the wall, parts beside them. Pick one to turn it around and see what it is made of.",
    position: [-2.3, 1.6, -2],
    lookAt: [-6, 1.7, -2],
    fov: 52,
    phone: { position: [-1.9, 1.5, -2], lookAt: [-5.93, 1.2, -2], span: 3.05 },
  },
  {
    id: "music",
    title: "Music",
    body: "Start the turntable to pick what plays. Records and gear hang beside it: take one to see it up close.",
    // Room on the left for the records' panel.
    position: [2.55, 1.5, -1.4],
    lookAt: [5.65, 1.32, -1.4],
    fov: 50,
    phone: { position: [3, 1.2, -1], lookAt: [5.65, 0.65, -1], span: 1.75 },
  },
  {
    id: "apparel",
    title: "Apparel",
    body: "Tees and hoodies on the steel. Pick one to turn it around and choose your size.",
    // Square-on to the middle of the apparel wall.
    position: [1.75, 1.5, 1.6],
    lookAt: [6, 1.5, 1.6],
    fov: 54,
    phone: { position: [1.4, 1.35, 1.6], lookAt: [5.9, 0.95, 1.6], span: 3.6 },
  },
  {
    id: "shop",
    title: "Shop",
    body: "Behind the counter, the iMac runs the store. Click it to browse.",
    position: [-0.75, 1.5, -4.75],
    lookAt: [-1.13, 1.22, -3.65],
    fov: 42,
    phone: { position: [-0.845, 1.45, -4.59], lookAt: [-1.135, 1.2, -3.65], span: 0.72 },
  },
  {
    id: "handoff",
    title: "Handoff",
    body: "Demo purchase confirmed. Your Rectangle's bag is ready.",
    position: [0.3, 1.55, -1.6],
    // Between William and the bag on the counter.
    lookAt: [0.95, 1.3, -4.0],
    fov: 44,
    phone: { position: [0.3, 1.55, -1.6], lookAt: [0.9, 1.17, -3.8], span: 1.35 },
  },
  {
    id: "exit",
    title: "See you soon",
    body: "Out the door with your Rectangle's bag. The receipt has every detail.",
    // Reached by backing out from the counter through the open doorway
    // (the straight line from the handoff crosses the door line at x ≈ 0.2).
    position: [0.1, 1.7, 12.5],
    lookAt: [0, 2.2, 4],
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
