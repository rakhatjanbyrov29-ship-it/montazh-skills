"use client";

import { useActionState, useState, useTransition } from "react";
import type { AggState } from "@/app/admin/aggregator-actions";
import { Alert, btnGhost, btnPrimary, inputCls } from "./ui";

type FormAction = (prev: AggState, form: FormData) => Promise<AggState>;

/** Қосқыш: басылғанда бірден сақталады. */
export function FlagSwitch({ label, value, action, disabled }: { label: string; value: boolean; action: (v: boolean) => Promise<void>; disabled?: boolean }) {
  const [on, setOn] = useState(value);
  const [pending, start] = useTransition();
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={on}
        disabled={disabled || pending}
        onChange={(e) => {
          const v = e.target.checked;
          setOn(v);
          start(async () => {
            try {
              await action(v);
            } catch {
              setOn(!v);
            }
          });
        }}
        className="size-4 accent-[var(--ink)]"
      />
      {label}
    </label>
  );
}

export function TokenForm({ action, hasToken }: { action: FormAction; hasToken: boolean }) {
  const [state, run, pending] = useActionState(action, {});
  const [copied, setCopied] = useState(false);
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (hasToken && !window.confirm("Ескі кілт бірден жарамсыз болады. GitHub Secrets-тегі NEWS_INGEST_TOKEN мәнін жаңартуды ұмытпаңыз. Жалғастырасыз ба?")) {
          e.preventDefault();
        }
      }}
      className="grid max-w-2xl gap-3"
    >
      <div>
        <button className={btnPrimary} disabled={pending}>
          {pending ? "Жасалуда…" : hasToken ? "Жаңа кілт жасау" : "Кілт жасау"}
        </button>
      </div>
      {state.error && <Alert>{state.error}</Alert>}
      {state.token && (
        <div className="grid gap-2">
          <Alert tone="warn">
            Кілт тек қазір көрсетіледі. Оны көшіріп, GitHub → Settings → Secrets and variables → Actions бөлімінде <strong>NEWS_INGEST_TOKEN</strong> атымен сақтаңыз. Кілтті
            ешкімге жібермеңіз және чатқа қоймаңыз.
          </Alert>
          <div className="flex gap-2">
            <input readOnly value={state.token} aria-label="Жинау кілті" className={`${inputCls} mt-0 font-mono text-sm`} onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              className={btnGhost}
              onClick={async () => {
                await navigator.clipboard.writeText(state.token ?? "");
                setCopied(true);
              }}
            >
              {copied ? "Көшірілді" : "Көшіру"}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

const kinds = [
  { value: "rss", label: "RSS" },
  { value: "sitemap", label: "Сайт картасы" },
  { value: "html", label: "HTML бет" },
];

export function FeedForm({ action, feedUrl, kind }: { action: FormAction; feedUrl: string | null; kind: string }) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <select name="kind" defaultValue={kind} aria-label="Түрі" className="rounded-lg border border-input bg-card px-2 py-1.5 text-sm">
          {kinds.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <input name="feed_url" defaultValue={feedUrl ?? ""} placeholder="https://…" aria-label="Арна сілтемесі" className="min-w-0 flex-1 rounded-lg border border-input bg-card px-2.5 py-1.5 text-sm" />
        <button className={btnGhost} disabled={pending}>
          Сақтау
        </button>
      </div>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="ok">Сақталды</Alert>}
    </form>
  );
}

export function AddSourceForm({ action }: { action: FormAction }) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <label className="text-sm">
        Белгісі (латынша, мысалы <code>my-site</code>)
        <input name="id" required pattern="[a-z0-9\-]{2,40}" className={inputCls} />
      </label>
      <label className="text-sm">
        Атауы
        <input name="name" required maxLength={120} className={inputCls} />
      </label>
      <label className="text-sm">
        Сайт мекенжайы
        <input name="site_url" type="url" required placeholder="https://" className={inputCls} />
      </label>
      <label className="text-sm">
        Арна сілтемесі (RSS, сайт картасы немесе бет)
        <input name="feed_url" type="url" required placeholder="https://" className={inputCls} />
      </label>
      <label className="text-sm">
        Түрі
        <select name="kind" className={inputCls} defaultValue="rss">
          {kinds.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-4">
        <label className="text-sm">
          Тілі
          <select name="lang" className={inputCls} defaultValue="kz">
            <option value="kz">Қазақша</option>
            <option value="ru">Орысша</option>
          </select>
        </label>
        <label className="text-sm">
          Өңірі
          <select name="region" className={inputCls} defaultValue="kz">
            <option value="kz">Бүкіл Қазақстан</option>
            <option value="qyzylorda">Қызылорда облысы</option>
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="youth_only" className="size-4" />
        Тек жастарға арналған сайт (кілт сөз сүзгісі қолданылмайды)
      </label>
      <div className="grid gap-2 sm:col-span-2">
        <p className="text-sm text-ink-soft">Жаңа дереккөз өшірулі күйде қосылады. Тізімнен тексеріп, кейін қосыңыз.</p>
        <div>
          <button className={btnPrimary} disabled={pending}>
            Дереккөз қосу
          </button>
        </div>
        {state.error && <Alert>{state.error}</Alert>}
        {state.ok && <Alert tone="ok">Қосылды</Alert>}
      </div>
    </form>
  );
}
