import { describe, expect, it } from "vitest";
import { isDosingQuestion } from "./dosing";

describe("isDosingQuestion", () => {
  it("flags an explicit mg/kg dosing question", () => {
    expect(isDosingQuestion("What is the amoxicillin dose in mg/kg for a 2-year-old?")).toBe(true);
  });

  it("flags a 'how many mg' question", () => {
    expect(isDosingQuestion("How many mg of ORS should I give?")).toBe(true);
  });

  it("flags a bare 'dosage' question", () => {
    expect(isDosingQuestion("What's the correct dosage?")).toBe(true);
  });

  it("does not flag a general protocol question", () => {
    expect(isDosingQuestion("What are the first steps in treating AWD?")).toBe(false);
  });

  it("does not flag a general Somali question", () => {
    expect(isDosingQuestion("Waa maxay astaamaha cudurka AWD?")).toBe(false);
  });
});
