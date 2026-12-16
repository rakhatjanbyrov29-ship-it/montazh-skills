/**
 * Источник спортивных данных. Сейчас — ручной ввод через админ-панель (таблицы Supabase).
 * Чтобы подключить официальный спортивный API, достаточно написать ещё один SportsProvider
 * (см. docs/SPORTS-API.md): страница матч-центра работает только через этот интерфейс.
 *
 * Экономия Supabase:
 *  - страница делает ОДИН запрос sports_snapshot при открытии;
 *  - во время LIVE-матча раз в 15 с — fixture_live(id, версия): если ничего не изменилось, ответ пустой;
 *  - метка sports_rev (одно число) — раз в 60 с, только если идёт какой-то матч;
 *  - во фоновой вкладке опрос останавливается; минуту считает браузер.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FixtureDetail, Snapshot } from "./types";

export interface SportsProvider {
  readonly name: string;
  snapshot(): Promise<Snapshot>;
  /** null — данных у матча не изменилось с версии `version`. */
  fixture(id: string, version: number): Promise<FixtureDetail | null>;
  /** Метка последнего изменения матчей (растёт при любом изменении). */
  revision(): Promise<number>;
}

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const sportsConfigured = !!(URL && KEY) && !KEY!.startsWith("sb_secret_");

let clientP: Promise<SupabaseClient> | null = null;
/** Публичный клиент только для чтения: без входа и без сохранения сессии. */
export const publicClient = () =>
  (clientP ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(URL!, KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }),
  ));

const ok = <T,>(r: { data: T; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data;
};

export const manualProvider: SportsProvider = {
  name: "manual",
  async snapshot() {
    const db = await publicClient();
    return ok(await db.rpc("sports_snapshot")) as Snapshot;
  },
  async fixture(id, version) {
    const db = await publicClient();
    return ok(await db.rpc("fixture_live", { p_id: id, p_version: version })) as FixtureDetail | null;
  },
  async revision() {
    const db = await publicClient();
    return Number(ok(await db.rpc("sports_rev")));
  },
};

/** Пустые данные: база не подключена или в ней ещё нет шестого SQL-файла. Ничего не выдумываем. */
export const emptySnapshot: Snapshot = { tournaments: [], tteams: [], teams: [], fixtures: [], adjust: [], rev: 0 };
