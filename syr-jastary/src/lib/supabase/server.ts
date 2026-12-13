import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "./env";

/** Пайдаланушы сессиясымен жұмыс істейтін клиент (админ-панель, server actions). */
export async function createClient() {
  if (!isSupabaseConfigured) return null;
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Component ішінен шақырылса, cookie жазылмайды — proxy.ts сессияны жаңартады.
        }
      },
    },
  });
}

/** Жария мазмұнды оқитын клиент: cookie қолданбайды, сондықтан беттерді кэштеуге болады. */
export function createPublicClient() {
  if (!isSupabaseConfigured) return null;
  return createPlainClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
