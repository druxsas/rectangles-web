import { randomInt } from "node:crypto";
import { checkBotId } from "botid/server";
import { hashVisitor, isConfigured, notify, overLimit, parseOrder, storeOrder } from "@/server/orders";

/**
 * POST /api/orders — the checkout form on the iMac.
 *
 * Layers against spam, cheapest first: same-origin only, a size cap, a
 * honeypot field and a minimum fill time (both answered with a fake "ok" so
 * a bot learns nothing), Vercel BotID's invisible challenge, strict
 * validation, then a per-visitor and a site-wide rate limit. Only then is
 * the order stored and the studio notified.
 *
 * The response never carries anything but the receipt number.
 */

const MAX_BYTES = 8 * 1024;
/** Nobody fills in a name and an email in under this long. */
const MIN_FILL_MS = 1500;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const receiptNumber = () => `R-${randomInt(100000, 1000000)}`;

export async function POST(request: Request) {
  // Same-origin only: the form lives on this site.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return json({ error: "forbidden" }, 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "invalid" }, 415);

  const raw = await request.text();
  if (raw.length > MAX_BYTES) return json({ error: "invalid" }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "invalid" }, 400);
  }
  if (!body || typeof body !== "object") return json({ error: "invalid" }, 400);

  // Honeypot filled in, or submitted faster than a person can type: pretend it worked.
  if (body.website || typeof body.elapsedMs !== "number" || body.elapsedMs < MIN_FILL_MS) return json({ ok: true, number: receiptNumber() });

  const { isBot } = await checkBotId();
  if (isBot) return json({ error: "forbidden" }, 403);

  const order = parseOrder(body);
  if (!order) return json({ error: "invalid" }, 400);

  const number = receiptNumber();
  if (!isConfigured()) {
    // Local development without the services: let the walkthrough go on, store nothing.
    if (process.env.NODE_ENV !== "production") return json({ ok: true, number, stored: false });
    console.error("[orders] missing DATABASE_URL, RESEND_API_KEY or ORDER_NOTIFY_TO");
    return json({ error: "unavailable" }, 503);
  }

  try {
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    const visitor = hashVisitor(ip);
    if (await overLimit(visitor)) return json({ error: "rate_limited" }, 429);
    await storeOrder(number, order.input, order.lines, order.items, order.total, visitor);
  } catch {
    console.error("[orders] could not store an order");
    return json({ error: "unavailable" }, 503);
  }
  // The order is safe in the database; a failed email is logged, not shown.
  await notify(number, order.input, order.lines, order.total);
  return json({ ok: true, number });
}
