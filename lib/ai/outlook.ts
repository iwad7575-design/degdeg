import "server-only";
import { z } from "zod";
import { zodResponseFormat } from "openai/helpers/zod";
import { createAIClient, AI_MODEL, WRITING_TEMPERATURE } from "./client";
import { describeAIError, NO_USABLE_ANSWER } from "./callError";
import { logAICall } from "./log";
import { enqueueReview } from "./reviewQueue";
import { heldPromptRules, withHeldNote } from "./heldNote";
import type { HazardLevel } from "../hazard-levels";

const MAX_ATTEMPTS = 2;

const langPairSchema = z.object({
  so: z.string().min(1),
  en: z.string().min(1),
});

/**
 * Same 3-format x 2-language shape as lib/ai/advisory.ts, generated in one
 * call so every variant is grounded in the same facts. No field can carry a
 * hazard/risk level, a count, or a woreda name -- the schema is narrative
 * text only, so the model has no structured channel to invent a fact even
 * if it wanted to (rule 1, same discipline as the advisory generator).
 */
export const outlookOutputSchema = z.object({
  whatsapp: langPairSchema,
  radio: langPairSchema,
  memo: langPairSchema,
});
export type OutlookOutput = z.infer<typeof outlookOutputSchema>;
export type OutlookFormat = keyof OutlookOutput;
export type OutlookLang = keyof OutlookOutput["whatsapp"];

export type OutlookLevelCount = { level: HazardLevel; count: number };

export type OutlookWoredaSummary = {
  regionNameEn: string;
  zoneNameEn: string | null;
  droughtLevel: HazardLevel | null;
  floodLevel: HazardLevel | null;
};

export type OutlookLevelChange = {
  regionNameEn: string;
  hazard: "drought" | "flood";
  fromLevel: HazardLevel | "none";
  toLevel: HazardLevel;
};

export type OutlookAnomalyShift = {
  regionNameEn: string;
  variable: "rainfall_anomaly" | "ndvi";
  fromLabel: string;
  toLabel: string;
};

export type OutlookHealthRiskFact = {
  regionNameEn: string;
  disease: string;
  riskLevel: HazardLevel;
  windowStart: string;
  windowEnd: string;
  citedRuleCodes: string[];
  rationale: string;
};

export type OutlookActionFact = {
  ruleCode: string;
  actionText: string;
  responsibleActor: string | null;
  timeframe: string | null;
};

export type OutlookDataVintageFact = {
  source: string;
  description: string;
};

export type GenerateOutlookInput = {
  periodStart: string;
  periodEnd: string;
  totalWoredas: number;
  droughtLevelCounts: OutlookLevelCount[];
  floodLevelCounts: OutlookLevelCount[];
  highestRiskWoredas: OutlookWoredaSummary[];
  levelChanges: OutlookLevelChange[];
  anomalyShifts: OutlookAnomalyShift[];
  healthRisks: OutlookHealthRiskFact[];
  actions: OutlookActionFact[];
  dataVintage: OutlookDataVintageFact[];
  /**
   * Plain-language notes for any grounding/methodology change (see
   * lib/ai/grounding-method-changes.ts) that fell inside this bulletin's
   * comparison window -- non-empty means some of levelChanges/
   * anomalyShifts may reflect newly available evidence, not real
   * week-over-week conditions. See the matching hard rule below.
   */
  methodChangeCaveats: string[];
  /** Warnings waiting for review, so missing from every count and list above (countHeldWarnings()). */
  heldWarnings: number;
};

export type GenerateOutlookResult =
  | { status: "ok"; content: OutlookOutput }
  | { status: "escalated"; reviewQueueId: string };

function buildPrompt(input: GenerateOutlookInput): { system: string; user: string } {
  const system = [
    "You are the Weekly Climate-Health Outlook generator for Degdeg, a climate-health early warning system for the Somali Region of Ethiopia (WHO Module 5-style weekly bulletin).",
    "You are given ALREADY-COMPUTED facts for the reporting period below: hazard level counts, the highest-risk woredas, what changed since the previous week, anticipated health risks (each already citing a rule code), recommended actions, and per-source data vintage. Every number, name, and code below is a fixed fact you must write ABOUT -- you are not assessing risk, counting woredas, or comparing weeks yourself; that has already been done in code from stored history.",
    "",
    "Hard rules:",
    "- Never invent a woreda name, a count, a disease, a rule code, or a level not present in the facts below. Every number you state must be a number given to you verbatim.",
    "- Every anticipated health risk you mention must be one from the list below, with its window and cited rule code(s) named explicitly (e.g. 'per DR-01').",
    "- The 'changes since last week' section must be built ONLY from the levelChanges/anomalyShifts facts below. If both are empty, say plainly that nothing changed level or shifted notably this week -- never invent a change to make the bulletin feel more eventful.",
    "- If methodChangeCaveats (below) is non-empty, you MUST state plainly in the changes-since-last-week section of every format that part of this week's apparent change may reflect a listed data/methodology change becoming available mid-comparison, not necessarily a real shift in conditions -- name the change(s) briefly. Do not present this week's changes as a clean weather-driven trend when this list is non-empty.",
    "- Recommended actions: use ONLY the closed list given below -- do not invent, add, or elaborate on actions beyond what's listed. If the list is empty, say there are no elevated preparedness actions this week rather than inventing generic advice.",
    "- You MUST include an explicit statement of uncertainty and data vintage, using the dataVintage facts given below -- name which sources are observed vs. forecast and how current each one actually is (e.g. a dekad/pentad that's several days or weeks old). Never imply a reading is more current than its stated vintage says.",
    "- Write all three formats, each in both Somali and English:",
    "  - whatsapp: a short, forwardable digest (under ~150 words) naming the highest-risk woredas and, if any exist, the single most important action.",
    "  - radio: a spoken-word regional bulletin script with brief intro/outro framing, short sentences meant to be read aloud.",
    "  - memo: the full formal bulletin -- a heading, the reporting period, and every section (regional hazard picture, highest-risk woredas, changes since last week, anticipated health risks with citations, recommended actions, and the uncertainty/data-vintage statement).",
    "- Write natural Somali, not a literal word-for-word translation of the English version.",
    "- If a section has no facts (e.g. no woredas currently elevated), say so plainly rather than fabricating content for it.",
    ...heldPromptRules(input.heldWarnings),
  ].join("\n");

  // healthRisks' own rationale text is dropped from the prompt (kept in the
  // stored facts for the UI) -- across ~100 woredas the full rationale
  // sentences reliably push the request over the model's per-minute token
  // budget, and the model only needs disease/level/window/cited-rule to
  // write about a risk per the hard rules above; the rationale is
  // AI-generated free text anyway, not a fact the bulletin needs to relay.
  const compactHealthRisks = input.healthRisks.map(({ regionNameEn, disease, riskLevel, windowStart, windowEnd, citedRuleCodes }) => ({
    regionNameEn,
    disease,
    riskLevel,
    windowStart,
    windowEnd,
    citedRuleCodes,
  }));

  const user = [
    `Reporting period: ${input.periodStart} to ${input.periodEnd}`,
    `Total woredas monitored: ${input.totalWoredas}`,
    `Drought level counts (facts): ${JSON.stringify(input.droughtLevelCounts)}`,
    `Flood level counts (facts): ${JSON.stringify(input.floodLevelCounts)}`,
    `Highest-risk woredas (facts): ${JSON.stringify(input.highestRiskWoredas)}`,
    `Level changes since last week (facts -- empty array means no woreda changed level): ${JSON.stringify(input.levelChanges)}`,
    `Notable rainfall/vegetation anomaly shifts since last week (facts): ${JSON.stringify(input.anomalyShifts)}`,
    `Anticipated health risks (facts, each already grounded in a cited rule): ${JSON.stringify(compactHealthRisks)}`,
    `Recommended actions (closed list): ${JSON.stringify(input.actions)}`,
    `Data vintage per source (facts -- use these for the uncertainty statement): ${JSON.stringify(input.dataVintage)}`,
    `Methodology changes inside this comparison window (facts -- empty array means none; see the hard rule above): ${JSON.stringify(input.methodChangeCaveats)}`,
  ].join("\n");

  return { system, user };
}

/** Section K: the weekly Climate-Health Outlook generator. See CLAUDE.md for the advisory/advisor/outlook naming distinctions. */
export async function generateWeeklyOutlook(
  input: GenerateOutlookInput,
): Promise<GenerateOutlookResult> {
  const client = createAIClient();
  const { system, user } = buildPrompt(input);
  const prompt = `${system}\n\n${user}`;
  const failedAttempts: unknown[] = [];
  let lastFailure: string | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let parsed: OutlookOutput | null = null;
    let rawResponse: string;
    let callError: string | null = null;

    try {
      const response = await client.chat.completions.parse({
        model: AI_MODEL,
        temperature: WRITING_TEMPERATURE,
        max_completion_tokens: 6144,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: zodResponseFormat(outlookOutputSchema, "outlook_output"),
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
      stage: "outlook",
      regionId: null,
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
      return { status: "ok", content: withHeldNote(parsed as OutlookOutput, input.heldWarnings) };
    }

    failedAttempts.push({ attempt, rawResponse, reason: failure });
    lastFailure = failure;
  }

  await logAICall({
    stage: "outlook",
    regionId: null,
    model: AI_MODEL,
    prompt,
    rawResponse: null,
    validationResult: "escalated",
    error: lastFailure,
  });

  const reviewQueueId = await enqueueReview({
    stage: "outlook",
    regionId: null,
    reason: `Weekly outlook generation failed twice. ${lastFailure}`,
    payload: { input, failedAttempts },
  });

  return { status: "escalated", reviewQueueId };
}
