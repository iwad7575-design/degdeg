"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_LANGUAGE,
  dictionaries,
  INTL_LOCALE,
  LANGUAGES,
  type Dictionary,
  type Language,
} from "./dictionaries";

const STORAGE_KEY = "degdeg-lang";

type LanguageContextValue = {
  lang: Language;
  setLang: (lang: Language) => void;
  t: Dictionary;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(DEFAULT_LANGUAGE);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if ((LANGUAGES as readonly string[]).includes(stored ?? "")) {
      setLangState(stored as Language);
    }
  }, []);

  // <html lang> has to follow the chosen language for screen readers and for
  // the browser's own text handling, but the server renders it as the
  // DEFAULT_LANGUAGE tag and the real choice only exists in localStorage on
  // the client. Setting it here, after mount, rather than during render
  // keeps SSR and first client render byte-identical -- rewriting the
  // attribute during render is exactly the kind of mismatch that produces a
  // hydration error. Uses the full BCP 47 tag ("sw-KE"), matching Intl.
  useEffect(() => {
    document.documentElement.lang = INTL_LOCALE[lang];
  }, [lang]);

  const setLang = (next: Language) => {
    setLangState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  };

  const value = useMemo<LanguageContextValue>(
    () => ({ lang, setLang, t: dictionaries[lang] }),
    [lang],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return ctx;
}
