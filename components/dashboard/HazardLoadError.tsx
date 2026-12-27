"use client";

import { CircleAlert } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { Button } from "@/components/ui/button";

/** Shown wherever hazard levels failed to load, in place of anything that could read as "no hazard". */
export function HazardLoadError({ onRetry }: { onRetry?: () => void }) {
  const { t } = useLanguage();
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-popover p-3 text-sm text-popover-foreground shadow-md"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
      <div className="flex flex-col items-start gap-1.5">
        <p className="font-medium">{t.map.loadErrorTitle}</p>
        <p className="text-muted-foreground">{t.map.loadErrorBody}</p>
        {onRetry && (
          <Button size="sm" variant="outline" className="h-9" onClick={onRetry}>
            {t.map.loadErrorRetry}
          </Button>
        )}
      </div>
    </div>
  );
}
