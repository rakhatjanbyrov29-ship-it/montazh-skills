/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Адрес проекта Supabase. Пусто — демо-режим. */
  readonly VITE_SUPABASE_URL?: string;
  /** Публичный ключ anon (publishable). Секретный service_role сюда не вписывается. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
