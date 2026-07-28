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

const { interpretHazard } = await import("./interpret");

/** Shapes a mock like `client.chat.completions.parse()`'s real return value. */
function chatCompletion(parsed: unknown) {
  return { choices: [{ message: { parsed } }] };
}

const baseInput = {
  regionId: "region-1",
  regionName: "Kebridahar",
  forecastSummary: {
    totalPrecipitationMm: 180,
    maxDailyPrecipitationMm: 60,
    daysWithHeavyRain: 3,
    maxTempC: 34,
    avgMaxTempC: 31,
  },
};

beforeEach(() => {
  parseMock.mockReset();
  logAICallMock.mockReset();
  enqueueReviewMock.mockClear();
});

describe("interpretHazard", () => {
  it("returns ok on a valid first attempt, without retrying", async () => {
    parseMock.mockResolvedValueOnce(
      chatCompletion({
        hazard: "flood",
        level: "warning",
        confidence: "high",
        reasoning: "180mm of rain over 14 days, 3 days above the heavy-rain threshold.",
      }),
    );

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
    expect(logAICallMock).toHaveBeenCalledTimes(1);
    expect(logAICallMock.mock.calls[0][0].validationResult).toBe("valid");
    expect(enqueueReviewMock).not.toHaveBeenCalled();
  });

  it("retries once on invalid output, then escalates to review_queue", async () => {
    parseMock.mockResolvedValue(chatCompletion(null));

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    // one log per attempt, plus one final "escalated" log
    expect(logAICallMock).toHaveBeenCalledTimes(3);
    expect(logAICallMock.mock.calls[0][0].validationResult).toBe("invalid");
    expect(logAICallMock.mock.calls[1][0].validationResult).toBe("retry_invalid");
    expect(logAICallMock.mock.calls[2][0].validationResult).toBe("escalated");
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("recovers on a valid retry after an invalid first attempt", async () => {
    parseMock
      .mockResolvedValueOnce(chatCompletion(null))
      .mockResolvedValueOnce(
        chatCompletion({
          hazard: "drought",
          level: "watch",
          confidence: "medium",
          reasoning: "Below-average precipitation trend over the 14-day window.",
        }),
      );

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(logAICallMock.mock.calls[1][0].validationResult).toBe("retry_valid");
    expect(enqueueReviewMock).not.toHaveBeenCalled();
  });

  it("treats a thrown schema/refusal error the same as a null parse (invalid, retried, escalated)", async () => {
    parseMock.mockRejectedValue(new Error("Length limit reached before a full response was produced"));

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });
});
