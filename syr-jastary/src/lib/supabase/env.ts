export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** Supabase кілттері орнатылған ба. Жоқ болса, сайт статикалық мазмұнмен жұмыс істейді. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
