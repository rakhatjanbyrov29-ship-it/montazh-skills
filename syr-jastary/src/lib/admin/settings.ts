import "server-only";
import type { Staff } from "./auth";

export async function readSetting(staff: Staff, key: string): Promise<Record<string, unknown>> {
  const { data } = await staff.supabase.from("site_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as Record<string, unknown>) ?? {};
}
