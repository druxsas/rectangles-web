import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { productById } from "@/stores/checkout";

/**
 * Server side of the checkout form: validates what the browser sent, stores
 * the order (name, email, lines) in Postgres and notifies the studio by email.
 *
 * Only the receipt number and its claim key go back to the browser, and no
 * personal data is logged. The name and email are erased from an order after
 * a year (`forgetOldBuyers`), or when its owner deletes their profile.
 * Configuration comes from environment variables only — this
 * repository is public, so no address or key may live in the code:
 *
 *   DATABASE_URL        Postgres connection string (Neon)
 *   RESEND_API_KEY      Resend API key, to send the notification
 *   ORDER_NOTIFY_TO     inbox that receives each order
 *   ORDER_NOTIFY_FROM   verified sender, e.g. "Rectangle's <orders@your-domain>"
 *                       (optional: defaults to Resend's test sender, which only
 *                       delivers to the Resend account's own address)
 *   ORDERS_HASH_SECRET  key used to hash visitor IPs for rate limiting (optional)
 */

export type OrderInput = {
  name: string;
  email: string;
  lines: { productId: string; variant?: string; qty: number }[];
};

export type StoredLine = { title: string; variant: string | null; qty: number; price: number };

const MAX_LINES = 30;
const MAX_QTY = 20;
/** Orders one visitor (hashed IP) may place per hour, and the whole site per day. */
const PER_VISITOR_HOUR = 5;
const SITE_DAY = 150;
/** How long an order keeps its buyer's name and email, months. */
const KEEP_MONTHS = 12;

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

/** Collapse whitespace and drop control characters; cap the length. */
function clean(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Returns the validated order, or null when anything is off. Prices and titles come from the catalog, never from the browser. */
export function parseOrder(body: unknown): { input: OrderInput; lines: StoredLine[]; items: number; total: number } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const name = clean(b.name, 80);
  const email = clean(b.email, 254).toLowerCase();
  if (name.length < 1 || !EMAIL.test(email) || b.consent !== true) return null;
  if (!Array.isArray(b.lines) || b.lines.length === 0 || b.lines.length > MAX_LINES) return null;

  const input: OrderInput = { name, email, lines: [] };
  const lines: StoredLine[] = [];
  for (const raw of b.lines) {
    if (!raw || typeof raw !== "object") return null;
    const l = raw as Record<string, unknown>;
    const product = productById(typeof l.productId === "string" ? l.productId : null);
    const qty = typeof l.qty === "number" && Number.isInteger(l.qty) ? l.qty : 0;
    if (!product || qty < 1 || qty > MAX_QTY) return null;
    const variant = clean(l.variant, 160) || undefined;
    input.lines.push({ productId: product.id, variant, qty });
    lines.push({ title: product.title, variant: variant ?? null, qty, price: product.price });
  }
  return {
    input,
    lines,
    items: lines.reduce((n, l) => n + l.qty, 0),
    total: lines.reduce((n, l) => n + l.price * l.qty, 0),
  };
}

export function isConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.RESEND_API_KEY && process.env.ORDER_NOTIFY_TO);
}

/** One-way hash of the visitor's IP: enough to rate-limit, useless to identify anyone. */
export function hashVisitor(ip: string) {
  const key = process.env.ORDERS_HASH_SECRET || process.env.DATABASE_URL || "rectangles";
  return createHmac("sha256", key).update(ip).digest("hex").slice(0, 32);
}

/** Six digits are easy to read out, and to guess: what proves an order is yours is its claim key. */
const receiptNumber = () => `R-${randomInt(100000, 1000000)}`;

/** What is stored of a claim key, and compared at sign-in (server/profiles.ts). */
export const claimHash = (claim: string) => createHash("sha256").update(claim).digest("hex");

/** A receipt number and a claim key for an order. */
export const newReceipt = () => ({ number: receiptNumber(), claim: randomBytes(24).toString("base64url") });

let schemaReady: Promise<unknown> | null = null;

function db() {
  const sql = neon(process.env.DATABASE_URL!);
  schemaReady ??= sql`
    CREATE TABLE IF NOT EXISTS orders (
      id          bigserial PRIMARY KEY,
      number      text NOT NULL UNIQUE,
      name        text NOT NULL,
      email       text NOT NULL,
      lines       jsonb NOT NULL,
      items       integer NOT NULL,
      total       integer NOT NULL,
      visitor     text NOT NULL,
      notified    boolean NOT NULL DEFAULT false,
      created_at  timestamptz NOT NULL DEFAULT now(),
      profile_id  bigint,
      claim_hash  text
    )`
    .then(() => sql`CREATE INDEX IF NOT EXISTS orders_visitor_created ON orders (visitor, created_at)`)
    // The profile that claimed the order (server/profiles.ts); added after the first release.
    .then(() => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS profile_id bigint`)
    .then(() => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS claim_hash text`)
    // One failed connection must not turn away every order after it: the next one tries again.
    .catch((error) => {
      schemaReady = null;
      throw error;
    });
  return { sql, ready: schemaReady };
}

/** True when this visitor, or the site as a whole, has sent too many orders lately. */
export async function overLimit(visitor: string) {
  const { sql, ready } = db();
  await ready;
  const rows = await sql`
    SELECT
      count(*) FILTER (WHERE visitor = ${visitor} AND created_at > now() - interval '1 hour')::int AS mine,
      count(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS everyone
    FROM orders`;
  return rows[0].mine >= PER_VISITOR_HOUR || rows[0].everyone >= SITE_DAY;
}

/** Stores the order and returns its receipt number and claim key. */
export async function storeOrder(input: OrderInput, lines: StoredLine[], items: number, total: number, visitor: string) {
  const { sql, ready } = db();
  await ready;
  // The number may already be taken: draw another.
  for (let tries = 0; tries < 5; tries++) {
    const { number, claim } = newReceipt();
    const stored = await sql`
      INSERT INTO orders (number, name, email, lines, items, total, visitor, claim_hash)
      VALUES (${number}, ${input.name}, ${input.email}, ${JSON.stringify(lines)}::jsonb, ${items}, ${total}, ${visitor}, ${claimHash(claim)})
      ON CONFLICT (number) DO NOTHING
      RETURNING id`;
    if (stored.length > 0) return { number, claim };
  }
  throw new Error("no free receipt number");
}

/** Erases the name and email from orders older than KEEP_MONTHS; what was bought stays. */
export async function forgetOldBuyers() {
  const { sql, ready } = db();
  await ready;
  await sql`UPDATE orders SET name = '', email = '' WHERE created_at < now() - make_interval(months => ${KEEP_MONTHS}) AND (name <> '' OR email <> '')`;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Emails the order to the studio inbox. Returns false (without throwing) if the provider refuses. */
export async function notify(number: string, input: OrderInput, lines: StoredLine[], total: number) {
  const rows = lines
    .map(
      (l) =>
        `<tr><td style="padding:6px 12px 6px 0">${l.qty} × ${escapeHtml(l.title)}${l.variant ? `<br><span style="color:#6b7076">${escapeHtml(l.variant)}</span>` : ""}</td><td style="padding:6px 0;text-align:right;vertical-align:top">$${l.price * l.qty}</td></tr>`,
    )
    .join("");
  const html = `<div style="font-family:ui-monospace,Menlo,monospace;font-size:14px;color:#101113;max-width:520px">
<h2 style="font-family:Impact,sans-serif;font-weight:400;font-size:28px;margin:0 0 12px">RECTANGLE'S — ORDER ${escapeHtml(number)}</h2>
<p style="margin:0 0 4px"><strong>Name:</strong> ${escapeHtml(input.name)}</p>
<p style="margin:0 0 16px"><strong>Email:</strong> ${escapeHtml(input.email)}</p>
<table style="border-collapse:collapse;width:100%;border-top:1px dashed #101113;border-bottom:1px dashed #101113">${rows}</table>
<p style="margin:12px 0 0;font-size:18px"><strong>Total: $${total}</strong> (demo purchase — nothing was charged)</p>
</div>`;
  const text = [
    `Rectangle's — order ${number}`,
    `Name: ${input.name}`,
    `Email: ${input.email}`,
    "",
    ...lines.map((l) => `${l.qty} x ${l.title}${l.variant ? ` (${l.variant})` : ""} — $${l.price * l.qty}`),
    "",
    `Total: $${total} (demo purchase, nothing was charged)`,
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.ORDER_NOTIFY_FROM || "Rectangle's <onboarding@resend.dev>",
        to: [process.env.ORDER_NOTIFY_TO],
        reply_to: input.email,
        subject: `Rectangle's — order ${number} ($${total})`,
        html,
        text,
      }),
    });
    if (!res.ok) console.error(`[orders] notification refused for ${number}: HTTP ${res.status}`);
    else await db().sql`UPDATE orders SET notified = true WHERE number = ${number}`;
    return res.ok;
  } catch {
    console.error(`[orders] notification failed for ${number}`);
    return false;
  }
}
