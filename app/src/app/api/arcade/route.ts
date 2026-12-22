import { clientIp, json, readJson, sameOrigin } from "@/server/http";
import { hashVisitor } from "@/server/orders";
import { boards, parseGuest, parseResult, profilesConfigured, recordGuest } from "@/server/profiles";

/**
 * /api/arcade — the cabinets' ranking, for visitors without a profile.
 *   GET   the boards
 *   POST  a finished game signed with three initials ({ game, …, name, key },
 *         `key` being a random one kept by the browser): adds it up and says
 *         which place that is
 *
 * Like the profiles' results, scores come from the browser and are only
 * sanity-checked; how many names one visitor can put up is capped.
 */

export async function GET() {
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);
  try {
    return json({ ok: true, boards: await boards() });
  } catch {
    console.error("[arcade] could not load the ranking");
    return json({ error: "unavailable" }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request);
  const guest = parseGuest(body);
  const result = parseResult(body);
  if (!guest || !result || (result.game === "drive" && result.steps === null)) return json({ error: "invalid" }, 400);
  if (!profilesConfigured()) return json({ error: "unavailable" }, 503);
  try {
    const done = await recordGuest(guest, result, hashVisitor(clientIp(request)));
    if (done === "limited") return json({ error: "rate_limited" }, 429);
    return json({ ok: true, place: done.place, boards: await boards() });
  } catch {
    console.error("[arcade] could not record a score");
    return json({ error: "unavailable" }, 503);
  }
}
