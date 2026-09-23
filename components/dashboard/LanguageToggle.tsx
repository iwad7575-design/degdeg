"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { LANGUAGES, LANGUAGE_LABELS, type Language } from "@/lib/i18n/dictionaries";

function isLanguage(value: string | undefined): value is Language {
  return (LANGUAGES as readonly string[]).includes(value ?? "");
}

/**
 * Three-way language selector. Each option is labelled in its OWN language
 * (LANGUAGE_LABELS), never translated into the active one -- a Kiswahili
 * reader looking for their language must be able to find "Kiswahili"
 * whatever the interface currently says.
 *
 * Driven by LANGUAGES rather than a written-out list, so a fourth language
 * appears here automatically instead of being silently reachable only via
 * localStorage.
 */
export function LanguageToggle() {
  const { lang, setLang, t } = useLanguage();

  return (
    <ToggleGroup
      value={[lang]}
      onValueChange={(groupValue) => {
        const next = groupValue[0];
        if (isLanguage(next)) setLang(next);
      }}
      aria-label={t.languageToggle.controlLabel}
      variant="outline"
      size="sm"
    >
      {LANGUAGES.map((option) => (
        <ToggleGroupItem key={option} value={option} className="px-2.5 text-xs">
          {LANGUAGE_LABELS[option]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
