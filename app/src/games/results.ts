/**
 * Where the cabinet games announce a finished single-player game, so it can
 * be kept as a record (stores/profile.ts). Games against the CPU only: two
 * people sharing a cabinet are not one visitor's score.
 */

export type GameResult =
  | { game: "rumble"; won: boolean }
  /** `steps` is the finish time in 1/60 s steps; null when the race was not finished, or not on the circuit the times are kept for. */
  | { game: "drive"; place: number; steps: number | null };

let listener: ((result: GameResult) => void) | null = null;

export function onGameResult(fn: ((result: GameResult) => void) | null) {
  listener = fn;
}

export function reportResult(result: GameResult) {
  listener?.(result);
}
