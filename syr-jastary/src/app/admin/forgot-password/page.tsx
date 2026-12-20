export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/admin/forgot-password-form";
import { AuthCard } from "@/components/admin/ui";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function ForgotPasswordPage() {
  if (!isSupabaseConfigured) redirect("/admin/setup");
  return (
    <AuthCard title="Құпиясөзді қалпына келтіру">
      <ForgotPasswordForm />
    </AuthCard>
  );
}
