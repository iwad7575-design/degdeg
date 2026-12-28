import "server-only";
import { createAIClient, AI_MODEL } from "./client";
import { createAdminClient } from "../supabase/admin";
import { embedText } from "./embeddings";
import { detectLanguage, type ChatLanguage } from "./language";
import { isDosingQuestion } from "./dosing";
import { describeAIError } from "./callError";
import { logAICall } from "./log";

const MATCH_COUNT = 8;

// Cosine similarity below this is treated as "nothing relevant in the
// corpus" and the advisor refuses instead of generating (hard rule). This
// number is a starting estimate, not a calibrated value — text-embedding-3-
// small similarity between a question and a relevant passage commonly sits
// well below the "paraphrase" range people expect. Tune once real corpus +
// query logs exist.
const SIMILARITY_THRESHOLD = Number(process.env.ADVISOR_SIMILARITY_THRESHOLD) || 0.3;

const NO_SOURCES_MESSAGE = "Ma jirto ilo lagu kalsoonaan karo / Not in my sources";

const DOSING_REDIRECT: Record<ChatLanguage, string> = {
  en: "This assistant doesn't answer individual patient dosing questions. For clinical dosing decisions, please consult a qualified clinician or your facility's treatment protocol.",
  so: "Kaaliyahan lama isticmaalo si loo bixiyo qiyaasta daawada bukaan gaar ah. Go'aannada qiyaasta caafimaad ee bukaanka, fadlan la xiriir dhakhtar aqoonyahan ah ama xeerka daaweynta ee xarunta caafimaadka.",
};

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type AdvisorInput = {
  message: string;
  /** Prior turns, oldest first. Not used for retrieval — only the latest message is embedded. */
  history?: ChatMessage[];
};

export type Citation = {
  documentTitle: string;
  section: string;
  similarity: number;
};

export type AdvisorResult = {
  answer: string;
  citations: Citation[];
  refused: "no_sources" | "dosing_question" | null;
  lang: ChatLanguage;
};

type MatchedChunk = {
  id: string;
  document_id: string;
  document_title: string;
  chunk_index: number;
  content: string;
  section: string | null;
  similarity: number;
};

function buildSystemPrompt(chunks: MatchedChunk[], lang: ChatLanguage): string {
  const sources = chunks
    .map(
      (chunk, i) =>
        `[${i + 1}] Document: "${chunk.document_title}" — Section: ${chunk.section ?? "n/a"}\n${chunk.content}`,
    )
    .join("\n\n");

  return [
    "You are the Degdeg AI Advisor: a protocol-grounded assistant for health workers, DRM officers, and communities in the Somali Region of Ethiopia.",
    "",
    "Hard rules:",
    "- Answer ONLY using the numbered sources below. Do not use outside knowledge.",
    "- Every claim must carry an inline citation in the format [Document Title, Section], using the document title and section shown for that source.",
    "- If the sources don't actually answer the question, say so plainly instead of stretching a citation to fit.",
    "- Never answer an individual patient's dosing/treatment question. Redirect to a qualified clinician or the facility's treatment protocol instead.",
    `- Respond in ${lang === "so" ? "Somali" : "English"} — the same language the user asked in.`,
    "",
    "Sources:",
    sources,
  ].join("\n");
}

async function retrieve(message: string): Promise<MatchedChunk[]> {
  const supabase = createAdminClient();
  const queryEmbedding = await embedText(message);

  const { data, error } = await supabase.rpc("match_doc_chunks", {
    query_embedding: queryEmbedding,
    match_count: MATCH_COUNT,
  });

  if (error) {
    throw new Error(`Retrieval failed: ${error.message}`);
  }

  return (data ?? []) as MatchedChunk[];
}

export async function answerAdvisorQuestion(input: AdvisorInput): Promise<AdvisorResult> {
  try {
    return await answer(input);
  } catch (err) {
    await logAICall({
      stage: "advisor",
      regionId: null,
      model: AI_MODEL,
      prompt: input.message,
      rawResponse: null,
      validationResult: "invalid",
      error: describeAIError(err),
    });
    throw err;
  }
}

async function answer(input: AdvisorInput): Promise<AdvisorResult> {
  const lang = detectLanguage(input.message);

  if (isDosingQuestion(input.message)) {
    await logAICall({
      stage: "advisor",
      regionId: null,
      model: AI_MODEL,
      prompt: input.message,
      rawResponse: null,
      validationResult: "refused_dosing_question",
    });
    return { answer: DOSING_REDIRECT[lang], citations: [], refused: "dosing_question", lang };
  }

  const chunks = await retrieve(input.message);
  const bestSimilarity = chunks[0]?.similarity ?? 0;

  if (chunks.length === 0 || bestSimilarity < SIMILARITY_THRESHOLD) {
    await logAICall({
      stage: "advisor",
      regionId: null,
      model: AI_MODEL,
      prompt: input.message,
      rawResponse: JSON.stringify({ bestSimilarity, matchCount: chunks.length }),
      validationResult: "refused_no_sources",
    });
    return { answer: NO_SOURCES_MESSAGE, citations: [], refused: "no_sources", lang };
  }

  const system = buildSystemPrompt(chunks, lang);
  const client = createAIClient();

  const response = await client.chat.completions.create({
    model: AI_MODEL,
    max_completion_tokens: 1536,
    messages: [
      { role: "system", content: system },
      ...(input.history ?? []).map((m) => ({ role: m.role, content: m.content })),
      { role: "user" as const, content: input.message },
    ],
  });

  const text = (response.choices[0]?.message?.content ?? "").trim();

  await logAICall({
    stage: "advisor",
    regionId: null,
    model: AI_MODEL,
    prompt: `${system}\n\n${input.message}`,
    rawResponse: JSON.stringify(response),
    validationResult: "valid",
  });

  return {
    answer: text,
    citations: chunks.map((chunk) => ({
      documentTitle: chunk.document_title,
      section: chunk.section ?? "n/a",
      similarity: chunk.similarity,
    })),
    refused: null,
    lang,
  };
}
