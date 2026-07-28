import "server-only";
import OpenAI from "openai";

export const AI_MODEL = process.env.AI_MODEL || "gpt-4.1";

export function createAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  return new OpenAI({ apiKey });
}
