import "server-only";
import OpenAI from "openai";

/** A dated version, not the alias "gpt-4.1", which OpenAI can point at a new model without notice. */
export const AI_MODEL = process.env.AI_MODEL || "gpt-4.1-2025-04-14";

/**
 * For stages that decide a level: the same data should give the same level.
 * It makes a level repeatable, not more correct.
 */
export const ASSESSMENT_TEMPERATURE = 0;

/** For stages that write text for people (advisory, outlook). */
export const WRITING_TEMPERATURE = 0.3;

export function createAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  return new OpenAI({ apiKey });
}
