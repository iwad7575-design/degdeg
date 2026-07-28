"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import type { Language } from "@/lib/i18n/dictionaries";

export function LanguageToggle() {
  const { lang, setLang, t } = useLanguage();

  return (
    <ToggleGroup
      value={[lang]}
      onValueChange={(groupValue) => {
        const next = groupValue[0];
        if (next === "so" || next === "en") setLang(next as Language);
      }}
      aria-label={`${t.languageToggle.so} / ${t.languageToggle.en}`}
      variant="outline"
      size="sm"
    >
      <ToggleGroupItem value="so" className="text-xs px-3">
        {t.languageToggle.so}
      </ToggleGroupItem>
      <ToggleGroupItem value="en" className="text-xs px-3">
        {t.languageToggle.en}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
