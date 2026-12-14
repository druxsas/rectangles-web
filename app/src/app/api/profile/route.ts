import { json, readJson, sameOrigin } from "@/server/http";
import { boards, cleanHandle, deleteProfile, ordersFor, profileFor, profilesConfigured, sessionCookie, sessionFrom, setHandle } from "@/server/profiles";

/**
 * /api/profile
 *   GET     who is signed in (profile + their orders), plus the public ranking
 *   PATCH   choose the handle shown in the ranking ({ handle })
 *   DELETE  delete the profile and its records
 */

export async function GET(request: Request) {
  if (!profilesConfigured()) return json({ profile: null, orders: [], boards: { rumble: [], drive: [] }, available: false });
  try {
    const token = sessionFrom(request);
    const [profile, ranking] = await Promise.all([profileFor(token), boards()]);
    const orders = profile ? await ordersFor(profile.email) : [];
    // A cookie that no longer matches a session is cleared.
    return json({ profile, orders, boards: ranking, available: true }, 200, token && !profile ? { "Set-Cookie": sessionCookie(null) } : {});
  } catch {
    console.error("[profiles] could not load a profile");
    return json({ error: "unavailable" }, 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request);
  if (!body) return json({ error: "invalid" }, 400);
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);
  const checked = cleanHandle(body.handle);
  if ("error" in checked) return json({ error: checked.error }, 400);
  try {
    const profile = await setHandle(sessionFrom(request), checked.handle);
    if (!profile) return json({ error: "signed_out" }, 401);
    if (profile === "taken") return json({ error: "handle_taken" }, 409);
    return json({ ok: true, profile, boards: await boards() });
  } catch {
    console.error("[profiles] could not set a handle");
    return json({ error: "unavailable" }, 503);
  }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);
  try {
    const deleted = await deleteProfile(sessionFrom(request));
    if (!deleted) return json({ error: "signed_out" }, 401);
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(null) });
  } catch {
    console.error("[profiles] could not delete a profile");
    return json({ error: "unavailable" }, 503);
  }
}
