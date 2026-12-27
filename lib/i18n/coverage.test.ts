import { describe, expect, it } from "vitest";
import { dictionaries, EN_DICTIONARY, LANGUAGES, LANGUAGE_LABELS, INTL_LOCALE } from "./dictionaries";
import { swOverrides } from "./dictionaries.sw";
import { EN_LANDING, landingContent } from "./landing-content";
import { swLandingOverrides } from "./landing-content.sw";
import { leafPaths, untranslatedPaths } from "./fallback";

/**
 * Namespaces that MUST be fully drafted in every language. This is the
 * public interface a reviewer or a partner-country user actually sees. The
 * namespaces left out -- admin, reviewQueue, aiLogs, recommendedActions,
 * outcomes, alerts, advisor, advisories, publicAdvisory -- are internal,
 * Ethiopia-only tooling, deliberately out of the Kiswahili scope and served
 * in English by mergeWithEnglishFallback.
 *
 * Adding a language must not silently leave a hole in the public UI, and
 * adding a KEY to one of these namespaces must not silently ship
 * untranslated: both fail here rather than in front of a reviewer.
 */
const PUBLIC_NAMESPACES = [
  "appName",
  "tagline",
  "languageToggle",
  "aiContentEnglishNote",
  "map",
  "freshness",
  "heldUpdate",
  "mapLayers",
  "countrySelector",
  "hazard",
  "level",
  "panel",
  "outlook",
  "publicOutlook",
  "publicOutlooks",
  "auth",
  "nav",
  "accessDenied",
] as const;

function inPublicScope(path: string): boolean {
  return PUBLIC_NAMESPACES.some((ns) => path === ns || path.startsWith(`${ns}.`));
}

describe("i18n key parity", () => {
  it("every language resolves the exact same set of dictionary keys", () => {
    const reference = leafPaths(EN_DICTIONARY).sort();
    for (const lang of LANGUAGES) {
      expect(leafPaths(dictionaries[lang]).sort(), `dictionary keys for "${lang}"`).toEqual(reference);
    }
  });

  it("every language resolves the exact same set of landing-content keys", () => {
    const reference = leafPaths(EN_LANDING).sort();
    for (const lang of LANGUAGES) {
      expect(leafPaths(landingContent[lang]).sort(), `landing keys for "${lang}"`).toEqual(reference);
    }
  });

  it("no resolved string is blank, whitespace-only, or a raw key path", () => {
    for (const lang of LANGUAGES) {
      for (const [name, content] of [
        ["dictionary", dictionaries[lang]],
        ["landing", landingContent[lang]],
      ] as const) {
        const bad: string[] = [];
        for (const path of leafPaths(content)) {
          const value = path
            .split(".")
            .reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], content);
          if (typeof value !== "string") continue;
          if (value.trim() === "" || value === path) bad.push(path);
        }
        expect(bad, `blank or raw-key ${name} strings in "${lang}"`).toEqual([]);
      }
    }
  });

  it("every language has a self-language label and an Intl locale tag", () => {
    for (const lang of LANGUAGES) {
      expect(LANGUAGE_LABELS[lang]?.trim(), `label for "${lang}"`).toBeTruthy();
      expect(INTL_LOCALE[lang]?.trim(), `Intl locale for "${lang}"`).toBeTruthy();
      // Must be a tag Intl actually accepts, or every date on the page
      // silently falls back to the runtime default locale.
      expect(() => new Intl.DateTimeFormat(INTL_LOCALE[lang])).not.toThrow();
    }
  });
});

describe("Kiswahili coverage of the public interface", () => {
  it("drafts every public dictionary string", () => {
    const missing = untranslatedPaths(EN_DICTIONARY, swOverrides).filter(inPublicScope);
    expect(missing, "public dictionary keys with no Kiswahili draft").toEqual([]);
  });

  it("drafts every landing-page string", () => {
    const missing = untranslatedPaths(EN_LANDING, swLandingOverrides);
    expect(missing, "landing keys with no Kiswahili draft").toEqual([]);
  });
});
