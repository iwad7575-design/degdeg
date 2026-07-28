import { describe, expect, it } from "vitest";
import { detectLanguage } from "./language";

describe("detectLanguage", () => {
  it("detects English from common function words", () => {
    expect(detectLanguage("What are the first steps in treating AWD?")).toBe("en");
  });

  it("detects Somali from common function words", () => {
    expect(detectLanguage("Maxay yihiin tallaabooyinka ugu horreeya ee daaweynta cudurka?")).toBe(
      "so",
    );
  });

  it("defaults to Somali on a tie", () => {
    expect(detectLanguage("waa the")).toBe("so");
  });

  it("defaults to Somali when no markers match at all", () => {
    expect(detectLanguage("xxxxx yyyyy zzzzz")).toBe("so");
  });
});
