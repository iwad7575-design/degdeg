import "server-only";
import { z } from "zod";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL, WRITING_TEMPERATURE } from "./client";
import { describeAIError, NO_USABLE_ANSWER } from "./callError";
import { logAICall } from "./log";
import { enqueueReview } from "./reviewQueue";
import { heldPromptRules, withHeldNote } from "./heldNote";

const MAX_ATTEMPTS = 2;

const langPairSchema = z.object({
  so: z.string().min(1),
  en: z.string().min(1),
});

/**
 * Three formats x two languages, all from one generation call so every
 * variant is grounded in the same facts. No field here can carry a hazard
 * or risk level — the schema only has narrative text, so the model has no
 * structured channel to "produce" a level even if it wanted to (rule 1).
 */
export const advisoryOutputSchema = z.object({
  whatsapp: langPairSchema,
  radio: langPairSchema,
  memo: langPairSchema,
});
export type AdvisoryOutput = z.infer<typeof advisoryOutputSchema>;
export type AdvisoryFormat = keyof AdvisoryOutput;
export type AdvisoryLang = keyof AdvisoryOutput["whatsapp"];

export type AdvisoryHazardFact = {
  hazard: "drought" | "flood";
  level: "low" | "watch" | "warning" | "emergency";
  confidence: "low" | "medium" | "high" | null;
  reasoning: string | null;
  valid_from: string;
  valid_to: string;
};

export type AdvisoryHealthRiskFact = {
  disease: string;
  risk_level: "low" | "watch" | "warning" | "emergency";
  window_start: string;
  window_end: string;
  rationale: string;
};

/** Section C: the actions actually applicable to the current facts, already
 * level-gated by the caller (app/advisories/actions.ts) -- the model is
 * given this as a closed list to draw from, not asked to invent next steps. */
export type AdvisoryActionFact = {
  rule_code: string;
  action_text: string;
  responsible_actor: string | null;
  timeframe: string | null;
};

export type GenerateAdvisoryInput = {
  regionId: string;
  regionName: string;
  hazardFacts: AdvisoryHazardFact[];
  healthRiskFacts: AdvisoryHealthRiskFact[];
  actionFacts: AdvisoryActionFact[];
  /** Warnings for this woreda waiting for review, so missing from the facts above (countHeldWarnings()). */
  heldWarnings: number;
};

export type GenerateAdvisoryResult =
  | { status: "ok"; content: AdvisoryOutput }
  | { status: "escalated"; reviewQueueId: string };

function buildPrompt(input: GenerateAdvisoryInput): { system: string; user: string } {
  const system = [
    "You are the Advisory Generator for Degdeg, a climate-health early warning system for the Somali Region of Ethiopia.",
    "You are given the CURRENT, already-confirmed hazard levels and health risk levels for one woreda as fixed facts.",
    "",
    "Hard rules:",
    "- Treat every hazard/level/risk_level value given to you as fixed fact. Do not invent, change, upgrade, downgrade, or reinterpret any level — you are not assessing risk, only communicating it.",
    "- Do not mention any hazard, disease, or level that isn't in the facts below.",
    "- Recommended actions are given to you as a fixed, closed list below. Use ONLY those actions as concrete next steps -- do not invent, add, or elaborate on clinical or logistical actions beyond what's listed. If an action's responsible actor or timeframe is missing, phrase it generically (e.g. 'coordinate water quality surveillance') rather than inventing who or when. If the list is empty, write general situational awareness only, with no invented action items.",
    "- Write all three formats, each in both Somali and English:",
    "  - whatsapp: short, forwardable plain-text message (under ~120 words), safe to paste directly into WhatsApp.",
    "  - radio: a spoken-word script with brief intro/outro framing, short sentences meant to be read aloud.",
    "  - memo: a formal official memo with a heading, a date placeholder, and clear, concrete action items for health/DRM staff drawn from the recommended actions list below.",
    "- Write natural Somali, not a literal word-for-word translation of the English version.",
    "- If there is nothing to report (no facts below), say so plainly rather than fabricating a hazard.",
    ...heldPromptRules(input.heldWarnings),
  ].join("\n");

  const user = [
    `Woreda: ${input.regionName} (region_id ${input.regionId})`,
    `Current hazard states (facts — do not alter): ${JSON.stringify(input.hazardFacts)}`,
    `Current anticipated health risks (facts — do not alter): ${JSON.stringify(input.healthRiskFacts)}`,
    `Recommended actions (closed list — use only these, do not invent additional ones): ${JSON.stringify(input.actionFacts)}`,
  ].join("\n");

  return { system, user };
}

/** Advisory Generator (M4). See CLAUDE.md — distinct from the M3 'advisor' RAG chat. */
export async function generateAdvisory(
  input: GenerateAdvisoryInput,
): Promise<GenerateAdvisoryResult> {
  const client = createAIClient();
  const { system, user } = buildPrompt(input);
  const prompt = `${system}\n\n${user}`;
  const failedAttempts: unknown[] = [];
  let lastFailure: string | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let parsed: AdvisoryOutput | null = null;
    let rawResponse: string;
    let callError: string | null = null;

    try {
      const response = await client.chat.completions.parse({
        model: AI_MODEL,
        temperature: WRITING_TEMPERATURE,
        max_completion_tokens: 4096,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: zodResponseFormat(advisoryOutputSchema, "advisory_output"),
      });
      parsed = response.choices[0]?.message?.parsed ?? null;
      rawResponse = JSON.stringify(response);
    } catch (err) {
      rawResponse = JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
      callError = describeAIError(err);
    }

    const ok = parsed !== null;
    const failure = ok ? undefined : (callError ?? NO_USABLE_ANSWER);

    await logAICall({
      stage: "advisory",
      regionId: input.regionId,
      model: AI_MODEL,
      prompt,
      rawResponse,
      validationResult: ok
        ? attempt === 1
          ? "valid"
          : "retry_valid"
        : attempt === 1
          ? "invalid"
          : "retry_invalid",
      error: failure,
    });

    if (ok) {
      return { status: "ok", content: withHeldNote(parsed as AdvisoryOutput, input.heldWarnings) };
    }

    failedAttempts.push({ attempt, rawResponse, reason: failure });
    lastFailure = failure;
  }

  await logAICall({
    stage: "advisory",
    regionId: input.regionId,
    model: AI_MODEL,
    prompt,
    rawResponse: null,
    validationResult: "escalated",
    error: lastFailure,
  });

  const reviewQueueId = await enqueueReview({
    stage: "advisory",
    regionId: input.regionId,
    reason: `Advisory generation failed twice. ${lastFailure}`,
    payload: { input, failedAttempts },
  });

  return { status: "escalated", reviewQueueId };
}
