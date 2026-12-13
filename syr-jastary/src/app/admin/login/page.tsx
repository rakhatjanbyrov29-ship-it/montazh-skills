export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { AuthCard } from "@/components/admin/ui";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function LoginPage() {
  if (!isSupabaseConfigured) redirect("/admin/setup");
  return (
    <AuthCard title="Кіру">
      <LoginForm />
    </AuthCard>
  );
}
