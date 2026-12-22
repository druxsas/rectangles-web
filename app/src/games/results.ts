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

/** The ranking as a cabinet shows it: the best, and where the player stands (`place` null: not on it). */
export type Standing = { rows: { name: string; score: string }[]; place: number | null; of: number; mine: { name: string; score: string } | null };

/** The store's ranking, for the screen after a game (ending.ts). Provided by stores/profile.ts: the games know nothing of accounts or servers. */
export type Ranking = {
  /** A profile signs the score: no initials to ask for. */
  signed(): boolean;
  /** The initials used last in this browser. */
  last(): string | null;
  /** Where that leaves the player; null when the ranking cannot be reached. */
  submit(result: GameResult, initials: string | null): Promise<Standing | null>;
  /** Step away from the cabinet. */
  leave(): void;
};

let board: Ranking | null = null;
export const ranking = () => board;
export function setRanking(r: Ranking | null) {
  board = r;
}
