"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, BookText, Send } from "lucide-react";

type Citation = { documentTitle: string; section: string; similarity: number };

type ChatEntry = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  refused?: "no_sources" | "dosing_question" | null;
};

type AdvisorResponse = {
  answer: string;
  citations: Citation[];
  refused: "no_sources" | "dosing_question" | null;
};

export function AdvisorChat() {
  const { t } = useLanguage();
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setSending(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });

      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      const data: AdvisorResponse = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer,
          citations: data.citations,
          refused: data.refused,
        },
      ]);
    } catch {
      setError(t.advisor.errorMessage);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href="/dashboard"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label={t.panel.close}
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate font-heading text-base font-semibold text-foreground">
            {t.advisor.title}
          </h1>
        </div>
        <LanguageToggle />
      </header>

      <p className="flex items-start gap-1.5 border-b border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        <BookText className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        {t.advisor.disclaimer}
      </p>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-4">
        {messages.length === 0 ? (
          <p className="mt-8 text-center text-sm text-muted-foreground">{t.advisor.emptyState}</p>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-3">
            {messages.map((entry, i) => (
              <ChatBubble key={i} entry={entry} sourcesLabel={t.advisor.sourcesLabel} />
            ))}
            {sending && (
              <div className="flex flex-col gap-2 self-start rounded-2xl rounded-bl-sm bg-muted px-4 py-3">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
            )}
          </div>
        )}
        {error && (
          <p className="mx-auto mt-2 max-w-2xl text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-end gap-2 border-t border-border bg-card p-3 [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSubmit(e);
            }
          }}
          placeholder={t.advisor.placeholder}
          rows={1}
          className="mx-auto max-h-32 w-full max-w-2xl resize-none rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring/50"
        />
        <Button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label={t.advisor.send}
          className="h-11 w-11 shrink-0 rounded-lg p-0"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}

function ChatBubble({
  entry,
  sourcesLabel,
}: {
  entry: ChatEntry;
  sourcesLabel: string;
}) {
  const isUser = entry.role === "user";
  return (
    <div className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
          isUser
            ? "rounded-br-sm bg-primary text-primary-foreground"
            : entry.refused
              ? "rounded-bl-sm border border-dashed border-border bg-muted text-muted-foreground"
              : "rounded-bl-sm bg-muted text-foreground"
        }`}
      >
        {entry.content}
      </div>
      {!isUser && entry.citations && entry.citations.length > 0 && (
        <div className="mt-1.5 flex max-w-[85%] flex-col gap-1">
          <p className="text-[11px] font-medium text-muted-foreground">{sourcesLabel}</p>
          <ul className="flex flex-col gap-1">
            {entry.citations.map((c, i) => (
              <li
                key={i}
                className="flex items-start gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground"
              >
                <BookText className="mt-0.5 h-3 w-3 shrink-0 text-brand-accent" aria-hidden />
                <span className="leading-snug">
                  {c.documentTitle} — {c.section}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
