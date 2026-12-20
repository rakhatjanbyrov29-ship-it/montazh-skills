"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, btnPrimary, inputCls } from "./ui";

/** Құпиясөзді қалпына келтіру хатын жіберу. Email бар-жоғы жауаптан білінбейді. */
export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/admin/reset-password`,
    });
    setPending(false);
    if (error && (error.status === 429 || /rate limit/i.test(error.message))) {
      setError("Хат жақында жіберілді. Бірнеше минуттан кейін қайталаңыз.");
      return;
    }
    if (error && error.status !== 400 && error.status !== 422) {
      setError("Хат жіберілмеді. Кейінірек қайталаңыз.");
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="grid gap-4">
        <Alert tone="ok">
          Бұл email тіркелген болса, оған құпиясөзді өзгерту сілтемесі жіберілді. Сілтемені осы құрылғыда және осы браузерде ашыңыз.
        </Alert>
        <Link href="/admin/login" className="text-sm underline underline-offset-4">
          Кіру бетіне оралу
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <p className="text-sm text-ink-soft">Әкімші email-ін енгізіңіз — құпиясөзді өзгерту сілтемесі хатпен келеді.</p>
      <label className="text-sm font-medium">
        Email
        <input name="email" type="email" required autoComplete="username" className={inputCls} />
      </label>
      {error && <Alert>{error}</Alert>}
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "Жіберілуде…" : "Сілтеме жіберу"}
      </button>
      <Link href="/admin/login" className="text-sm underline underline-offset-4">
        Кіру бетіне оралу
      </Link>
    </form>
  );
}
