/**
 * What happens in a game that is felt outside its picture: each cue is
 * turned into sound (games/audio.ts), vibration (games/haptics.ts) and light
 * on the cabinet (`glow`, read by scenes/store/ArcadeArt.tsx).
 *
 * Only the cabinet being played is heard like that. With nobody playing, the
 * games idle on their titles and demos: what happens in them can be
 * overheard from the shop floor (components/shop-sound.tsx).
 */
export type Cue =
  // Menus and match flow
  | "move" | "confirm" | "pause" | "round" | "go" | "win" | "lose"
  // Rooftop Rumble
  | "swing" | "jump" | "land" | "hit" | "heavy" | "block" | "wave" | "rise" | "rush" | "board" | "ko" | "falling" | "clang" | "uppercut" | "splash" | "spin" | "tired"
  // Night Drive
  | "count" | "nitro" | "crash" | "lap" | "finish";

type Listener = (cue: Cue) => void;
const listeners = new Set<Listener>();
let on = false;

export function onCue(fn: Listener) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
/** What the cabinets do on their own. */
let overheard: Listener | null = null;
export function overhear(fn: Listener | null) {
  overheard = fn;
}
export function setCues(active: boolean) {
  on = active;
  if (!active) glow.power = 0;
}

/** Light thrown by the screen onto the cabinet: a burst that dies away. */
export const glow = { power: 0, color: "#165dfa" };
const LIGHT: Partial<Record<Cue, [power: number, color: string]>> = {
  hit: [0.5, "#ffe2a8"], heavy: [0.8, "#ffd27a"], block: [0.35, "#9fd0ff"], wave: [0.7, "#5b93ff"], rise: [0.6, "#ff8d92"], rush: [0.6, "#ffb066"], board: [0.5, "#7fe0a8"],
  ko: [1.6, "#ff5a5f"], clang: [1.2, "#f0c541"], uppercut: [0.5, "#f7f7f3"], splash: [1.2, "#9fd8ff"], win: [2, "#7fb0ff"], lose: [0.8, "#e5484d"], go: [1.2, "#7fb0ff"], nitro: [1.2, "#7fb0ff"], crash: [1, "#ff8a4c"], lap: [0.9, "#f7f7f3"], finish: [2, "#f7f7f3"], confirm: [0.6, "#7fb0ff"],
};

export function cue(name: Cue) {
  if (!on) return overheard?.(name);
  const light = LIGHT[name];
  if (light && light[0] > glow.power) {
    glow.power = light[0];
    glow.color = light[1];
  }
  for (const fn of listeners) fn(name);
}
