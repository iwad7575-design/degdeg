/**
 * English-fallback merge for a partially translated locale.
 *
 * A locale added later (Kiswahili, added after the Somali/English pair) does
 * not cover every namespace on day one: the admin console and the advisory
 * tooling are internal, Ethiopia-only surfaces and deliberately out of its
 * scope. Rather than shipping blanks, raw keys, or -- worst -- a machine
 * draft of dense policy prose presented as finished copy, an untranslated
 * leaf resolves to the English one, and lib/i18n/coverage.test.ts reports
 * exactly which leaves are doing that so a native reviewer gets a precise
 * list instead of "check the whole app".
 *
 * An empty string counts as untranslated, not as a translation, so a
 * placeholder left behind in a draft can never render as blank UI.
 */

type Plain = Record<string, unknown>;

function isPlainObject(value: unknown): value is Plain {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Every leaf of `base` (the English content) with `override`'s value where it
 * has a usable one. Arrays are taken WHOLESALE from the override or not at
 * all -- a half-translated list read in order would be worse than a wholly
 * English one, and element-wise merging invites a silent length mismatch
 * between locales.
 */
export function mergeWithEnglishFallback<T>(base: T, override: unknown): T {
  if (!isPlainObject(base)) return base;
  if (!isPlainObject(override)) return base;

  const merged: Plain = {};
  for (const [key, baseValue] of Object.entries(base as Plain)) {
    const overrideValue = override[key];

    if (isPlainObject(baseValue)) {
      merged[key] = mergeWithEnglishFallback(baseValue, overrideValue);
      continue;
    }
    if (Array.isArray(baseValue)) {
      merged[key] = Array.isArray(overrideValue) ? overrideValue : baseValue;
      continue;
    }
    merged[key] =
      typeof overrideValue === "string" && overrideValue.trim() !== ""
        ? overrideValue
        : baseValue;
  }
  return merged as T;
}

/**
 * Dotted paths of every leaf in `base` that `override` does NOT supply --
 * i.e. everything that will render in English. Drives both the coverage test
 * and the reviewer hand-off list (scripts/i18n-review-list.mjs).
 */
export function untranslatedPaths(base: unknown, override: unknown, prefix = ""): string[] {
  if (!isPlainObject(base)) return [];
  const paths: string[] = [];

  for (const [key, baseValue] of Object.entries(base)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const overrideValue = isPlainObject(override) ? override[key] : undefined;

    if (isPlainObject(baseValue)) {
      paths.push(...untranslatedPaths(baseValue, overrideValue, path));
    } else if (Array.isArray(baseValue)) {
      if (!Array.isArray(overrideValue)) paths.push(path);
    } else if (typeof overrideValue !== "string" || overrideValue.trim() === "") {
      paths.push(path);
    }
  }
  return paths;
}

/** Dotted paths of every leaf in an object, for cross-locale key-parity checks. */
export function leafPaths(value: unknown, prefix = ""): string[] {
  if (!isPlainObject(value)) return prefix ? [prefix] : [];
  const paths: string[] = [];
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(child)) paths.push(...leafPaths(child, path));
    else paths.push(path);
  }
  return paths;
}
