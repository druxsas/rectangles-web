import { json, readJson, sameOrigin } from "@/server/http";
import { boards, forgetGuest, importResults, memberPlace, parseGuest, parseImport, parseResult, profilesConfigured, recordResult, sessionFrom } from "@/server/profiles";

/**
 * POST /api/profile/results — a finished single-player arcade game
 * ({ game: "rumble", won } or { game: "drive", place, steps }), or the games
 * played before signing in ({ import: totals }).
 *
 * Scores come from the browser, so they are only sanity-checked (plausible
 * times, one result per match length, a cap on imports): good enough for a
 * friendly ranking, not proof against someone determined to cheat.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request);
  if (!body) return json({ error: "invalid" }, 400);
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);
  const token = sessionFrom(request);
  if (!token) return json({ error: "signed_out" }, 401);

  try {
    let profile;
    let place;
    if (body.import) {
      const totals = parseImport(body.import);
      if (!totals) return json({ error: "invalid" }, 400);
      profile = await importResults(token, totals);
      const guest = parseGuest(body.guest);
      if (profile && guest) await forgetGuest(guest);
    } else {
      const result = parseResult(body);
      if (!result) return json({ error: "invalid" }, 400);
      profile = await recordResult(token, result);
      if (profile === "too_soon") return json({ error: "rate_limited" }, 429);
      if (profile) place = await memberPlace(token, result.game);
    }
    if (!profile) return json({ error: "signed_out" }, 401);
    return json({ ok: true, profile, place, boards: await boards() });
  } catch {
    console.error("[profiles] could not record a result");
    return json({ error: "unavailable" }, 503);
  }
}
