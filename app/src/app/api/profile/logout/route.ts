import { json, sameOrigin } from "@/server/http";
import { profilesConfigured, sessionCookie, sessionFrom, signOut } from "@/server/profiles";

/** POST /api/profile/logout — ends this browser's session. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  try {
    if (profilesConfigured()) await signOut(sessionFrom(request));
  } catch {
    console.error("[profiles] could not end a session");
  }
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(null) });
}
