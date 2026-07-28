import "server-only";
import OpenAI from "openai";

/**
 * Every AI call in this project — generation (lib/ai/client.ts) and
 * embeddings (here) — now goes through OpenAI, sharing OPENAI_API_KEY.
 * This file keeps its own client instance since embeddings use a different
 * OpenAI endpoint (embeddings.create) than chat completions.
 * doc_chunks.embedding is vector(1536), this model's native output dimension.
 */
export const EMBEDDING_MODEL = "text-embedding-3-small";
const EMBEDDING_BATCH_SIZE = 96;

function createEmbeddingsClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  return new OpenAI({ apiKey });
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const client = createEmbeddingsClient();
  const embeddings: number[][] = [];

  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
    const response = await client.embeddings.create({
      model: EMBEDDING_MODEL,
      input: batch,
    });
    for (const item of response.data) {
      embeddings.push(item.embedding);
    }
  }

  return embeddings;
}

export async function embedText(text: string): Promise<number[]> {
  const [embedding] = await embedTexts([text]);
  return embedding;
}
