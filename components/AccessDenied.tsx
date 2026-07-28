"use client";

import Link from "next/link";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";

function AccessDeniedContent() {
  const { t } = useLanguage();
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-2 p-6 text-center">
      <p className="text-lg font-semibold">{t.accessDenied.title}</p>
      <p className="text-sm text-muted-foreground">{t.accessDenied.message}</p>
      <Link href="/dashboard" className="mt-2 text-sm font-medium text-primary underline">
        {t.accessDenied.backLink}
      </Link>
    </div>
  );
}

export function AccessDenied() {
  return (
    <LanguageProvider>
      <AccessDeniedContent />
    </LanguageProvider>
  );
}
