export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { MfaForm } from "@/components/admin/mfa-form";
import { AuthCard } from "@/components/admin/ui";
import { createClient } from "@/lib/supabase/server";

export default async function MfaPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/admin/setup");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") redirect("/admin");
  return (
    <AuthCard title="Екі факторлы тексеру">
      <MfaForm hasFactor={aal?.nextLevel === "aal2"} />
    </AuthCard>
  );
}
