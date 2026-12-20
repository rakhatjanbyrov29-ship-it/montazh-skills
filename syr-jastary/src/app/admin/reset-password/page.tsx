export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResetPasswordForm } from "@/components/admin/reset-password-form";
import { AuthCard } from "@/components/admin/ui";
import { isSupabaseConfigured } from "@/lib/supabase/env";

// Сілтемедегі бір реттік кодтың басқа сайттарға кетпеуі үшін
export const metadata: Metadata = { referrer: "no-referrer" };

export default function ResetPasswordPage() {
  if (!isSupabaseConfigured) redirect("/admin/setup");
  return (
    <AuthCard title="Жаңа құпиясөз">
      <ResetPasswordForm />
    </AuthCard>
  );
}
