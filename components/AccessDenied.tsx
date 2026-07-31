"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";

function AccessDeniedContent() {
  const { t } = useLanguage();
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-2 p-6 text-center">
      <ShieldAlert className="mb-2 h-8 w-8 text-destructive" aria-hidden />
      <p className="font-heading text-lg font-semibold text-foreground">{t.accessDenied.title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{t.accessDenied.message}</p>
      <Link
        href="/dashboard"
        className="mt-2 rounded-md text-sm font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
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
