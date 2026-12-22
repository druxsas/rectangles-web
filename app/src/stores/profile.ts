import { create } from "zustand";
import { persist } from "zustand/middleware";
import { onGameResult, setRanking, type GameResult } from "@/games/results";
import { useArcade } from "@/stores/arcade";
import { useCheckout } from "@/stores/checkout";
import type { BoardRow, Boards, ImportTotals, Place, ProfileOrder, PublicProfile, Stats } from "@/server/profiles";

/**
 * The visitor's profile: who is signed in (an account confirmed by email,
 * offered after a purchase), their orders, their arcade records and the
 * store's ranking. The panel is components/profile/ProfilePanel.
 *
 * Records are kept in this browser too, so games played before signing in
 * are not lost: `pending` holds what the server has not counted yet and is
 * handed over on sign-in.
 */

export type { Boards, ProfileOrder, PublicProfile, Stats };

const NO_STATS: Stats = { rumble: { wins: 0, losses: 0, streak: 0, bestStreak: 0 }, drive: { races: 0, wins: 0, best: null } };
const NO_PENDING: ImportTotals = { rumble: { wins: 0, losses: 0, bestStreak: 0 }, drive: { races: 0, wins: 0, best: null } };
const NO_BOARDS: Boards = { rumble: [], drive: [] };

const lower = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));

function addToStats(s: Stats, r: GameResult): Stats {
  if (r.game === "rumble") {
    const streak = r.won ? s.rumble.streak + 1 : 0;
    return { ...s, rumble: { wins: s.rumble.wins + (r.won ? 1 : 0), losses: s.rumble.losses + (r.won ? 0 : 1), streak, bestStreak: Math.max(s.rumble.bestStreak, streak) } };
  }
  return { ...s, drive: { races: s.drive.races + 1, wins: s.drive.wins + (r.place === 1 ? 1 : 0), best: lower(s.drive.best, r.steps) } };
}

function addToPending(p: ImportTotals, r: GameResult, streak: number): ImportTotals {
  if (r.game === "rumble")
    return { ...p, rumble: { wins: p.rumble.wins + (r.won ? 1 : 0), losses: p.rumble.losses + (r.won ? 0 : 1), bestStreak: Math.max(p.rumble.bestStreak, streak) } };
  return { ...p, drive: { races: p.drive.races + 1, wins: p.drive.wins + (r.place === 1 ? 1 : 0), best: lower(p.drive.best, r.steps) } };
}

const hasPending = (p: ImportTotals) => p.rumble.wins + p.rumble.losses + p.drive.races > 0;

type Answer = { ok?: boolean; error?: string; profile?: PublicProfile | null; orders?: ProfileOrder[]; boards?: Boards; place?: Place; available?: boolean };

async function call(path: string, method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown): Promise<Answer> {
  try {
    const res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data: Answer = await res.json().catch(() => ({}));
    return res.ok ? data : { error: data.error ?? "unavailable" };
  } catch {
    return { error: "offline" };
  }
}

/** The server's answer to the last game, for the ranking shown after it. */
let counted: Promise<Answer> | null = null;

type ProfileState = {
  /** False until the first answer from the server. */
  ready: boolean;
  /** False where the profile service is not set up (local development without the database). */
  available: boolean;
  profile: PublicProfile | null;
  orders: ProfileOrder[];
  boards: Boards;
  panelOpen: boolean;
  /** The email typed at checkout, to save typing it again. Kept in memory only. */
  emailHint: string;
  /** Records made in this browser. */
  local: Stats;
  /** Games the server has not counted yet. */
  pending: ImportTotals;
  /** How this browser signs at the cabinets without a profile: a random key, and the initials used last. */
  player: { key: string; name: string } | null;
  openPanel: () => void;
  closePanel: () => void;
  setEmailHint: (email: string) => void;
  load: () => Promise<void>;
  /** Each returns null on success, or an error code for the panel to explain. */
  requestCode: (email: string, website: string) => Promise<string | null>;
  verify: (proof: { email: string; code: string } | { token: string }) => Promise<string | null>;
  setHandle: (handle: string) => Promise<string | null>;
  /** Moving the profile to another address: a code goes to the new one, and confirming it makes the change. */
  requestEmailChange: (email: string) => Promise<string | null>;
  confirmEmailChange: (email: string, code: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  remove: () => Promise<string | null>;
  report: (result: GameResult) => void;
};

export const useProfile = create<ProfileState>()(
  persist(
    (set, get) => {
      const take = (a: Answer) => set((s) => ({ profile: a.profile === undefined ? s.profile : a.profile, orders: a.orders ?? s.orders, boards: a.boards ?? s.boards }));

      /** Hands the games played while signed out over to the server. */
      const handOver = async () => {
        const { pending, profile, player } = get();
        if (!profile || !hasPending(pending)) return;
        const a = await call("/api/profile/results", "POST", { import: pending, guest: player ?? undefined });
        if (a.error) return;
        set({ pending: NO_PENDING });
        take(a);
      };

      return {
        ready: false,
        available: true,
        profile: null,
        orders: [],
        boards: NO_BOARDS,
        panelOpen: false,
        emailHint: "",
        local: NO_STATS,
        pending: NO_PENDING,
        player: null,

        openPanel: () => {
          set({ panelOpen: true });
          void get().load();
        },
        closePanel: () => set({ panelOpen: false }),
        setEmailHint: (emailHint) => set({ emailHint }),

        load: async () => {
          const a = await call("/api/profile", "GET");
          if (a.error) {
            set({ ready: true });
            return;
          }
          set({ ready: true, available: a.available !== false, profile: a.profile ?? null, orders: a.orders ?? [], boards: a.boards ?? NO_BOARDS });
          await handOver();
        },

        // The claim keys of this browser's purchases go along: they show the visitor has bought here,
        // whatever address the order was placed under, and end up on the profile.
        requestCode: async (email, website) => {
          const claims = useCheckout
            .getState()
            .orders.slice(-10)
            .flatMap((o) => o.claim ?? []);
          return (await call("/api/profile/login", "POST", { email, website, claims })).error ?? null;
        },

        verify: async (proof) => {
          const a = await call("/api/profile/verify", "POST", proof);
          if (a.error) return a.error;
          take(a);
          await handOver();
          return null;
        },

        setHandle: async (handle) => {
          const a = await call("/api/profile", "PATCH", { handle });
          if (a.error) return a.error;
          take(a);
          return null;
        },

        requestEmailChange: async (email) => (await call("/api/profile/email", "POST", { email })).error ?? null,

        confirmEmailChange: async (email, code) => {
          const a = await call("/api/profile/email", "PUT", { email, code });
          if (a.error) return a.error;
          take(a);
          return null;
        },

        signOut: async () => {
          await call("/api/profile/logout", "POST", {});
          set({ profile: null, orders: [] });
        },

        remove: async () => {
          const a = await call("/api/profile", "DELETE");
          if (a.error) return a.error;
          set({ profile: null, orders: [], local: NO_STATS, pending: NO_PENDING, player: null });
          void get().load();
          return null;
        },

        report: (result) => {
          const local = addToStats(get().local, result);
          set({ local });
          const keep = () => set((s) => ({ pending: addToPending(s.pending, result, local.rumble.streak) }));
          if (!get().profile) {
            keep();
            return;
          }
          counted = call("/api/profile/results", "POST", result);
          void counted.then((a) => {
            // Refused as implausible or too frequent: dropped. Anything else: kept for later.
            if (!a.error) take(a);
            else if (a.error !== "invalid" && a.error !== "rate_limited") keep();
          });
        },
      };
    },
    {
      name: "rectangles:records",
      version: 1,
      skipHydration: true,
      partialize: (s) => ({ local: s.local, pending: s.pending, player: s.player }),
    },
  ),
);

/** Signed in with a handle: that is the name on the board. */
const signed = () => Boolean(useProfile.getState().profile?.handle);

/** Sends a game to the ranking and tells where it leaves the player (games/ending.ts shows it). */
async function rank(result: GameResult, name: string | null) {
  let answer: Answer;
  if (signed() && counted) answer = await counted;
  else if (name) {
    const key = useProfile.getState().player?.key ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    useProfile.setState({ player: { key, name } });
    answer = await call("/api/arcade", "POST", { ...result, name, key });
  } else answer = await call("/api/arcade", "GET");
  if (answer.error || !answer.boards) return null;
  useProfile.setState({ boards: answer.boards });
  const line = (r: BoardRow) => ({ name: r.handle, score: result.game === "rumble" ? `${r.wins}W ${r.losses}L` : driveTime(r.best ?? 0) });
  const at = answer.place ?? null;
  return { rows: answer.boards[result.game].map(line), place: at?.place ?? null, of: at?.of ?? 0, mine: at && line(at.row) };
}

// The cabinets report here (games/results.ts).
if (typeof window !== "undefined") {
  onGameResult((result) => useProfile.getState().report(result));
  setRanking({ signed, last: () => useProfile.getState().player?.name ?? null, submit: rank, leave: () => useArcade.getState().close() });
}

/** Night Drive times are counted in 1/60 s steps: 4530 → "1:15.50". */
export function driveTime(steps: number) {
  const cs = Math.round((steps / 60) * 100);
  const m = Math.floor(cs / 6000);
  return `${m}:${String(Math.floor((cs % 6000) / 100)).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}

// Screenshot / test aid, like `window.__checkout`: always in dev, `?debug=1` in production.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  (window as unknown as { __profile: unknown }).__profile = useProfile;
