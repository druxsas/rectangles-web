import { checkBotId } from "botid/server";
import { clientIp, json, readJson, sameOrigin } from "@/server/http";
import { forgetOldBuyers, hashVisitor, isConfigured, newReceipt, notify, overLimit, parseOrder, storeOrder } from "@/server/orders";

/**
 * POST /api/orders — the checkout form on the iMac.
 *
 * Layers against spam, cheapest first: same-origin only, a size cap, a
 * honeypot field and a minimum fill time (both answered with a fake "ok" so
 * a bot learns nothing), strict validation, Vercel BotID's invisible
 * challenge, then a per-visitor and a site-wide rate limit. Only then is
 * the order stored and the studio notified.
 *
 * The response never carries anything but the receipt number and the claim
 * key, which later proves to the profile sign-in that the order was placed
 * from this browser.
 */

const MAX_BYTES = 8 * 1024;
/** Nobody fills in a name and an email in under this long. */
const MIN_FILL_MS = 1500;

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request, MAX_BYTES);
  if (!body) return json({ error: "invalid" }, 400);

  // Honeypot filled in, or submitted faster than a person can type: pretend it worked.
  if (body.website || typeof body.elapsedMs !== "number" || body.elapsedMs < MIN_FILL_MS) return json({ ok: true, ...newReceipt() });

  const order = parseOrder(body);
  if (!order) return json({ error: "invalid" }, 400);

  if (!isConfigured()) {
    // Local development without the services: let the walkthrough go on, store nothing.
    if (process.env.NODE_ENV !== "production") return json({ ok: true, ...newReceipt(), stored: false });
    console.error("[orders] missing DATABASE_URL, RESEND_API_KEY or ORDER_NOTIFY_TO");
    return json({ error: "unavailable" }, 503);
  }

  const { isBot } = await checkBotId();
  if (isBot) return json({ error: "forbidden" }, 403);

  let receipt: { number: string; claim: string };
  try {
    const visitor = hashVisitor(clientIp(request));
    if (await overLimit(visitor)) return json({ error: "rate_limited" }, 429);
    receipt = await storeOrder(order.input, order.lines, order.items, order.total, visitor);
  } catch {
    console.error("[orders] could not store an order");
    return json({ error: "unavailable" }, 503);
  }
  // The order is safe in the database; a failed email or clean-up is logged, not shown.
  await Promise.all([
    notify(receipt.number, order.input, order.lines, order.total),
    forgetOldBuyers().catch(() => console.error("[orders] could not erase old buyers")),
  ]);
  return json({ ok: true, ...receipt });
}
