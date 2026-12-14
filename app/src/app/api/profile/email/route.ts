import { clientIp, json, readJson, sameOrigin } from "@/server/http";
import { hashVisitor } from "@/server/orders";
import { cleanEmail, confirmEmailChange, issueEmailChange, ordersFor, profilesConfigured, sendCode, sessionFrom } from "@/server/profiles";

/**
 * /api/profile/email — move a profile to another address (signed in only).
 *   POST { email }        sends a code to the new address
 *   PUT  { email, code }  confirms it; only then does the profile change
 */

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request);
  const email = cleanEmail(body?.email);
  if (!email) return json({ error: "invalid" }, 400);
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);
  try {
    const issued = await issueEmailChange(sessionFrom(request), email, hashVisitor(clientIp(request)));
    if (!issued) return json({ error: "signed_out" }, 401);
    if (issued === "limited") return json({ error: "rate_limited" }, 429);
    if (issued === "taken") return json({ error: "email_taken" }, 409);
    if (issued === "same") return json({ error: "email_same" }, 400);
    if (!(await sendCode(email, issued.code, null))) return json({ error: "unavailable" }, 503);
    return json({ ok: true });
  } catch {
    console.error("[profiles] could not start an email change");
    return json({ error: "unavailable" }, 503);
  }
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request);
  const email = cleanEmail(body?.email);
  const code = typeof body?.code === "string" && /^\d{6}$/.test(body.code) ? body.code : null;
  if (!email || !code) return json({ error: "invalid" }, 400);
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);
  try {
    const profile = await confirmEmailChange(sessionFrom(request), email, code);
    if (!profile) return json({ error: "signed_out" }, 401);
    if (profile === "wrong_code") return json({ error: "wrong_code" }, 401);
    if (profile === "taken") return json({ error: "email_taken" }, 409);
    return json({ ok: true, profile, orders: await ordersFor(profile.email) });
  } catch {
    console.error("[profiles] could not confirm an email change");
    return json({ error: "unavailable" }, 503);
  }
}
