import { NextResponse } from "next/server";
import { receiptBodySchema } from "@/lib/ai/schemas";
import { readReceipt } from "@/lib/ai/receipt";
import {
  RECEIPT_BODY_BYTES,
  enforceRateLimit,
  jsonError,
  limiters,
  readJson,
  validationError,
} from "@/lib/security/http";
import { verifyCaller } from "@/lib/security/idToken";

/** Photo of a bill → a draft expense. The photo is not stored anywhere. */
export async function POST(req: Request) {
  const limited = enforceRateLimit(limiters.ai, req);
  if (limited) return limited;
  const body = await readJson(req, RECEIPT_BODY_BYTES);
  if (!body.ok) return body.res;
  if (!(await verifyCaller(req))) return jsonError(401, "Please reload the page and try again.");
  const parsed = receiptBodySchema.safeParse(body.data);
  if (!parsed.success) return validationError(parsed.error);
  const draft = await readReceipt(parsed.data.image, parsed.data.mimeType);
  if (!draft)
    return jsonError(503, "Couldn't read the bill right now. Retry the scan or enter the amount manually.");
  return NextResponse.json(draft, { headers: { "Cache-Control": "no-store" } });
}
