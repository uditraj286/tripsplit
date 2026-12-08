import { localParse, type ParsedExpense } from "@/lib/ai/localParse";
import type { ParseBody } from "@/lib/ai/schemas";

type ParseResult =
  | { kind: "expense"; draft: ParsedExpense; source: "rules" }
  | { kind: "answer"; text: string; source: "rules" };

/** Keep the existing endpoint available to older clients without sending expense text to a provider. */
export function interpret(body: ParseBody): ParseResult {
  const draft = localParse(body.text, body);
  if (draft.amount === null && /\?\s*$/.test(body.text)) {
    return { kind: "answer", text: "Open Ask TripSplit in your trip to ask a question.", source: "rules" };
  }
  return { kind: "expense", draft, source: "rules" };
}
