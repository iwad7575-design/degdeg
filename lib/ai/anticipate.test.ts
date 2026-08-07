import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AILogInput } from "./log";
import type { ReviewQueueInput } from "./reviewQueue";

const parseMock = vi.fn();

vi.mock("./client", () => ({
  createAIClient: () => ({ chat: { completions: { parse: parseMock } } }),
  AI_MODEL: "gpt-test-model",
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
