import { APIConnectionTimeoutError, APIError } from "openai";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { describeAIError } from "./callError";

const apiError = (status: number, code: string, type: string, message: string) =>
  APIError.generate(status, { error: { message, code, type } }, message, new Headers());

function zodError(): unknown {
  return z.object({ level: z.string() }).safeParse({}).error;
}

describe("describeAIError", () => {
  it.each([
    ["billing", apiError(429, "credit_balance_exhausted", "insufficient_quota", "You have no credits remaining.")],
    ["billing", apiError(429, "project_spend_limit_exceeded", "requests", "Spend limit reached.")],
    ["rate limit", apiError(429, "rate_limit_exceeded", "tokens", "Rate limit reached.")],
    ["access", apiError(401, "invalid_api_key", "invalid_request_error", "Incorrect API key.")],
    ["provider error", apiError(500, "server_error", "server_error", "Server error.")],
    ["timeout", new APIConnectionTimeoutError()],
    ["invalid output", zodError()],
    ["invalid output", new SyntaxError("Unexpected end of JSON input")],
    ["other", new Error("Retrieval failed")],
  ])("names %s as the cause", (cause, err) => {
    expect(describeAIError(err).startsWith(`${cause}: `)).toBe(true);
  });

  it("keeps the provider's own message", () => {
    expect(describeAIError(apiError(429, "credit_balance_exhausted", "insufficient_quota", "You have no credits remaining."))).toContain(
      "You have no credits remaining.",
    );
  });
});
