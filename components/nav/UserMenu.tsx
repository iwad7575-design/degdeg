"use client";

import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { Button } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth/types";

/** Assumes it's rendered inside an existing LanguageProvider (the page shell's). */
export function UserMenu({ user }: { user: CurrentUser | null }) {
  const { t } = useLanguage();

  if (!user) {
    return (
      <Link
        href="/login"
        className="rounded-md text-sm font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t.auth.signIn}
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="hidden max-w-32 truncate text-muted-foreground sm:inline">
        {user.email}
      </span>
      <span className="rounded bg-accent px-1.5 py-0.5 font-medium whitespace-nowrap text-accent-foreground">
        {t.auth.roles[user.role]}
      </span>
      <form action={signOut}>
        <Button type="submit" variant="ghost" size="sm">
          {t.auth.signOut}
        </Button>
      </form>
    </div>
  );
}
