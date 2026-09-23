"use client";

import { useEffect } from "react";
import { INTL_LOCALE, type Language } from "@/lib/i18n/dictionaries";

/**
 * Sets <html lang> on a page whose language comes from the URL rather than
 * from LanguageProvider.
 *
 * The root layout owns <html> and renders it with the default language, and
 * the server-rendered shareable pages (/outlooks, /o/[id], /a/[id]) pick
 * their language from a ?lang= query param instead of the client provider.
 * Without this, a Kiswahili bulletin would be announced to a screen reader
 * as English.
 *
 * Applied in an effect, after mount, rather than during render: SSR output
 * and the first client render stay byte-identical, so this can never be the
 * source of a hydration mismatch. Uses the full BCP 47 tag ("sw-KE"),
 * matching what Intl is given in lib/i18n/formatDate.ts.
 */
export function HtmlLang({ lang }: { lang: Language }) {
  useEffect(() => {
    document.documentElement.lang = INTL_LOCALE[lang];
  }, [lang]);

  return null;
}
