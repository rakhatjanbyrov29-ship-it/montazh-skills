"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, btnPrimary, inputCls } from "./ui";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const { error } = await createClient().auth.signInWithPassword({
      email: String(fd.get("email")),
      password: String(fd.get("password")),
    });
    setPending(false);
    if (error) {
      setError("Email немесе құпиясөз қате.");
      return;
    }
    router.replace("/admin/mfa");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <label className="text-sm font-medium">
        Email
        <input name="email" type="email" required autoComplete="username" className={inputCls} />
      </label>
      <label className="text-sm font-medium">
        Құпиясөз
        <input name="password" type="password" required autoComplete="current-password" className={inputCls} />
      </label>
      {error && <Alert>{error}</Alert>}
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "Тексерілуде…" : "Кіру"}
      </button>
      <Link href="/admin/forgot-password" className="text-sm underline underline-offset-4">
        Құпиясөзді ұмыттыңыз ба?
      </Link>
      <p className="text-xs text-ink-soft">Кейін екі факторлы тексеру (аутентификатор қосымшасының коды) сұралады.</p>
    </form>
  );
}
