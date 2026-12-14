"use client";

import { useActionState, useEffect, useId, useRef, type ReactNode } from "react";
import { registerForEvent, submitApplication, type FormState } from "@/app/actions";
import type { Dict, Locale } from "@/lib/i18n";
import { districtIds } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const initial: FormState = { status: "idle" };

const inputCls =
  "mt-1.5 block w-full rounded-lg border border-input bg-[var(--glass-strong)] px-3.5 py-2.5 text-base text-ink shadow-[inset_0_1px_2px_rgb(84_58_32/0.06)] backdrop-blur-md placeholder:text-ink-soft/80 aria-invalid:border-destructive";

function Field({
  label,
  name,
  required,
  invalid,
  hint,
  children,
}: {
  label: string;
  name: string;
  required?: boolean;
  invalid?: boolean;
  hint?: string;
  children?: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const errId = `${id}-err`;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required && <span aria-hidden className="text-destructive"> *</span>}
      </label>
      {children ? (
        children(id, invalid ? errId : undefined)
      ) : (
        <input id={id} name={name} required={required} aria-invalid={invalid || undefined} aria-describedby={invalid ? errId : undefined} className={inputCls} />
      )}
      {invalid && (
        <p id={errId} className="mt-1 text-sm text-destructive">
          {hint}
        </p>
      )}
    </div>
  );
}

function Notice({ tone, children }: { tone: "ok" | "warn" | "error"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-4 py-3 text-sm",
        tone === "ok" && "border-green/40 bg-green/10",
        tone === "warn" && "border-facade/60 bg-facade/15",
        tone === "error" && "border-destructive/40 bg-destructive/10",
      )}
    >
      {children}
    </p>
  );
}

function Honeypot() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.value = String(Date.now());
  }, []);
  return (
    <>
      <input ref={ref} type="hidden" name="started" defaultValue="" />
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
    </>
  );
}

export function ApplicationForm({
  kind,
  lang,
  t,
  enabled,
  withDistrict,
}: {
  kind: "head" | "feedback" | "consult";
  lang: Locale;
  t: Dict;
  enabled: boolean;
  withDistrict?: boolean;
}) {
  const [state, action, pending] = useActionState(submitApplication, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "ok") formRef.current?.reset();
  }, [state]);

  if (!enabled) return <Notice tone="warn">{t.form.unavailable}</Notice>;
  const bad = (f: string) => state.status === "invalid" && !!state.fields?.includes(f);

  return (
    <form ref={formRef} action={action} className="relative grid gap-4" noValidate>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="lang" value={lang} />
      <Honeypot />
      <Field label={t.form.fullName} name="full_name" required invalid={bad("full_name")} hint={t.form.required}>
        {(id, d) => <input id={id} name="full_name" required autoComplete="name" aria-invalid={bad("full_name") || undefined} aria-describedby={d} className={inputCls} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.form.phone} name="phone" invalid={bad("phone")} hint={t.form.invalid}>
          {(id, d) => <input id={id} name="phone" type="tel" autoComplete="tel" inputMode="tel" aria-invalid={bad("phone") || undefined} aria-describedby={d} className={inputCls} />}
        </Field>
        <Field label={t.form.email} name="email" invalid={bad("email")} hint={t.form.invalid}>
          {(id, d) => <input id={id} name="email" type="email" autoComplete="email" aria-invalid={bad("email") || undefined} aria-describedby={d} className={inputCls} />}
        </Field>
      </div>
      {withDistrict && (
        <Field label={t.form.district} name="district_id">
          {(id) => (
            <select id={id} name="district_id" className={inputCls} defaultValue="">
              <option value="">—</option>
              {districtIds.map((d) => (
                <option key={d} value={d}>
                  {t.districts[d]}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label={t.form.message} name="message" required invalid={bad("message")} hint={t.form.required}>
        {(id, d) => <textarea id={id} name="message" required rows={5} aria-invalid={bad("message") || undefined} aria-describedby={d} className={inputCls} />}
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 size-5 accent-syr-ink" aria-invalid={bad("consent") || undefined} />
        <span>{t.form.consent}</span>
      </label>
      {state.status === "ok" && <Notice tone="ok">{t.form.sent}</Notice>}
      {state.status === "invalid" && <Notice tone="error">{t.form.invalid}</Notice>}
      {state.status === "failed" && <Notice tone="error">{t.form.failed}</Notice>}
      {state.status === "unavailable" && <Notice tone="warn">{t.form.unavailable}</Notice>}
      <button
        type="submit"
        disabled={pending}
        className="justify-self-start rounded-full bg-ink px-6 py-3 font-medium text-paper shadow-[inset_0_1px_0_0_rgb(255_255_255/0.18),0_8px_20px_-10px_rgb(43_33_25/0.6)] transition-colors hover:bg-syr-ink disabled:opacity-60 dark:hover:bg-facade-deep"
      >
        {pending ? t.form.sending : t.form.submit}
      </button>
    </form>
  );
}

export function RegistrationForm({ eventId, t, enabled }: { eventId: string; t: Dict; enabled: boolean }) {
  const [state, action, pending] = useActionState(registerForEvent, initial);
  if (!enabled) return <Notice tone="warn">{t.form.unavailable}</Notice>;
  if (state.status === "ok") return <Notice tone="ok">{t.form.registered}</Notice>;
  const bad = (f: string) => state.status === "invalid" && !!state.fields?.includes(f);
  return (
    <form action={action} className="relative grid gap-4" noValidate>
      <input type="hidden" name="event_id" value={eventId} />
      <Honeypot />
      <Field label={t.form.fullName} name="full_name" required invalid={bad("full_name")} hint={t.form.required}>
        {(id, d) => <input id={id} name="full_name" required autoComplete="name" aria-invalid={bad("full_name") || undefined} aria-describedby={d} className={inputCls} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.form.phone} name="phone" required invalid={bad("phone")} hint={t.form.required}>
          {(id, d) => <input id={id} name="phone" type="tel" required autoComplete="tel" aria-invalid={bad("phone") || undefined} aria-describedby={d} className={inputCls} />}
        </Field>
        <Field label={t.form.email} name="email" invalid={bad("email")} hint={t.form.invalid}>
          {(id, d) => <input id={id} name="email" type="email" autoComplete="email" aria-invalid={bad("email") || undefined} aria-describedby={d} className={inputCls} />}
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.form.age} name="age" invalid={bad("age")} hint={t.form.invalid}>
          {(id, d) => <input id={id} name="age" type="number" min={10} max={100} inputMode="numeric" aria-invalid={bad("age") || undefined} aria-describedby={d} className={inputCls} />}
        </Field>
        <Field label={t.form.district} name="district_id">
          {(id) => (
            <select id={id} name="district_id" className={inputCls} defaultValue="">
              <option value="">—</option>
              {districtIds.map((d) => (
                <option key={d} value={d}>
                  {t.districts[d]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 size-5 accent-syr-ink" />
        <span>{t.form.consent}</span>
      </label>
      {state.status === "invalid" && <Notice tone="error">{t.form.invalid}</Notice>}
      {state.status === "failed" && <Notice tone="error">{t.form.failed}</Notice>}
      <button type="submit" disabled={pending} className="justify-self-start rounded-full bg-ink px-6 py-3 font-medium text-paper shadow-[inset_0_1px_0_0_rgb(255_255_255/0.18),0_8px_20px_-10px_rgb(43_33_25/0.6)] transition-colors hover:bg-syr-ink disabled:opacity-60 dark:hover:bg-facade-deep">
        {pending ? t.form.sending : t.events.register}
      </button>
    </form>
  );
}

/** Басшыға өтініш — модаль терезе (нативті <dialog>, фокус пен Esc браузерде) */
export function HeadAppealDialog({ lang, t, enabled }: { lang: Locale; t: Dict; enabled: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="btn-champagne rounded-full px-6 py-3.5 font-medium transition-[filter] hover:brightness-105"
      >
        {t.leadership.writeToHead}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        className="glass-strong m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl p-0 text-ink backdrop:bg-[#2b2119]/45 backdrop:backdrop-blur-sm"
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
      >
        <div className="p-6 sm:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <h2 id={titleId} className="text-2xl font-semibold">
              {t.form.toHeadTitle}
            </h2>
            <button type="button" onClick={() => ref.current?.close()} className="rounded-full px-3 py-1.5 text-sm hover:bg-white/45 dark:hover:bg-white/10">
              {t.close}
            </button>
          </div>
          <ApplicationForm kind="head" lang={lang} t={t} enabled={enabled} />
        </div>
      </dialog>
    </>
  );
}
