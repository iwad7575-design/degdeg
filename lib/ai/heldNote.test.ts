import { describe, expect, it } from "vitest";
import { heldNote, heldPromptRules, withHeldNote } from "./heldNote";

const content = {
  whatsapp: { so: "Qoraal.", en: "Text." },
  radio: { so: "Raadiyo.\n", en: "Radio.\n" },
  memo: { so: "Warqad.", en: "Memo." },
};

describe("heldNote", () => {
  it("says how many warnings are missing", () => {
    expect(heldNote(3)?.en).toBe("3 warnings awaiting review are not included.");
    expect(heldNote(1)?.en).toBe("1 warning awaiting review is not included.");
    expect(heldNote(3)?.so).toContain("3 digniin sare");
  });

  it("is absent when nothing is held", () => {
    expect(heldNote(0)).toBeNull();
    expect(withHeldNote(content, 0)).toBe(content);
    expect(heldPromptRules(0)).toEqual([]);
  });

  it("ends every format in both languages with the sentence", () => {
    const result = withHeldNote(content, 2);
    for (const format of ["whatsapp", "radio", "memo"] as const) {
      expect(result[format].en.endsWith("\n\n2 warnings awaiting review are not included.")).toBe(true);
      expect(result[format].so.endsWith(`\n\n${heldNote(2)?.so}`)).toBe(true);
    }
    expect(result.radio.en.startsWith("Radio.\n\n2 ")).toBe(true);
  });
});
