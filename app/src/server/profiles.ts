import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { initialsOk } from "@/games/initials";
import { claimHash } from "@/server/orders";

/**
 * Server side of the visitor profile: an account tied to a confirmed email,
 * created after a purchase. It holds a public handle, the arcade records and
 * (through the email) the visitor's orders.
 *
 * Signing in has no password: a six-digit code (and a one-click link) is
 * emailed, valid for ten minutes. A code is only ever sent for a visitor who
 * has bought here — the address has an order or a profile, or the request
 * carries the claim key of an order placed from that browser — so the form
 * cannot be used to mail strangers. (People type throwaway addresses at a
 * demo checkout; the claim key lets them use their real one afterwards,
 * and those orders are then attached to the profile.) Sessions are random
 * tokens in an httpOnly cookie; only their hashes are stored.
 *
 * The only thing other visitors ever see is the handle and its scores. The
 * ranking also takes scores from visitors without a profile, who sign them
 * at the cabinet with three initials (app/api/arcade).
 * Configuration: DATABASE_URL, RESEND_API_KEY, ORDER_NOTIFY_FROM (sender)
 * and optionally ORDERS_HASH_SECRET — see server/orders.ts.
 */

export const SESSION_COOKIE = "rect_session";
export const SESSION_DAYS = 30;
const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
/** Codes per address per 15 min, per visitor per hour, and for the whole site per day. */
const PER_EMAIL = 3;
const PER_VISITOR = 8;
const SITE_DAY = 300;
/** Seconds between two game results from one profile (a match takes longer than this). */
const RESULT_GAP_S = 15;
/** Results played before signing in that a profile may bring along, in total. */
const IMPORT_CAP = 50;
/** Names one visitor may put on the board per day, and the whole site. */
const GUEST_DAY = 20;
const GUEST_SITE_DAY = 1000;
/** No one laps Night Drive three times faster than this (steps of 1/60 s). */
const DRIVE_MIN_STEPS = 20 * 60;
const DRIVE_MAX_STEPS = 30 * 60 * 60;

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
const HANDLE = /^[A-Za-z0-9_]{3,14}$/;
const RESERVED = new Set(["admin", "staff", "rectangles", "rectangle", "william", "player", "player1", "player2", "cpu", "anonymous", "null", "undefined"]);

export type Stats = {
  rumble: { wins: number; losses: number; streak: number; bestStreak: number };
  drive: { races: number; wins: number; best: number | null };
};
export type PublicProfile = { handle: string | null; email: string; since: string; stats: Stats };
export type ProfileOrder = { number: string; placedAt: string; items: number; total: number; lines: { title: string; variant: string | null; qty: number; price: number }[] };
/** `guest`: signed with three initials at the cabinet, not by a profile. */
export type BoardRow = { handle: string; guest: boolean; wins: number; losses: number; best: number | null };
export type Boards = { rumble: BoardRow[]; drive: BoardRow[] };
/** Where someone is on a cabinet's board: null when they are not on it. */
export type Place = { place: number; of: number; row: BoardRow } | null;
export type GameResult = { game: "rumble"; won: boolean } | { game: "drive"; place: number; steps: number | null };
export type ImportTotals = { rumble: { wins: number; losses: number; bestStreak: number }; drive: { races: number; wins: number; best: number | null } };

export function profilesConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.RESEND_API_KEY);
}

export function cleanEmail(value: unknown) {
  const email = typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";
  return EMAIL.test(email) ? email : null;
}

/** A handle as typed, or the reason it cannot be used. */
export function cleanHandle(value: unknown): { handle: string } | { error: "handle_invalid" | "handle_reserved" } {
  const handle = typeof value === "string" ? value.trim() : "";
  if (!HANDLE.test(handle)) return { error: "handle_invalid" };
  if (RESERVED.has(handle.toLowerCase())) return { error: "handle_reserved" };
  return { handle };
}

const secret = () => process.env.ORDERS_HASH_SECRET || process.env.DATABASE_URL || "rectangles";
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const codeHash = (email: string, code: string) => createHmac("sha256", secret()).update(`${email}:${code}`).digest("hex");
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

let schemaReady: Promise<unknown> | null = null;

function db() {
  const sql = neon(process.env.DATABASE_URL!);
  schemaReady ??= (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS profiles (
        id                 bigserial PRIMARY KEY,
        email              text NOT NULL UNIQUE,
        handle             text,
        handle_key         text UNIQUE,
        rumble_wins        integer NOT NULL DEFAULT 0,
        rumble_losses      integer NOT NULL DEFAULT 0,
        rumble_streak      integer NOT NULL DEFAULT 0,
        rumble_best_streak integer NOT NULL DEFAULT 0,
        drive_races        integer NOT NULL DEFAULT 0,
        drive_wins         integer NOT NULL DEFAULT 0,
        drive_best         integer,
        imported           integer NOT NULL DEFAULT 0,
        last_result_at     timestamptz,
        created_at         timestamptz NOT NULL DEFAULT now()
      )`;
    await sql`
      CREATE TABLE IF NOT EXISTS login_codes (
        id          bigserial PRIMARY KEY,
        email       text NOT NULL,
        code_hash   text NOT NULL,
        token_hash  text NOT NULL UNIQUE,
        attempts    integer NOT NULL DEFAULT 0,
        used        boolean NOT NULL DEFAULT false,
        visitor     text NOT NULL,
        created_at  timestamptz NOT NULL DEFAULT now(),
        expires_at  timestamptz NOT NULL
      )`;
    await sql`CREATE INDEX IF NOT EXISTS login_codes_email_created ON login_codes (email, created_at)`;
    // Orders the visitor proved at sign-in, attached to the profile once the code is redeemed.
    await sql`ALTER TABLE login_codes ADD COLUMN IF NOT EXISTS claims jsonb`;
    // Set on a code that confirms a new address for that profile (not a sign-in).
    await sql`ALTER TABLE login_codes ADD COLUMN IF NOT EXISTS change_for bigint`;
    await sql`ALTER TABLE IF EXISTS orders ADD COLUMN IF NOT EXISTS profile_id bigint`;
    await sql`ALTER TABLE IF EXISTS orders ADD COLUMN IF NOT EXISTS claim_hash text`;
    await sql`
      CREATE TABLE IF NOT EXISTS profile_sessions (
        token_hash  text PRIMARY KEY,
        profile_id  bigint NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
        created_at  timestamptz NOT NULL DEFAULT now(),
        expires_at  timestamptz NOT NULL
      )`;
    // Scores signed at the cabinet by visitors without a profile. player_key: the hash of a random key kept in their browser.
    await sql`
      CREATE TABLE IF NOT EXISTS arcade_scores (
        id             bigserial PRIMARY KEY,
        player_key     text NOT NULL,
        name           text NOT NULL,
        rumble_wins    integer NOT NULL DEFAULT 0,
        rumble_losses  integer NOT NULL DEFAULT 0,
        drive_best     integer,
        visitor        text NOT NULL,
        last_result_at timestamptz NOT NULL DEFAULT now(),
        created_at     timestamptz NOT NULL DEFAULT now(),
        UNIQUE (player_key, name)
      )`;
  })().catch((error) => {
    schemaReady = null;
    throw error;
  });
  return { sql, ready: schemaReady };
}

type Row = Record<string, unknown>;

function toProfile(r: Row): PublicProfile {
  return {
    handle: (r.handle as string | null) ?? null,
    email: r.email as string,
    since: new Date(r.created_at as string).toISOString(),
    stats: {
      rumble: { wins: r.rumble_wins as number, losses: r.rumble_losses as number, streak: r.rumble_streak as number, bestStreak: r.rumble_best_streak as number },
      drive: { races: r.drive_races as number, wins: r.drive_wins as number, best: (r.drive_best as number | null) ?? null },
    },
  };
}

// ---- Sign-in codes -------------------------------------------------------------

/** Claim keys sent along with a sign-in request, as the checkout issued them. The receipt number alone proves nothing: it can be guessed. */
export function cleanClaims(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((c): c is string => typeof c === "string" && /^[A-Za-z0-9_-]{32}$/.test(c)))].slice(0, 10);
}

/**
 * Issues a sign-in code for the address, if it may have one. Returns
 * "limited" when too many were asked for, null when nothing shows a purchase:
 * the address has neither an order nor a profile and none of `keys` is
 * that of a recent order (the caller answers as if a code had been sent).
 */
export async function issueCode(email: string, visitor: string, keys: string[] = []): Promise<{ code: string; token: string } | "limited" | null> {
  const { sql, ready } = db();
  await ready;
  const [counts] = await sql`
    SELECT
      count(*) FILTER (WHERE email = ${email} AND created_at > now() - interval '15 minutes')::int AS mine,
      count(*) FILTER (WHERE visitor = ${visitor} AND created_at > now() - interval '1 hour')::int AS visitor,
      count(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS everyone
    FROM login_codes`;
  if (counts.mine >= PER_EMAIL || counts.visitor >= PER_VISITOR || counts.everyone >= SITE_DAY) return "limited";

  // orders is created by server/orders.ts; a database with no orders yet has no eligible address.
  const [known] = await sql`SELECT (to_regclass('public.orders') IS NOT NULL) AS has_orders, EXISTS (SELECT 1 FROM profiles WHERE email = ${email}) AS member`;
  let eligible = known.member as boolean;
  if (!eligible && known.has_orders) eligible = (await sql`SELECT 1 FROM orders WHERE email = ${email} LIMIT 1`).length > 0;
  // Orders placed from this browser, whatever address they were placed under.
  const claims: string[] =
    known.has_orders && keys.length > 0
      ? (await sql`SELECT number FROM orders WHERE claim_hash = ANY(${keys.map(claimHash)}) AND profile_id IS NULL AND created_at > now() - interval '60 days'`).map((r) => r.number as string)
      : [];
  if (claims.length > 0) eligible = true;

  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  const token = randomBytes(32).toString("base64url");
  // Stored either way, so the limits above also count attempts on unknown addresses.
  await sql`
    INSERT INTO login_codes (email, code_hash, token_hash, visitor, expires_at, used, claims)
    VALUES (${email}, ${codeHash(email, code)}, ${sha(token)}, ${visitor}, now() + make_interval(mins => ${CODE_MINUTES}), ${!eligible}, ${JSON.stringify(claims)}::jsonb)`;
  await sql`DELETE FROM login_codes WHERE created_at < now() - interval '2 days'`;
  return eligible ? { code, token } : null;
}

/** Checks a typed code or a link token; on success signs the visitor in and returns the session token. */
export async function redeem(proof: { email: string; code: string } | { token: string }): Promise<{ session: string; profile: PublicProfile } | null> {
  const { sql, ready } = db();
  await ready;
  let email: string;
  let claims: string[] = [];
  if ("token" in proof) {
    const rows = await sql`
      UPDATE login_codes SET used = true
      WHERE token_hash = ${sha(proof.token)} AND NOT used AND change_for IS NULL AND expires_at > now() AND attempts < ${MAX_ATTEMPTS}
      RETURNING email, claims`;
    if (rows.length === 0) return null;
    email = rows[0].email as string;
    claims = (rows[0].claims as string[] | null) ?? [];
  } else {
    // The newest live code for the address; every try counts against it.
    const rows = await sql`
      UPDATE login_codes SET attempts = attempts + 1
      WHERE id = (SELECT id FROM login_codes WHERE email = ${proof.email} AND NOT used AND change_for IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1)
      RETURNING id, code_hash, attempts`;
    if (rows.length === 0 || (rows[0].attempts as number) > MAX_ATTEMPTS) return null;
    if (!sameHash(rows[0].code_hash as string, codeHash(proof.email, proof.code))) return null;
    const claimed = await sql`UPDATE login_codes SET used = true WHERE id = ${rows[0].id} AND NOT used RETURNING claims`;
    if (claimed.length === 0) return null;
    email = proof.email;
    claims = (claimed[0].claims as string[] | null) ?? [];
  }

  const [row] = await sql`
    INSERT INTO profiles (email) VALUES (${email})
    ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
    RETURNING *`;
  // The orders it claimed, and those under its email: they stay on the profile once their name and email are erased.
  const [{ has_orders }] = await sql`SELECT (to_regclass('public.orders') IS NOT NULL) AS has_orders`;
  if (has_orders) await sql`UPDATE orders SET profile_id = ${row.id} WHERE (number = ANY(${claims}) OR email = ${email}) AND profile_id IS NULL`;
  const session = randomBytes(32).toString("base64url");
  await sql`INSERT INTO profile_sessions (token_hash, profile_id, expires_at) VALUES (${sha(session)}, ${row.id}, now() + make_interval(days => ${SESSION_DAYS}))`;
  await sql`DELETE FROM profile_sessions WHERE expires_at < now()`;
  return { session, profile: toProfile(row) };
}

// ---- Sessions ------------------------------------------------------------------

export function sessionFrom(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  const token = match?.slice(SESSION_COOKIE.length + 1) ?? "";
  return /^[A-Za-z0-9_-]{20,}$/.test(token) ? token : null;
}

export function sessionCookie(token: string | null) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return token
    ? `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`
    : `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

async function memberRow(token: string | null) {
  if (!token) return null;
  const { sql, ready } = db();
  await ready;
  const rows = await sql`
    SELECT p.* FROM profile_sessions s JOIN profiles p ON p.id = s.profile_id
    WHERE s.token_hash = ${sha(token)} AND s.expires_at > now()`;
  return rows[0] ?? null;
}

export async function profileFor(token: string | null) {
  const row = await memberRow(token);
  return row ? toProfile(row) : null;
}

export async function signOut(token: string | null) {
  if (!token) return;
  const { sql, ready } = db();
  await ready;
  await sql`DELETE FROM profile_sessions WHERE token_hash = ${sha(token)}`;
}

/** Deletes the profile, its records, its sessions and its pending codes, and erases the name and email from its orders. */
export async function deleteProfile(token: string | null) {
  const row = await memberRow(token);
  if (!row) return false;
  const { sql } = db();
  await sql`DELETE FROM login_codes WHERE email = ${row.email}`;
  const [{ has_orders }] = await sql`SELECT (to_regclass('public.orders') IS NOT NULL) AS has_orders`;
  if (has_orders) await sql`UPDATE orders SET profile_id = NULL, name = '', email = '' WHERE profile_id = ${row.id} OR email = ${row.email}`;
  await sql`DELETE FROM profiles WHERE id = ${row.id}`;
  return true;
}

export async function setHandle(token: string | null, handle: string): Promise<PublicProfile | "taken" | null> {
  const row = await memberRow(token);
  if (!row) return null;
  const { sql } = db();
  try {
    const [updated] = await sql`UPDATE profiles SET handle = ${handle}, handle_key = ${handle.toLowerCase()} WHERE id = ${row.id} RETURNING *`;
    return toProfile(updated);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return "taken";
    throw error;
  }
}

// ---- Changing the email ---------------------------------------------------------

/**
 * Sends a code to the address a signed-in visitor wants to move their
 * profile to; the change only happens once that code comes back
 * (`confirmEmailChange`), so a profile can never point at an address its
 * owner cannot open.
 */
export async function issueEmailChange(token: string | null, email: string, visitor: string): Promise<{ code: string } | "limited" | "taken" | "same" | null> {
  const row = await memberRow(token);
  if (!row) return null;
  if (row.email === email) return "same";
  const { sql } = db();
  const [counts] = await sql`
    SELECT
      count(*) FILTER (WHERE email = ${email} AND created_at > now() - interval '15 minutes')::int AS mine,
      count(*) FILTER (WHERE visitor = ${visitor} AND created_at > now() - interval '1 hour')::int AS visitor,
      count(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS everyone
    FROM login_codes`;
  if (counts.mine >= PER_EMAIL || counts.visitor >= PER_VISITOR || counts.everyone >= SITE_DAY) return "limited";
  if ((await sql`SELECT 1 FROM profiles WHERE email = ${email}`).length > 0) return "taken";
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  await sql`
    INSERT INTO login_codes (email, code_hash, token_hash, visitor, expires_at, change_for)
    VALUES (${email}, ${codeHash(email, code)}, ${sha(randomBytes(32).toString("base64url"))}, ${visitor}, now() + make_interval(mins => ${CODE_MINUTES}), ${row.id})`;
  return { code };
}

/** Moves the profile to the new address once its code checks out. The orders under the old address stay with the profile. */
export async function confirmEmailChange(token: string | null, email: string, code: string): Promise<PublicProfile | "wrong_code" | "taken" | null> {
  const row = await memberRow(token);
  if (!row) return null;
  const { sql } = db();
  const rows = await sql`
    UPDATE login_codes SET attempts = attempts + 1
    WHERE id = (SELECT id FROM login_codes WHERE email = ${email} AND change_for = ${row.id} AND NOT used AND expires_at > now() ORDER BY created_at DESC LIMIT 1)
    RETURNING id, code_hash, attempts`;
  if (rows.length === 0 || (rows[0].attempts as number) > MAX_ATTEMPTS) return "wrong_code";
  if (!sameHash(rows[0].code_hash as string, codeHash(email, code))) return "wrong_code";
  if ((await sql`UPDATE login_codes SET used = true WHERE id = ${rows[0].id} AND NOT used RETURNING id`).length === 0) return "wrong_code";
  try {
    const [{ has_orders }] = await sql`SELECT (to_regclass('public.orders') IS NOT NULL) AS has_orders`;
    if (has_orders) await sql`UPDATE orders SET profile_id = ${row.id} WHERE email = ${row.email} AND profile_id IS NULL`;
    const [updated] = await sql`UPDATE profiles SET email = ${email} WHERE id = ${row.id} RETURNING *`;
    return toProfile(updated);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return "taken";
    throw error;
  }
}

// ---- Orders, records, ranking --------------------------------------------------

/** The profile's orders: those placed under its email, and those it claimed at sign-in. */
export async function ordersFor(email: string): Promise<ProfileOrder[]> {
  const { sql, ready } = db();
  await ready;
  const [{ has_orders }] = await sql`SELECT (to_regclass('public.orders') IS NOT NULL) AS has_orders`;
  if (!has_orders) return [];
  const rows = await sql`
    SELECT number, lines, items, total, created_at FROM orders
    WHERE email = ${email} OR profile_id = (SELECT id FROM profiles WHERE email = ${email})
    ORDER BY created_at DESC LIMIT 50`;
  return rows.map((r) => ({
    number: r.number as string,
    placedAt: new Date(r.created_at as string).toISOString(),
    items: r.items as number,
    total: r.total as number,
    lines: r.lines as ProfileOrder["lines"],
  }));
}

export function parseResult(body: unknown): GameResult | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (b.game === "rumble" && typeof b.won === "boolean") return { game: "rumble", won: b.won };
  if (b.game === "drive" && typeof b.place === "number" && Number.isInteger(b.place) && b.place >= 1 && b.place <= 4) {
    if (b.steps === null) return { game: "drive", place: b.place, steps: null };
    if (typeof b.steps === "number" && Number.isInteger(b.steps) && b.steps >= DRIVE_MIN_STEPS && b.steps <= DRIVE_MAX_STEPS) return { game: "drive", place: b.place, steps: b.steps };
  }
  return null;
}

/** Records one finished single-player game. Returns "too_soon" when results arrive faster than games can be played. */
export async function recordResult(token: string | null, result: GameResult): Promise<PublicProfile | "too_soon" | null> {
  const row = await memberRow(token);
  if (!row) return null;
  const { sql } = db();
  const fresh = sql`(last_result_at IS NULL OR last_result_at < now() - make_interval(secs => ${RESULT_GAP_S}))`;
  const rows =
    result.game === "rumble"
      ? result.won
        ? await sql`
            UPDATE profiles SET rumble_wins = rumble_wins + 1, rumble_streak = rumble_streak + 1,
              rumble_best_streak = GREATEST(rumble_best_streak, rumble_streak + 1), last_result_at = now()
            WHERE id = ${row.id} AND ${fresh} RETURNING *`
        : await sql`UPDATE profiles SET rumble_losses = rumble_losses + 1, rumble_streak = 0, last_result_at = now() WHERE id = ${row.id} AND ${fresh} RETURNING *`
      : await sql`
          UPDATE profiles SET drive_races = drive_races + 1, drive_wins = drive_wins + ${result.place === 1 ? 1 : 0},
            drive_best = LEAST(drive_best, ${result.steps}::integer), last_result_at = now()
          WHERE id = ${row.id} AND ${fresh} RETURNING *`;
  return rows[0] ? toProfile(rows[0]) : "too_soon";
}

const count = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);

export function parseImport(body: unknown): ImportTotals | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { rumble?: Record<string, unknown>; drive?: Record<string, unknown> };
  if (!b.rumble || !b.drive) return null;
  const best = b.drive.best;
  return {
    rumble: { wins: count(b.rumble.wins, IMPORT_CAP), losses: count(b.rumble.losses, IMPORT_CAP), bestStreak: count(b.rumble.bestStreak, IMPORT_CAP) },
    drive: {
      races: count(b.drive.races, IMPORT_CAP),
      wins: count(b.drive.wins, IMPORT_CAP),
      best: typeof best === "number" && Number.isInteger(best) && best >= DRIVE_MIN_STEPS && best <= DRIVE_MAX_STEPS ? best : null,
    },
  };
}

/** Adds the games played before signing in. Capped per profile, so it cannot be used to fill the ranking. */
export async function importResults(token: string | null, t: ImportTotals): Promise<PublicProfile | null> {
  const row = await memberRow(token);
  if (!row) return null;
  const room = Math.max(0, IMPORT_CAP - (row.imported as number));
  const wins = Math.min(t.rumble.wins, room);
  const losses = Math.min(t.rumble.losses, room - wins);
  const races = Math.min(t.drive.races, room - wins - losses);
  const driveWins = Math.min(t.drive.wins, races);
  const streak = Math.min(t.rumble.bestStreak, wins);
  const best = races > 0 ? t.drive.best : null;
  const { sql } = db();
  const [updated] = await sql`
    UPDATE profiles SET
      rumble_wins = rumble_wins + ${wins}, rumble_losses = rumble_losses + ${losses},
      rumble_best_streak = GREATEST(rumble_best_streak, ${streak}),
      drive_races = drive_races + ${races}, drive_wins = drive_wins + ${driveWins},
      drive_best = LEAST(drive_best, ${best}::integer),
      imported = imported + ${wins + losses + races}
    WHERE id = ${row.id} RETURNING *`;
  return toProfile(updated);
}

/** Everyone's scores in one list: profiles by their handle, visitors by their initials. */
const everyone = (sql: ReturnType<typeof db>["sql"]) => sql`
  SELECT 'p' || id AS who, handle, false AS guest, rumble_wins AS wins, rumble_losses AS losses, drive_best AS best, created_at FROM profiles WHERE handle IS NOT NULL
  UNION ALL
  SELECT 'g' || id AS who, name AS handle, true AS guest, rumble_wins AS wins, rumble_losses AS losses, drive_best AS best, created_at FROM arcade_scores`;
const ranked = (sql: ReturnType<typeof db>["sql"], game: GameResult["game"]) =>
  game === "rumble"
    ? sql`SELECT *, (row_number() OVER (ORDER BY wins DESC, losses ASC, created_at ASC, who ASC))::int AS place, (count(*) OVER ())::int AS total FROM (${everyone(sql)}) AS e WHERE wins > 0`
    : sql`SELECT *, (row_number() OVER (ORDER BY best ASC, created_at ASC, who ASC))::int AS place, (count(*) OVER ())::int AS total FROM (${everyone(sql)}) AS e WHERE best IS NOT NULL`;
const toBoardRow = (r: Row): BoardRow => ({ handle: r.handle as string, guest: r.guest as boolean, wins: r.wins as number, losses: r.losses as number, best: (r.best as number | null) ?? null });

/** The public ranking: names and scores only. */
export async function boards(): Promise<Boards> {
  const { sql, ready } = db();
  await ready;
  const [rumble, drive] = await Promise.all((["rumble", "drive"] as const).map((game) => sql`SELECT * FROM (${ranked(sql, game)}) AS r ORDER BY place LIMIT 10`));
  return { rumble: rumble.map(toBoardRow), drive: drive.map(toBoardRow) };
}

async function placeOf(who: string, game: GameResult["game"]): Promise<Place> {
  const { sql, ready } = db();
  await ready;
  const [r] = await sql`SELECT * FROM (${ranked(sql, game)}) AS r WHERE who = ${who}`;
  return r ? { place: r.place as number, of: r.total as number, row: toBoardRow(r) } : null;
}
export async function memberPlace(token: string | null, game: GameResult["game"]): Promise<Place> {
  const row = await memberRow(token);
  return row ? placeOf(`p${row.id}`, game) : null;
}

/** Who signs at a cabinet: the initials, and the key of their browser (as it is stored). */
export function parseGuest(body: unknown): { name: string; key: string } | null {
  if (!body || typeof body !== "object") return null;
  const { name, key } = body as Record<string, unknown>;
  if (typeof name !== "string" || !initialsOk(name) || typeof key !== "string" || !/^[a-f0-9]{32}$/.test(key)) return null;
  return { name, key: sha(key) };
}

/** Adds a finished game to the initials it is signed with, and says where that leaves them. */
export async function recordGuest(guest: { name: string; key: string }, result: GameResult, visitor: string): Promise<{ place: Place } | "limited"> {
  const { sql, ready } = db();
  await ready;
  const [seen] = await sql`
    SELECT
      (count(*) FILTER (WHERE player_key = ${guest.key} AND last_result_at > now() - make_interval(secs => ${RESULT_GAP_S})))::int AS just_now,
      (count(*) FILTER (WHERE player_key = ${guest.key} AND name = ${guest.name}))::int AS known,
      (count(*) FILTER (WHERE visitor = ${visitor} AND created_at > now() - interval '1 day'))::int AS mine,
      (count(*) FILTER (WHERE created_at > now() - interval '1 day'))::int AS all_today
    FROM arcade_scores`;
  if (seen.just_now > 0 || (!seen.known && (seen.mine >= GUEST_DAY || seen.all_today >= GUEST_SITE_DAY))) return "limited";
  const won = result.game === "rumble" && result.won ? 1 : 0;
  const lost = result.game === "rumble" && !result.won ? 1 : 0;
  const steps = result.game === "drive" ? result.steps : null;
  const [row] = await sql`
    INSERT INTO arcade_scores AS a (player_key, name, rumble_wins, rumble_losses, drive_best, visitor)
    VALUES (${guest.key}, ${guest.name}, ${won}, ${lost}, ${steps}::integer, ${visitor})
    ON CONFLICT (player_key, name) DO UPDATE SET
      rumble_wins = a.rumble_wins + EXCLUDED.rumble_wins, rumble_losses = a.rumble_losses + EXCLUDED.rumble_losses,
      drive_best = LEAST(a.drive_best, EXCLUDED.drive_best), last_result_at = now()
    RETURNING id`;
  return { place: await placeOf(`g${row.id}`, result.game) };
}

/** Their games are on a profile now: the initials would be the same person twice. */
export async function forgetGuest(guest: { name: string; key: string }) {
  const { sql, ready } = db();
  await ready;
  await sql`DELETE FROM arcade_scores WHERE player_key = ${guest.key} AND name = ${guest.name}`;
}

// ---- Email ---------------------------------------------------------------------

/**
 * Emails a code: to sign in (with the one-click `link`), or, with no link,
 * to confirm the new address of a profile. Returns false (without throwing)
 * if the provider refuses.
 */
export async function sendCode(email: string, code: string, link: string | null) {
  const title = link ? "your sign-in code" : "confirm your new email";
  const html = `<div style="font-family:ui-monospace,Menlo,monospace;font-size:14px;color:#101113;max-width:480px">
<h2 style="font-family:Impact,sans-serif;font-weight:400;font-size:28px;margin:0 0 12px">RECTANGLE'S — ${title.toUpperCase()}</h2>
<p style="margin:0 0 12px">Type this code in the profile panel:</p>
<p style="font-size:34px;letter-spacing:8px;font-weight:700;margin:0 0 16px">${code}</p>
${link ? `<p style="margin:0 0 16px">Or open the store already signed in: <a href="${link}" style="color:#165dfa">sign in to Rectangle's</a></p>` : ""}
<p style="margin:0;color:#6b7076">Valid for ${CODE_MINUTES} minutes, one use. If you did not ask for it, ignore this email: nothing happens without the code.</p>
</div>`;
  const text = [
    `Rectangle's — ${title}`,
    "",
    `Code: ${code}`,
    ...(link ? [`Or open the store already signed in: ${link}`] : []),
    "",
    `Valid for ${CODE_MINUTES} minutes, one use. If you did not ask for it, ignore this email.`,
  ].join("\n");
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.ORDER_NOTIFY_FROM || "Rectangle's <onboarding@resend.dev>",
        to: [email],
        subject: link ? `Rectangle's — sign-in code ${code}` : `Rectangle's — confirm your new email: ${code}`,
        html,
        text,
      }),
    });
    if (!res.ok) console.error(`[profiles] sign-in email refused: HTTP ${res.status}`);
    return res.ok;
  } catch {
    console.error("[profiles] sign-in email failed");
    return false;
  }
}
