"use client";

import { useState } from "react";
import type { Dict, Locale } from "@/lib/i18n";

/**
 * SYR AI. Сервер кілті мен админ қосқышы болмаса — ашық түрде өшірулі.
 * Қосулы болса, сұрақ тек /api/ai серверлік маршрутына жіберіледі; кілт браузерге шықпайды.
 */
export function SyrAi({ lang, t, enabled }: { lang: Locale; t: Dict; enabled: boolean }) {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setState("loading");
    setAnswer(null);
    try {
      const res = await fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q, lang }) });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { answer: string };
      setAnswer(data.answer);
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="grid gap-8 rounded-3xl bg-ink p-8 text-paper sm:p-12 lg:grid-cols-[1fr_1.2fr] dark:bg-paper-2 dark:text-ink">
      <div>
        <h2 id="ai-title" className="text-4xl font-bold sm:text-5xl">
          {t.ai.title}
        </h2>
        <p className="mt-4 max-w-md opacity-85">{t.ai.lead}</p>
      </div>
      {enabled ? (
        <form onSubmit={ask} className="grid gap-3 self-end">
          <label htmlFor="ai-q" className="sr-only">
            {t.ai.placeholder}
          </label>
          <textarea id="ai-q" value={q} onChange={(e) => setQ(e.target.value)} rows={3} maxLength={600} placeholder={t.ai.placeholder} className="rounded-xl bg-white/10 p-4 text-base placeholder:text-current/60" />
          <button type="submit" disabled={state === "loading"} className="justify-self-start rounded-full bg-facade px-6 py-3 font-medium text-[#0f2638] disabled:opacity-60">
            {state === "loading" ? t.form.sending : t.ai.send}
          </button>
          <div aria-live="polite">
            {answer && <p className="rounded-xl bg-white/10 p-4 whitespace-pre-line">{answer}</p>}
            {state === "error" && <p role="alert">{t.ai.error}</p>}
          </div>
          <p className="text-xs opacity-70">{t.ai.disclaimer}</p>
        </form>
      ) : (
        <div className="self-end rounded-2xl border border-current/25 p-6" role="note">
          <p className="flex items-center gap-3 font-medium">
            <span aria-hidden className="inline-block size-2.5 rounded-full bg-silver" />
            {t.ai.off}
          </p>
        </div>
      )}
    </div>
  );
}
