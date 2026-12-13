import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "none" | "editor" | "admin" | "owner";
export type Staff = {
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>;
  userId: string;
  email: string;
  role: Exclude<Role, "none">;
};

/**
 * Әр админ-бет пен әр server action басында шақырылады.
 * Тексереді: Supabase қосулы, кірген, 2FA (aal2) өткен, рөлі бар.
 * Нақты қорғаныс — деректер базасындағы RLS; бұл тексеріс UI-ды дұрыс бағыттайды.
 */
export async function requireStaff(minRole: Exclude<Role, "none"> = "editor"): Promise<Staff> {
  const supabase = await createClient();
  if (!supabase) redirect("/admin/setup");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") redirect("/admin/mfa");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = (profile?.role ?? "none") as Role;
  if (role === "none") redirect("/admin/no-access");

  const rank: Record<Role, number> = { none: 0, editor: 1, admin: 2, owner: 3 };
  if (rank[role] < rank[minRole]) redirect("/admin?denied=1");

  return { supabase, userId: user.id, email: user.email ?? "", role };
}
