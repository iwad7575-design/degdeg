import { APIConnectionError, APIConnectionTimeoutError, APIError } from "openai";
import { ContentFilterFinishReasonError, LengthFinishReasonError } from "openai/core/error";
import { ZodError } from "zod";

export type AICallCause =
  | "billing"
  | "rate limit"
  | "timeout"
  | "connection"
  | "access"
  | "provider error"
  | "invalid output"
  | "other";

/** OpenAI answers 429 both when credits or a spend limit run out and when requests come too fast. Only the code tells them apart. */
const BILLING_CODE = /insufficient_quota|credit_balance|billing|spend_limit/;

function causeOf(err: unknown): AICallCause {
  if (err instanceof APIConnectionTimeoutError) return "timeout";
  if (err instanceof APIConnectionError) return "connection";
  if (err instanceof APIError) {
    if (BILLING_CODE.test(`${err.code} ${err.type}`)) return "billing";
    if (err.status === 429) return "rate limit";
    if (err.status === 408 || err.status === 504) return "timeout";
    if (err.status === 401 || err.status === 403) return "access";
    return "provider error";
  }
  if (
    err instanceof ZodError ||
    err instanceof SyntaxError ||
    err instanceof LengthFinishReasonError ||
    err instanceof ContentFilterFinishReasonError
  ) {
    return "invalid output";
  }
  return "other";
}

/** "billing: 429 You have no credits remaining." Written to ai_logs.error, where the part before the colon is counted by scripts/check-daily-run.ts. */
export function describeAIError(err: unknown): string {
  return `${causeOf(err)}: ${err instanceof Error ? err.message : String(err)}`;
}

/** The model answered, but the answer can't be used. */
export function invalidOutput(reason: string): string {
  return `invalid output: ${reason}`;
}

export const NO_USABLE_ANSWER = invalidOutput("no usable answer returned");
