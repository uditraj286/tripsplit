import { NextResponse } from "next/server";
import { suggestBodySchema } from "@/lib/ai/schemas";
import { suggestFor } from "@/lib/ai/suggest";
import { curatedFor } from "@/lib/ai/curated";
import { findPlace } from "@/lib/places";
import { enforceRateLimit, jsonError, limiters, readJson, validationError } from "@/lib/security/http";
import { verifyCaller } from "@/lib/security/idToken";

/** Places to see, local food and best times for one stop. Falls back to curated notes. */
export async function POST(req: Request) {
  const limited = enforceRateLimit(limiters.ai, req);
  if (limited) return limited;
  const body = await readJson(req);
  if (!body.ok) return body.res;
  if (!(await verifyCaller(req))) return jsonError(401, "Please reload the page and try again.");
  const parsed = suggestBodySchema.safeParse(body.data);
  if (!parsed.success) return validationError(parsed.error);
  const place = findPlace(parsed.data.place);
  const result = place
    ? await suggestFor(place.name, parsed.data.days)
    : { data: curatedFor(parsed.data.place), source: "curated" };
  return NextResponse.json(result, {
    headers: { "Cache-Control": "private, max-age=3600" },
  });
}
