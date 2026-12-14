import { checkBotId } from "botid/server";
import { clientIp, json, readJson, sameOrigin, siteOrigin } from "@/server/http";
import { hashVisitor } from "@/server/orders";
import { cleanEmail, cleanOrderNumbers, issueCode, profilesConfigured, sendCode } from "@/server/profiles";

/**
 * POST /api/profile/login — asks for a sign-in code by email.
 *
 * Same-origin, honeypot, BotID and rate limits, like the checkout form. A
 * code is sent when something shows a purchase: the address has an order or
 * a profile, or `orders` carries the receipt number of an order placed from
 * this browser. The answer is the same either way, so the form reveals
 * nothing about who shops here.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request);
  if (!body) return json({ error: "invalid" }, 400);
  if (body.website) return json({ ok: true });

  const { isBot } = await checkBotId();
  if (isBot) return json({ error: "forbidden" }, 403);

  const email = cleanEmail(body.email);
  if (!email) return json({ error: "invalid" }, 400);
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);

  try {
    const issued = await issueCode(email, hashVisitor(clientIp(request)), cleanOrderNumbers(body.orders));
    if (issued === "limited") return json({ error: "rate_limited" }, 429);
    if (issued) {
      const sent = await sendCode(email, issued.code, `${siteOrigin(request)}/?login=${issued.token}`);
      if (!sent) return json({ error: "unavailable" }, 503);
    }
  } catch {
    console.error("[profiles] could not issue a sign-in code");
    return json({ error: "unavailable" }, 503);
  }
  return json({ ok: true });
}
