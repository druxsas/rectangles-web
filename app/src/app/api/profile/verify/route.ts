import { json, readJson, sameOrigin } from "@/server/http";
import { boards, cleanEmail, ordersFor, profilesConfigured, redeem, sessionCookie } from "@/server/profiles";

/**
 * POST /api/profile/verify — trades the emailed code ({ email, code }) or the
 * link's token ({ token }) for a session cookie. Wrong, expired and used-up
 * proofs all get the same answer.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request);
  if (!body) return json({ error: "invalid" }, 400);
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);

  const email = cleanEmail(body.email);
  const code = typeof body.code === "string" && /^\d{6}$/.test(body.code) ? body.code : null;
  const token = typeof body.token === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(body.token) ? body.token : null;
  if (!token && !(email && code)) return json({ error: "invalid" }, 400);

  try {
    const result = await redeem(token ? { token } : { email: email!, code: code! });
    if (!result) return json({ error: "wrong_code" }, 401);
    const [orders, ranking] = await Promise.all([ordersFor(result.profile.email), boards()]);
    return json({ ok: true, profile: result.profile, orders, boards: ranking }, 200, { "Set-Cookie": sessionCookie(result.session) });
  } catch {
    console.error("[profiles] could not verify a sign-in");
    return json({ error: "unavailable" }, 503);
  }
}
