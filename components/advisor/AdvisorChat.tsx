"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { LanguageToggle } from "@/components/dashboard/LanguageToggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, BookText, ChevronDown, ChevronUp, Info, Send } from "lucide-react";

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

  async function sendMessage(text: string) {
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

      if (res.status >= 500) {
        setError(t.advisor.unavailableMessage);
        return;
      }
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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendMessage(input.trim());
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
          <div className="mx-auto mt-8 flex max-w-md flex-col items-center gap-3 text-center">
            <p className="text-sm text-muted-foreground">{t.advisor.emptyState}</p>
            <div className="flex flex-col gap-2 self-stretch">
              {t.advisor.exampleQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendMessage(q)}
                  disabled={sending}
                  className="min-h-11 rounded-lg border border-border bg-card px-3 py-3 text-left text-sm text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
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
          enterKeyHint="send"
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
        className={`flex max-w-[85%] items-start gap-2 whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
          isUser
            ? "rounded-br-sm bg-primary text-primary-foreground"
            : entry.refused
              ? "rounded-bl-sm border border-brand-accent/30 bg-accent text-accent-foreground"
              : "rounded-bl-sm bg-muted text-foreground"
        }`}
      >
        {!isUser && entry.refused && (
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" aria-hidden />
        )}
        <span>{entry.content}</span>
      </div>
      {!isUser && entry.citations && entry.citations.length > 0 && (
        <CitationFootnotes citations={entry.citations} sourcesLabel={sourcesLabel} />
      )}
    </div>
  );
}

/**
 * Compact numbered chips (not raw inline "[1]" brackets) that expand in
 * place to the full doc + section list on tap -- collapsed by default so a
 * multi-citation answer doesn't turn into a wall of reference text.
 */
function CitationFootnotes({
  citations,
  sourcesLabel,
}: {
  citations: Citation[];
  sourcesLabel: string;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mt-1.5 flex max-w-[85%] flex-col gap-1.5">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        className="flex items-center gap-1.5 self-start rounded-full border border-border bg-card py-1.5 pr-2.5 pl-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex -space-x-1" aria-hidden>
          {citations.map((_, i) => (
            <span
              key={i}
              className="flex h-4 w-4 items-center justify-center rounded-full border border-card bg-accent text-[9px] font-semibold text-accent-foreground"
            >
              {i + 1}
            </span>
          ))}
        </span>
        {sourcesLabel} ({citations.length})
        {expanded ? (
          <ChevronUp className="h-3 w-3 shrink-0" aria-hidden />
        ) : (
          <ChevronDown className="h-3 w-3 shrink-0" aria-hidden />
        )}
      </button>
      {expanded && (
        <ul className="flex flex-col gap-1">
          {citations.map((c, i) => (
            <li
              key={i}
              className="flex items-start gap-1.5 rounded-md border border-border bg-card px-2 py-1.5 text-[11px] text-muted-foreground"
            >
              <span
                className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent text-[9px] font-semibold text-accent-foreground"
                aria-hidden
              >
                {i + 1}
              </span>
              <span className="leading-snug">
                <span className="font-medium text-foreground">{c.documentTitle}</span> — {c.section}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
