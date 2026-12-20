"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { checkNewPassword, linkError, MIN_PASSWORD_LENGTH } from "@/lib/admin/password-reset";
import { Alert, btnPrimary, inputCls } from "./ui";

type Stage = "loading" | "invalid" | "mfa" | "password" | "done";

/**
 * Хаттағы сілтеме арқылы келген әкімшіге жаңа құпиясөз қою.
 * Supabase клиенті сілтемедегі кодты өзі сессияға айналдырады.
 * 2FA қосулы болса, алдымен аутентификатор коды сұралады — 2FA өшірілмейді.
 */
export function ResetPasswordForm() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("loading");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const sb = createClient();
    (async () => {
      const urlError = linkError(window.location.href);
      const { data } = await sb.auth.getSession();
      if (urlError || !data.session) {
        setStage("invalid");
        return;
      }
      const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
        const { data: factors } = await sb.auth.mfa.listFactors();
        const verified = factors?.totp?.find((f) => f.status === "verified");
        if (verified) {
          setFactorId(verified.id);
          setStage("mfa");
          return;
        }
      }
      setStage("password");
    })();
  }, []);

  async function onMfa(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!factorId) return;
    setPending(true);
    setError(null);
    const code = String(new FormData(e.currentTarget).get("code")).replace(/\s/g, "");
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code });
    setPending(false);
    if (error) {
      setError("Код қате немесе мерзімі өтті. Қосымшадағы жаңа кодты енгізіңіз.");
      return;
    }
    setStage("password");
  }

  async function onPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password"));
    const problem = checkNewPassword(password, String(fd.get("confirm")));
    if (problem) {
      setError(problem);
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await createClient().auth.updateUser({ password });
    setPending(false);
    if (error) {
      const code = (error as { code?: string }).code;
      if (code === "same_password") setError("Жаңа құпиясөз бұрынғысынан өзгеше болуы керек.");
      else if (code === "weak_password") setError("Құпиясөз тым әлсіз. Ұзынырақ етіп, әріп пен сан қосыңыз.");
      else if (code === "insufficient_aal") setError("Алдымен аутентификатор кодын растау керек. Хаттағы сілтемені қайта ашыңыз.");
      else if (code === "session_expired" || error.status === 401) setError("Сілтеменің мерзімі өтті. Жаңа хат сұратыңыз.");
      else setError("Құпиясөз сақталмады. Қайта көріңіз.");
      return;
    }
    setStage("done");
  }

  if (stage === "loading") return <p className="text-sm text-ink-soft">Сілтеме тексерілуде…</p>;

  if (stage === "invalid") {
    return (
      <div className="grid gap-4">
        <Alert>
          Сілтеме жарамсыз немесе мерзімі өтті. Сілтеме бір рет қана жұмыс істейді және оны хат сұралған браузерде ашу керек.
        </Alert>
        <Link href="/admin/forgot-password" className={btnPrimary}>
          Жаңа хат сұрату
        </Link>
      </div>
    );
  }

  if (stage === "done") {
    return (
      <div className="grid gap-4">
        <Alert tone="ok">Құпиясөз өзгертілді.</Alert>
        <button
          type="button"
          className={btnPrimary}
          onClick={() => {
            router.replace("/admin");
            router.refresh();
          }}
        >
          Панельге өту
        </button>
      </div>
    );
  }

  if (stage === "mfa") {
    return (
      <form onSubmit={onMfa} className="grid gap-4">
        <p className="text-sm text-ink-soft">Құпиясөзді өзгерту үшін аутентификатор қосымшасындағы кодты енгізіңіз.</p>
        <label className="text-sm font-medium">
          6 таңбалы код
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required className={inputCls} />
        </label>
        {error && <Alert>{error}</Alert>}
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "Тексерілуде…" : "Растау"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onPassword} className="grid gap-4">
      <label className="text-sm font-medium">
        Жаңа құпиясөз
        <input name="password" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={inputCls} />
      </label>
      <label className="text-sm font-medium">
        Құпиясөзді қайталаңыз
        <input name="confirm" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={inputCls} />
      </label>
      {error && <Alert>{error}</Alert>}
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "Сақталуда…" : "Құпиясөзді сақтау"}
      </button>
    </form>
  );
}
