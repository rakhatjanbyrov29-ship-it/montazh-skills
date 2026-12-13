"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, btnPrimary, inputCls } from "./ui";

/**
 * TOTP 2FA. Factor жоқ болса — QR-кодпен тіркеу (Google Authenticator, Microsoft Authenticator т.б.),
 * бар болса — кодты сұрап, сессияны aal2 деңгейіне көтеру.
 */
export function MfaForm({ hasFactor }: { hasFactor: boolean }) {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const sb = createClient();
    (async () => {
      const { data } = await sb.auth.mfa.listFactors();
      const verified = data?.totp?.find((f) => f.status === "verified");
      if (verified) {
        setFactorId(verified.id);
        return;
      }
      if (hasFactor) return;
      // Бұрынғы аяқталмаған тіркеулерді тазалау
      for (const f of data?.all ?? []) if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data: en, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `syr-jastary-${Date.now()}` });
      if (error || !en) {
        setError("2FA тіркеу басталмады. Supabase-те MFA қосулы екенін тексеріңіз.");
        return;
      }
      setFactorId(en.id);
      setQr(en.totp.qr_code);
      setSecret(en.totp.secret);
    })();
  }, [hasFactor]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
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
    router.replace("/admin");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      {qr && (
        <div className="grid gap-3 text-sm">
          <p>Аутентификатор қосымшасымен (Google Authenticator, Microsoft Authenticator) QR-кодты сканерлеңіз:</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="2FA тіркеу QR-коды" width={180} height={180} className="rounded-lg bg-white p-2" />
          {secret && (
            <p className="break-all text-ink-soft">
              Қолмен енгізу кілті: <code>{secret}</code>
            </p>
          )}
        </div>
      )}
      <label className="text-sm font-medium">
        6 таңбалы код
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required className={inputCls} />
      </label>
      {error && <Alert>{error}</Alert>}
      <button type="submit" disabled={pending || !factorId} className={btnPrimary}>
        {pending ? "Тексерілуде…" : "Растау"}
      </button>
    </form>
  );
}
