import { NextResponse } from "next/server";
import { chatBodySchema } from "@/lib/ai/schemas";
import { answerTripQuestion } from "@/lib/ai/tripChat";
import { enforceRateLimit, jsonError, limiters, readJson, validationError } from "@/lib/security/http";
import { verifyCaller } from "@/lib/security/idToken";

/** Open questions about a trip. The browser sends facts with travelers as aliases; no names or ids arrive here. */
export async function POST(req: Request) {
  const limited = enforceRateLimit(limiters.ai, req);
  if (limited) return limited;
  const body = await readJson(req);
  if (!body.ok) return body.res;
  if (!(await verifyCaller(req))) return jsonError(401, "Please reload the page and try again.");
  const parsed = chatBodySchema.safeParse(body.data);
  if (!parsed.success) return validationError(parsed.error);
  return NextResponse.json(await answerTripQuestion(parsed.data), {
    headers: { "Cache-Control": "no-store" },
  });
}
