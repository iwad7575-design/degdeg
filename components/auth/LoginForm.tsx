"use client";

import { useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** What Supabase returns for an address without an account, or invited but not yet confirmed. */
const NO_ACCOUNT_CODES = ["otp_disabled", "signup_disabled"];

type Status = "idle" | "sending" | "sent" | "error";

type Props = { redirectTo: string; inviteLinkFailed: boolean };

function LoginFormContent({ redirectTo, inviteLinkFailed }: Props) {
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setErrorMessage("");

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // New accounts come from an administrator's invitation, never from this form.
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/auth/callback?redirect=${encodeURIComponent(redirectTo)}`,
      },
    });

    if (error) {
      setStatus("error");
      setErrorMessage(NO_ACCOUNT_CODES.includes(error.code ?? "") ? t.auth.noAccount : error.message);
    } else {
      setStatus("sent");
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
      <div className="absolute top-4 right-4">
        <LanguageToggle />
      </div>

      <div className="flex flex-col items-center gap-1">
        <span className="font-heading text-xl font-semibold text-foreground">{t.appName}</span>
        <span className="flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">
          <Image
            src="/logos/ahri-logo.jpg"
            alt=""
            width={12}
            height={12}
            className="shrink-0 rounded-sm"
          />
          AHRI
        </span>
      </div>

      <Card className="w-full max-w-sm shadow-sm">
        <CardHeader>
          <CardTitle className="font-heading">{t.auth.title}</CardTitle>
        </CardHeader>
        <CardContent>
          {status === "sent" ? (
            <p className="text-sm text-muted-foreground" role="status">
              {t.auth.checkEmail}
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              {inviteLinkFailed && status === "idle" && (
                <p className="text-sm text-destructive" role="alert">
                  {t.auth.inviteLinkFailed}
                </p>
              )}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="email" className="text-sm font-medium text-foreground">
                  {t.auth.emailLabel}
                </label>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder={t.auth.emailPlaceholder}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <Button type="submit" className="h-11" disabled={status === "sending"}>
                {status === "sending" ? t.auth.sending : t.auth.sendLink}
              </Button>
              {status === "error" && (
                <p className="text-sm text-destructive" role="alert">
                  {errorMessage}
                </p>
              )}
              <p className="text-xs text-muted-foreground">{t.auth.inviteOnly}</p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function LoginForm(props: Props) {
  return (
    <LanguageProvider>
      <LoginFormContent {...props} />
    </LanguageProvider>
  );
}
