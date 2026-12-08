import { NextResponse } from "next/server";
import { parseBodySchema } from "@/lib/ai/schemas";
import { interpret } from "@/lib/ai/parse";
import { enforceRateLimit, jsonError, limiters, readJson, validationError } from "@/lib/security/http";
import { verifyCaller } from "@/lib/security/idToken";

/** Legacy plain-words entry. The new expense form builds its draft in the browser. */
export async function POST(req: Request) {
  const limited = enforceRateLimit(limiters.ai, req);
  if (limited) return limited;
  const body = await readJson(req);
  if (!body.ok) return body.res;
  if (!(await verifyCaller(req))) return jsonError(401, "Please reload the page and try again.");
  const parsed = parseBodySchema.safeParse(body.data);
  if (!parsed.success) return validationError(parsed.error);
  return NextResponse.json(interpret(parsed.data), { headers: { "Cache-Control": "no-store" } });
}
