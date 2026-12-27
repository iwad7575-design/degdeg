import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AILogInput } from "./log";
import type { ReviewQueueInput } from "./reviewQueue";

const parseMock = vi.fn();

vi.mock("./client", () => ({
  createAIClient: () => ({ chat: { completions: { parse: parseMock } } }),
  AI_MODEL: "gpt-test-model",
  ASSESSMENT_TEMPERATURE: 0,
}));

const logAICallMock = vi.fn(async (_input: AILogInput) => undefined);
vi.mock("./log", () => ({ logAICall: logAICallMock }));

const enqueueReviewMock = vi.fn(async (_input: ReviewQueueInput) => "review-id-123");
vi.mock("./reviewQueue", () => ({ enqueueReview: enqueueReviewMock }));

const { anticipateHealthRisks } = await import("./anticipate");

/** Shapes a mock like `client.chat.completions.parse()`'s real return value. */
function chatCompletion(risks: unknown[] | null) {
  return { choices: [{ message: { parsed: risks === null ? null : { risks } } }] };
}

const FL01 = {
  code: "FL-01",
  hazard: "flood",
  disease: "AWD / cholera outbreak risk",
  lead_time_weeks: "[1,5)",
  condition: { min_level: "warning" },
};

const baseInput = {
  regionId: "region-1",
  regionName: "Kebridahar",
  hazardAssessment: {
    hazard: "flood" as const,
    level: "warning" as const,
    confidence: "high" as const,
    reasoning: "180mm of rain over 14 days.",
    dataSources: ["open-meteo" as const],
  },
  rules: [FL01],
  cdiDekads: [],
};

beforeEach(() => {
  parseMock.mockReset();
  logAICallMock.mockReset();
  enqueueReviewMock.mockClear();
});

const validRow = {
  disease: "AWD / cholera outbreak risk",
  risk_level: "warning",
  window_start_weeks: 1,
  window_end_weeks: 4,
  cited_rule_codes: ["FL-01"],
  rationale: "Flood contaminates shallow wells.",
};

describe("anticipateHealthRisks: what the model is asked", () => {
  it("states the time window in plain weeks and asks for the most repeatable answer", async () => {
    parseMock.mockResolvedValue(chatCompletion([validRow]));
    await anticipateHealthRisks(baseInput);
    const request = parseMock.mock.calls[0][0];
    expect(request.temperature).toBe(0);
    expect(request.messages[1].content).toContain('"lead_time_weeks":"1 to 4, both included"');
    expect(request.messages[1].content).not.toContain("[1,5)");
  });
});

describe("anticipateHealthRisks: only rules that apply", () => {
  const DR01 = {
    code: "DR-01",
    hazard: "drought",
    disease: "SAM/MAM admissions surge",
    lead_time_weeks: "[4,13)",
    condition: { min_level: "warning", sustained_dekads: 2 },
  };
  const DR03 = {
    code: "DR-03",
    hazard: "drought",
    disease: "Measles and epidemic-prone disease importation",
    lead_time_weeks: "[4,13)",
    condition: { min_level: "warning", migration: true },
  };
  const drought = (level: "watch" | "warning") => ({
    ...baseInput,
    hazardAssessment: { ...baseInput.hazardAssessment, hazard: "drought" as const, level },
    rules: [FL01, DR01, DR03],
  });
  const promptText = () => parseMock.mock.calls[0][0].messages[1].content as string;

  it("does not call the AI when no rule applies", async () => {
    const result = await anticipateHealthRisks(drought("watch"));
    expect(result).toEqual({ accepted: [], escalatedCount: 0 });
    expect(parseMock).not.toHaveBeenCalled();
    expect(enqueueReviewMock).not.toHaveBeenCalled();
  });

  it("shows the AI only applicable rules, and records assumed conditions", async () => {
    parseMock.mockResolvedValueOnce(
      chatCompletion([
        {
          disease: "Measles importation",
          risk_level: "warning",
          window_start_weeks: 4,
          window_end_weeks: 12,
          cited_rule_codes: ["DR-03"],
          rationale: "Assuming migration.",
        },
      ]),
    );
    const result = await anticipateHealthRisks(drought("warning"));
    expect(promptText()).toContain("DR-03");
    expect(promptText()).toContain('"migration":"assumed"');
    expect(promptText()).not.toContain("DR-01");
    expect(promptText()).not.toContain("FL-01");
    expect(promptText()).toContain("Drought duration, checked by code: Unknown");
    expect(result.accepted[0].rule_conditions).toEqual({
      "DR-03": { hazard: "met", min_level: "met", migration: "assumed" },
    });
  });

  it("offers DR-01 when two dekads in a row are at warning, and tells the AI the age", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-27T12:00:00Z") });
    try {
      parseMock.mockResolvedValueOnce(chatCompletion([]));
      await anticipateHealthRisks({
        ...drought("warning"),
        cdiDekads: [
          { dekadStart: "2026-10-11", dekadEnd: "2026-10-20", cdiClass: "warning" },
          { dekadStart: "2026-10-01", dekadEnd: "2026-10-10", cdiClass: "alert" },
        ],
      });
      expect(promptText()).toContain("DR-01");
      expect(promptText()).toContain("2 dekads in a row, latest 2026-10-11 to 2026-10-20, 77 days old");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("anticipateHealthRisks", () => {
  it("accepts a fully valid batch on the first attempt, without retrying", async () => {
    parseMock.mockResolvedValueOnce(chatCompletion([validRow]));

    const result = await anticipateHealthRisks(baseInput);

    expect(result.accepted).toHaveLength(1);
    expect(result.escalatedCount).toBe(0);
    expect(parseMock).toHaveBeenCalledTimes(1);
    expect(enqueueReviewMock).not.toHaveBeenCalled();
  });

  it("accepts a legitimately empty batch without retrying or escalating", async () => {
    parseMock.mockResolvedValueOnce(chatCompletion([]));

    const result = await anticipateHealthRisks(baseInput);

    expect(result.accepted).toEqual([]);
    expect(result.escalatedCount).toBe(0);
    expect(parseMock).toHaveBeenCalledTimes(1);
    expect(enqueueReviewMock).not.toHaveBeenCalled();
  });

  it("accepts valid rows and escalates a fabricated (uncited) row in the same batch", async () => {
    const fabricated = { ...validRow, cited_rule_codes: ["ZZ-99"] };
    parseMock.mockResolvedValueOnce(chatCompletion([validRow, fabricated]));

    const result = await anticipateHealthRisks(baseInput);

    expect(result.accepted).toHaveLength(1);
    expect(result.escalatedCount).toBe(1);
    expect(parseMock).toHaveBeenCalledTimes(1);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
    expect(enqueueReviewMock.mock.calls[0][0].reason).toMatch(/no rule citation|does not exist/);
  });

  it("escalates a row whose lead time falls outside its cited rule's range (after the retry, since zero rows were valid)", async () => {
    const outOfRange = { ...validRow, window_start_weeks: 10, window_end_weeks: 12 };
    parseMock.mockResolvedValue(chatCompletion([outOfRange]));

    const result = await anticipateHealthRisks(baseInput);

    expect(result.accepted).toHaveLength(0);
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
    expect(enqueueReviewMock.mock.calls[0][0].reason).toContain("ungrounded");
  });

  it("retries once when nothing usable comes back, then escalates", async () => {
    parseMock.mockResolvedValue(chatCompletion(null));

    const result = await anticipateHealthRisks(baseInput);

    expect(result.accepted).toEqual([]);
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("treats a thrown schema/refusal error the same as a null parse (retried, then escalated)", async () => {
    parseMock.mockRejectedValue(new Error("Length limit reached before a full response was produced"));

    const result = await anticipateHealthRisks(baseInput);

    expect(result.accepted).toEqual([]);
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });
});
