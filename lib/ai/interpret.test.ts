import { APIError } from "openai";
import { beforeEach, describe, expect, it } from "vitest";
import { vi } from "vitest";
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
    maxConsecutiveWetDays: 4,
    maxTempC: 34,
    avgMaxTempC: 31,
  },
};

const validDualAssessment = {
  drought: {
    level: "watch",
    confidence: "medium",
    reasoning: "Total 14-day precipitation of 180mm is above the seasonal average, so no drought signal.",
    dataSources: ["open-meteo"],
  },
  flood: {
    level: "warning",
    confidence: "low",
    reasoning:
      "Based on local rainfall forecast only: 180mm total, 3 days over the heavy-rain threshold, 4 consecutive wet days. Does not reflect upstream/riverine conditions on the Shabelle.",
    dataSources: ["open-meteo"],
  },
};

beforeEach(() => {
  parseMock.mockReset();
  logAICallMock.mockReset();
  enqueueReviewMock.mockClear();
});

describe("interpretHazard", () => {
  it("returns ok with both drought and flood assessments on a valid first attempt, without retrying", async () => {
    parseMock.mockResolvedValueOnce(chatCompletion(validDualAssessment));

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.assessments.drought).toEqual({ hazard: "drought", ...validDualAssessment.drought });
      expect(result.assessments.flood).toEqual({ hazard: "flood", ...validDualAssessment.flood });
    }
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
      .mockResolvedValueOnce(chatCompletion(validDualAssessment));

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(logAICallMock.mock.calls[1][0].validationResult).toBe("retry_valid");
    expect(enqueueReviewMock).not.toHaveBeenCalled();
  });

  it("logs why the call failed, not only that it did", async () => {
    parseMock.mockRejectedValue(
      APIError.generate(429, { error: { message: "No credits.", code: "credit_balance_exhausted" } }, "No credits.", new Headers()),
    );
    await interpretHazard(baseInput);
    expect(logAICallMock.mock.calls.map(([log]) => log.error)).toEqual(Array(3).fill(expect.stringMatching(/^billing: /)));
  });

  it("treats a thrown schema/refusal error the same as a null parse (invalid, retried, escalated)", async () => {
    parseMock.mockRejectedValue(new Error("Length limit reached before a full response was produced"));

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a structurally-valid response that claims non-low flood confidence, retries, then escalates", async () => {
    const overconfidentFlood = {
      drought: validDualAssessment.drought,
      flood: { ...validDualAssessment.flood, confidence: "high" },
    };
    parseMock.mockResolvedValue(chatCompletion(overconfidentFlood));

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(logAICallMock.mock.calls[0][0].validationResult).toBe("invalid");
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("recovers when the retry brings flood confidence back down to low", async () => {
    const overconfidentFlood = {
      drought: validDualAssessment.drought,
      flood: { ...validDualAssessment.flood, confidence: "medium" },
    };
    parseMock
      .mockResolvedValueOnce(chatCompletion(overconfidentFlood))
      .mockResolvedValueOnce(chatCompletion(validDualAssessment));

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.assessments.flood.confidence).toBe("low");
    }
    expect(parseMock).toHaveBeenCalledTimes(2);
  });

  it("rejects a flood assessment that cites a data source other than open-meteo, retries, then escalates", async () => {
    const floodCitedCdi = {
      drought: validDualAssessment.drought,
      flood: { ...validDualAssessment.flood, dataSources: ["open-meteo", "icpac-cdi"] },
    };
    parseMock.mockResolvedValue(chatCompletion(floodCitedCdi));

    const result = await interpretHazard(baseInput);

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  const droughtIndicator = {
    cdiValue: 5,
    cdiClass: "warning",
    dekadStart: "2026-07-21",
    dekadEnd: "2026-07-31",
    publishedAt: "2026-08-01T00:00:00.000Z",
    daysSinceDekadStart: 10,
    daysSincePublished: 6,
  };

  it("rejects a drought assessment that omits icpac-cdi when a CDI reading was provided, retries, then escalates", async () => {
    parseMock.mockResolvedValue(chatCompletion(validDualAssessment)); // drought.dataSources is ["open-meteo"] only

    const result = await interpretHazard({ ...baseInput, droughtIndicator });

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("accepts a drought assessment that correctly cites icpac-cdi when a CDI reading was provided", async () => {
    const withCdiCitation = {
      drought: { ...validDualAssessment.drought, dataSources: ["open-meteo", "icpac-cdi"] },
      flood: validDualAssessment.flood,
    };
    parseMock.mockResolvedValueOnce(chatCompletion(withCdiCitation));

    const result = await interpretHazard({ ...baseInput, droughtIndicator });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a drought assessment that hallucinates icpac-cdi when no CDI reading was provided, retries, then escalates", async () => {
    const hallucinatedCitation = {
      drought: { ...validDualAssessment.drought, dataSources: ["open-meteo", "icpac-cdi"] },
      flood: validDualAssessment.flood,
    };
    parseMock.mockResolvedValue(chatCompletion(hallucinatedCitation));

    const result = await interpretHazard(baseInput); // no droughtIndicator

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  const rainfallObserved = {
    rainfallMm: 16.3,
    rainfallAnomalyPct: -28.2,
    pctUse: "reliable" as const,
    lastSeason: null,
    periodStart: "2026-08-06",
    periodEnd: "2026-08-10",
    publishedAt: "2026-08-12T15:57:20.000Z",
    ageDays: 6,
  };

  it("rejects a drought assessment that omits chirps-rainfall when a reading was provided, retries, then escalates", async () => {
    parseMock.mockResolvedValue(chatCompletion(validDualAssessment)); // drought.dataSources is ["open-meteo"] only

    const result = await interpretHazard({ ...baseInput, rainfallObserved });

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("accepts a drought assessment that correctly cites chirps-rainfall when a reading was provided", async () => {
    const withChirpsCitation = {
      drought: { ...validDualAssessment.drought, dataSources: ["open-meteo", "chirps-rainfall"] },
      flood: validDualAssessment.flood,
    };
    parseMock.mockResolvedValueOnce(chatCompletion(withChirpsCitation));

    const result = await interpretHazard({ ...baseInput, rainfallObserved });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a drought assessment that hallucinates chirps-rainfall when no reading was provided, retries, then escalates", async () => {
    const hallucinatedCitation = {
      drought: { ...validDualAssessment.drought, dataSources: ["open-meteo", "chirps-rainfall"] },
      flood: validDualAssessment.flood,
    };
    parseMock.mockResolvedValue(chatCompletion(hallucinatedCitation));

    const result = await interpretHazard(baseInput); // no rainfallObserved

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("accepts a drought assessment citing both icpac-cdi and chirps-rainfall when both readings were provided", async () => {
    const withBothCitations = {
      drought: { ...validDualAssessment.drought, dataSources: ["open-meteo", "icpac-cdi", "chirps-rainfall"] },
      flood: validDualAssessment.flood,
    };
    parseMock.mockResolvedValueOnce(chatCompletion(withBothCitations));

    const result = await interpretHazard({ ...baseInput, droughtIndicator, rainfallObserved });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  const ndviObserved = {
    pctOfMean: 87.9,
    ndviValue: 0.23,
    periodStart: "2026-08-01",
    periodEnd: "2026-08-10",
    status: "interim" as const,
    ageDays: 6,
  };

  it("rejects a drought assessment that omits ndvi-eviirs when a reading was provided, retries, then escalates", async () => {
    parseMock.mockResolvedValue(chatCompletion(validDualAssessment)); // drought.dataSources is ["open-meteo"] only

    const result = await interpretHazard({ ...baseInput, ndviObserved });

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("accepts a drought assessment that correctly cites ndvi-eviirs when a reading was provided", async () => {
    const withNdviCitation = {
      drought: { ...validDualAssessment.drought, dataSources: ["open-meteo", "ndvi-eviirs"] },
      flood: validDualAssessment.flood,
    };
    parseMock.mockResolvedValueOnce(chatCompletion(withNdviCitation));

    const result = await interpretHazard({ ...baseInput, ndviObserved });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a drought assessment that hallucinates ndvi-eviirs when no reading was provided, retries, then escalates", async () => {
    const hallucinatedCitation = {
      drought: { ...validDualAssessment.drought, dataSources: ["open-meteo", "ndvi-eviirs"] },
      flood: validDualAssessment.flood,
    };
    parseMock.mockResolvedValue(chatCompletion(hallucinatedCitation));

    const result = await interpretHazard(baseInput); // no ndviObserved

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("does not require ndvi-eviirs citation when pctOfMean is null (no valid pixel for this woreda)", async () => {
    parseMock.mockResolvedValueOnce(chatCompletion(validDualAssessment)); // drought.dataSources is ["open-meteo"] only

    const result = await interpretHazard({ ...baseInput, ndviObserved: { ...ndviObserved, pctOfMean: null } });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  it("accepts a drought assessment citing all three additional sources when all three readings were provided", async () => {
    const withAllCitations = {
      drought: {
        ...validDualAssessment.drought,
        dataSources: ["open-meteo", "icpac-cdi", "chirps-rainfall", "ndvi-eviirs"],
      },
      flood: validDualAssessment.flood,
    };
    parseMock.mockResolvedValueOnce(chatCompletion(withAllCitations));

    const result = await interpretHazard({ ...baseInput, droughtIndicator, rainfallObserved, ndviObserved });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  // riverContext is static FLOOD context (HydroRIVERS), not a fetched
  // per-run signal -- it must never be citable in dataSources, unlike the
  // three drought-only additional inputs above. This guards against a
  // future accidental change requiring a "hydrorivers" citation the schema
  // doesn't even define.
  it("accepts a riverine woreda's flood assessment with dataSources still exactly open-meteo", async () => {
    parseMock.mockResolvedValueOnce(chatCompletion(validDualAssessment));

    const result = await interpretHazard({
      ...baseInput,
      riverContext: { isRiverine: true, basin: "shabelle", maxStreamOrder: 6, maxDischargeCms: 84.8 },
    });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  it("accepts a non-riverine woreda's flood assessment the same way", async () => {
    parseMock.mockResolvedValueOnce(chatCompletion(validDualAssessment));

    const result = await interpretHazard({
      ...baseInput,
      riverContext: { isRiverine: false, basin: null, maxStreamOrder: null, maxDischargeCms: null },
    });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
  });

  const glofasDischarge = {
    dischargeCms: 340,
    longTermAverageCms: 180,
    returnPeriodClass: "2yr_5yr" as const,
    forecastIssuedAt: "2026-08-15",
    validDate: "2026-08-16",
    leadtimeHours: 24,
    ageDays: 0,
  };

  const glofasDischargeInterim = {
    dischargeCms: 340,
    longTermAverageCms: 180,
    returnPeriodClass: null,
    forecastIssuedAt: "2026-08-15",
    validDate: "2026-08-16",
    leadtimeHours: 24,
    ageDays: 0,
  };

  it("rejects a flood assessment that omits glofas-discharge when a reading was provided, retries, then escalates", async () => {
    parseMock.mockResolvedValue(chatCompletion(validDualAssessment)); // flood.dataSources is ["open-meteo"] only

    const result = await interpretHazard({ ...baseInput, glofasDischarge });

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("accepts a flood assessment that correctly cites glofas-discharge when a reading was provided, confidence still low", async () => {
    const withGlofasCitation = {
      drought: validDualAssessment.drought,
      flood: { ...validDualAssessment.flood, dataSources: ["open-meteo", "glofas-discharge"] },
    };
    parseMock.mockResolvedValueOnce(chatCompletion(withGlofasCitation));

    const result = await interpretHazard({ ...baseInput, glofasDischarge });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
    if (result.status === "ok") {
      expect(result.assessments.flood.confidence).toBe("low");
    }
  });

  it("rejects a flood assessment that hallucinates glofas-discharge when no reading was provided, retries, then escalates", async () => {
    const hallucinatedCitation = {
      drought: validDualAssessment.drought,
      flood: { ...validDualAssessment.flood, dataSources: ["open-meteo", "glofas-discharge"] },
    };
    parseMock.mockResolvedValue(chatCompletion(hallucinatedCitation));

    const result = await interpretHazard(baseInput); // no glofasDischarge

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("still rejects non-low flood confidence even when a GloFAS reading is provided and cited", async () => {
    const overconfidentFlood = {
      drought: validDualAssessment.drought,
      flood: { ...validDualAssessment.flood, confidence: "medium", dataSources: ["open-meteo", "glofas-discharge"] },
    };
    parseMock.mockResolvedValue(chatCompletion(overconfidentFlood));

    const result = await interpretHazard({ ...baseInput, glofasDischarge });

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  it("still rejects a flood assessment citing an unrelated drought-only source (e.g. icpac-cdi) even with a GloFAS reading present", async () => {
    const badCitation = {
      drought: validDualAssessment.drought,
      flood: { ...validDualAssessment.flood, dataSources: ["open-meteo", "glofas-discharge", "icpac-cdi"] },
    };
    parseMock.mockResolvedValue(chatCompletion(badCitation));

    const result = await interpretHazard({ ...baseInput, glofasDischarge });

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  // Interim mode (returnPeriodClass: null) -- thresholds not computed yet.
  // Citation/confidence honesty checks only key off whether glofasDischarge
  // was supplied at all, so they behave identically to threshold mode; these
  // tests just confirm interim mode is accepted and doesn't require anything
  // different from the schema/honesty-check side.
  it("accepts a flood assessment citing glofas-discharge in interim mode (no return-period class yet), confidence still low", async () => {
    const withGlofasCitation = {
      drought: validDualAssessment.drought,
      flood: { ...validDualAssessment.flood, dataSources: ["open-meteo", "glofas-discharge"] },
    };
    parseMock.mockResolvedValueOnce(chatCompletion(withGlofasCitation));

    const result = await interpretHazard({ ...baseInput, glofasDischarge: glofasDischargeInterim });

    expect(result.status).toBe("ok");
    expect(parseMock).toHaveBeenCalledTimes(1);
    if (result.status === "ok") {
      expect(result.assessments.flood.confidence).toBe("low");
    }
  });

  it("rejects an interim-mode flood assessment that omits glofas-discharge when a reading was provided", async () => {
    parseMock.mockResolvedValue(chatCompletion(validDualAssessment)); // flood.dataSources is ["open-meteo"] only

    const result = await interpretHazard({ ...baseInput, glofasDischarge: glofasDischargeInterim });

    expect(result.status).toBe("escalated");
    expect(parseMock).toHaveBeenCalledTimes(2);
    expect(enqueueReviewMock).toHaveBeenCalledTimes(1);
  });

  // The prompt is checked, not the model: these are the facts it must be given.
  async function promptFor(extra: Partial<Parameters<typeof interpretHazard>[0]>): Promise<string> {
    parseMock.mockResolvedValue(chatCompletion(validDualAssessment));
    await interpretHazard({ ...baseInput, ...extra });
    return logAICallMock.mock.calls[0][0].prompt;
  }

  it("tells the model the age of every reading, without calling a fresh one old", async () => {
    const prompt = await promptFor({
      droughtIndicator: { ...droughtIndicator, daysSinceDekadStart: 21 },
      rainfallObserved: { ...rainfallObserved, ageDays: 7 },
      ndviObserved: { ...ndviObserved, ageDays: 12 },
      glofasDischarge: { ...glofasDischarge, ageDays: 0 },
    });
    expect(prompt).toContain("This reading is 21 days old.");
    expect(prompt).toContain("This reading is 7 days old.");
    expect(prompt).toContain("This reading is 12 days old.");
    expect(prompt).toContain("This forecast is for today.");
    expect(prompt).not.toContain("It is OLD");
  });

  it.each([
    ["CHIRPS", { rainfallObserved: { ...rainfallObserved, ageDays: 11 } }, "This reading is 11 days old. It is OLD"],
    ["NDVI", { ndviObserved: { ...ndviObserved, ageDays: 16 } }, "This reading is 16 days old. It is OLD"],
    ["ICPAC", { droughtIndicator: { ...droughtIndicator, daysSinceDekadStart: 77 } }, "This reading is 77 days old. It is OLD"],
    ["GloFAS", { glofasDischarge: { ...glofasDischarge, ageDays: 2 } }, "a date that passed 2 day(s) ago. It is OLD"],
    ["GloFAS interim", { glofasDischarge: { ...glofasDischargeInterim, ageDays: 2 } }, "a date that passed 2 day(s) ago. It is OLD"],
  ])("labels an old %s reading and forbids calling it recent", async (_name, extra, expected) => {
    const prompt = await promptFor(extra);
    expect(prompt).toContain(expected);
    expect(prompt).toContain("MUST NOT call it recent, latest or current");
  });

  it("says a too-old reading was withheld rather than that none exists", async () => {
    const prompt = await promptFor({
      riverContext: { isRiverine: true, basin: "shabelle", maxStreamOrder: 6, maxDischargeCms: 180 },
      excludedReadings: [
        { sourceId: "chirps-rainfall", ageDays: 32 },
        { sourceId: "glofas-discharge", ageDays: 18 },
      ],
    });
    expect(prompt).toContain("The newest CHIRPS observed-rainfall reading for this woreda is 32 days old, past this system's 15-day limit");
    expect(prompt).toContain("The newest GloFAS river discharge forecast for this woreda is 18 days old, past this system's 2-day limit");
    expect(prompt).not.toContain("No CHIRPS observed-rainfall reading is available for this woreda");
    expect(prompt).toContain("No FEWS NET NDVI reading is available for this woreda");
  });

  describe("rainfall percentage where little rain is normal", () => {
    const rain = (pctUse: "reliable" | "unreliable" | "ignored") => ({ rainfallObserved: { ...rainfallObserved, pctUse } });
    const cdi = (cdiClass: string) => ({ droughtIndicator: { ...droughtIndicator, cdiClass } });

    it.each([
      ["the normal is under 3 mm, whatever else shows drought", { ...rain("ignored"), ...cdi("alert") }],
      ["the normal is 3-5 mm and there is no other input", rain("unreliable")],
      ["the normal is 3-5 mm and no other input shows drought", { ...rain("unreliable"), ...cdi("none"), ndviObserved: { ...ndviObserved, pctOfMean: 90 } }],
      ["the normal is 3-5 mm and the ICPAC indicator shows recovery", { ...rain("unreliable"), ...cdi("partial_recovery") }],
    ])("keeps it out of the whole prompt when %s", async (_name, extra) => {
      const prompt = await promptFor(extra);
      expect(prompt).not.toMatch(/-28(\.2)?/);
      expect(prompt).not.toContain("pctUse");
      expect(prompt).toContain("16.3mm actually fell");
      expect(prompt).toContain("is NOT evidence of drought by itself");
    });

    it.each([
      ["the ICPAC indicator", cdi("watch")],
      ["vegetation", { ndviObserved: { ...ndviObserved, pctOfMean: 89 } }],
      ["a manual bulletin", { manualBulletinText: "Wells are drying up." }],
    ])("gives it, labelled unreliable, when %s also points to drought", async (_name, extra) => {
      const prompt = await promptFor({ ...rain("unreliable"), ...extra });
      expect(prompt).toContain("-28% relative");
      expect(prompt).toContain("This percentage is UNRELIABLE");
    });

    it("gives it as evidence when the normal is large enough", async () => {
      const prompt = await promptFor(rain("reliable"));
      expect(prompt).toContain("-28% relative");
      expect(prompt).not.toContain("UNRELIABLE");
    });
  });

  it("asks for the most repeatable answer", async () => {
    parseMock.mockResolvedValue(chatCompletion(validDualAssessment));
    await interpretHazard(baseInput);
    expect(parseMock.mock.calls[0][0]).toMatchObject({ temperature: 0 });
  });

  describe("last main rainy season", () => {
    const season = (pctOfNormal: number) => ({
      rainfallObserved: {
        ...rainfallObserved,
        pctUse: "ignored" as const,
        lastSeason: {
          season: "karan" as const, year: 2026, rainfallMm: 66, normalMm: 124, pctOfNormal, shareOfYearPct: 45,
          firstDay: "2026-07-01", lastDay: "2026-09-30",
        },
      },
    });
    const drought = (level: string, dataSources: string[]) =>
      chatCompletion({ ...validDualAssessment, drought: { ...validDualAssessment.drought, level, dataSources } });
    const rainOnly = ["open-meteo", "chirps-rainfall"];

    it("tells the model whether the season was poor, on each side of the cut-off", async () => {
      expect(await promptFor(season(74.9))).toContain("That is a poor season");
      logAICallMock.mockClear();
      expect(await promptFor(season(75))).toContain("That is not a poor season");
    });

    it("accepts watch on a poor season alone", async () => {
      parseMock.mockResolvedValue(drought("watch", rainOnly));
      expect((await interpretHazard({ ...baseInput, ...season(53) })).status).toBe("ok");
    });

    it.each(["warning", "emergency"])("never accepts %s on a poor season alone", async (level) => {
      parseMock.mockResolvedValue(drought(level, rainOnly));
      expect((await interpretHazard({ ...baseInput, ...season(53) })).status).toBe("escalated");
      expect(parseMock).toHaveBeenCalledTimes(2);
    });

    describe("with an ICPAC warning as well", () => {
      const withCdi = (pct: number) => ({
        ...baseInput, ...season(pct), droughtIndicator: { ...droughtIndicator, cdiClass: "warning" as const },
      });
      const sources = [...rainOnly, "icpac-cdi"];
      const systemPrompt = (call: number) => JSON.stringify(parseMock.mock.calls[call]);

      it("keeps a warning that is reached again without the season", async () => {
        parseMock.mockResolvedValue(drought("warning", sources));
        const result = await interpretHazard(withCdi(53));
        expect(result.status === "ok" && result.assessments.drought.level).toBe("warning");
        expect(parseMock).toHaveBeenCalledTimes(2);
        expect(systemPrompt(0)).toContain("That is a poor season");
        expect(systemPrompt(1)).not.toContain("Last main rainy season");
      });

      it("holds the level at watch when the season is what tipped it to warning", async () => {
        parseMock
          .mockResolvedValueOnce(drought("warning", sources))
          .mockResolvedValueOnce(drought("watch", sources))
          .mockResolvedValueOnce(drought("watch", sources));
        const result = await interpretHazard(withCdi(53));
        expect(result.status === "ok" && result.assessments.drought.level).toBe("watch");
        expect(systemPrompt(2)).toContain("The highest drought level you may choose is therefore 'watch'");
      });

      it("escalates rather than publishing a warning the season tipped", async () => {
        parseMock
          .mockResolvedValueOnce(drought("warning", sources))
          .mockResolvedValueOnce(drought("watch", sources))
          .mockResolvedValue(drought("warning", sources));
        expect((await interpretHazard(withCdi(53))).status).toBe("escalated");
        expect(parseMock).toHaveBeenCalledTimes(4);
      });

      it("does not reassess when the season was not poor", async () => {
        parseMock.mockResolvedValue(drought("warning", sources));
        expect((await interpretHazard(withCdi(90))).status).toBe("ok");
        expect(parseMock).toHaveBeenCalledTimes(1);
      });
    });
  });
});
