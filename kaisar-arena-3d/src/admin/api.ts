/**
 * Админ-панель: связь с Supabase. Тот же публичный ключ, что у сайта. Все права проверяет сама база
 * (правила RLS и функция is_admin) — без роли admin ни одно изменение не пройдёт, что бы ни прислал браузер.
 * Сессия администратора хранится отдельно от сессии зрителя, чтобы вход в админку не трогал корзину на сайте.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = !!(URL && KEY) && !KEY!.startsWith("sb_secret_");

export const sb: SupabaseClient | null = configured
  ? createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "kaisar-admin-auth" } })
  : null;
const db = () => sb!;

export type Zone = "general" | "main" | "home-fans" | "away-fans";
export const ZONES: { id: Zone; name: string }[] = [
  { id: "main", name: "Центральная трибуна (B)" },
  { id: "general", name: "Трибуна напротив (A)" },
  { id: "home-fans", name: "Фан-сектор «Кайсара» (C)" },
  { id: "away-fans", name: "Гостевой сектор (D)" },
];
export const STATUS: Record<MatchStatus, string> = {
  draft: "Черновик — не виден зрителям",
  on_sale: "В продаже",
  closed: "Продажа закрыта",
  cancelled: "Отменён",
};
export type MatchStatus = "draft" | "on_sale" | "closed" | "cancelled";

export interface Team { id: string; name_ru: string; short: string; color: string }
export interface Match {
  id: string;
  home_team_id: string;
  away_team_id: string;
  kickoff: string;
  competition: "league" | "cup";
  round: string;
  price_factor: number;
  big: boolean;
  status: MatchStatus;
  is_demo: boolean;
}
export interface Ticket {
  id: string;
  match_id: string;
  seat_id: string;
  price: number;
  status: "valid" | "used" | "cancelled";
  created_at: string;
  orders: { code: string; buyer_name: string; buyer_phone: string; buyer_email: string };
}

/** Понятный текст ошибки. */
export function errText(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e);
  if (/Invalid login credentials/i.test(m)) return "Неверная почта или пароль.";
  if (/Email not confirmed/i.test(m)) return "Почта не подтверждена. В Supabase: Authentication → Users → пользователь → Confirm email.";
  if (/row-level security|permission denied|forbidden/i.test(m)) return "Нет прав администратора.";
  if (/Failed to fetch|NetworkError|fetch failed/i.test(m)) return "Нет связи с сервером. Проверьте интернет.";
  if (/Cannot coerce|0 rows|no rows/i.test(m)) return "Изменение не сохранено: нет прав администратора или запись не найдена.";
  if (/check constraint|violates/i.test(m)) return "Значение не подходит: " + m;
  return m;
}
const ok = <T,>(r: { data: T; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data;
};

// ── вход ──
export async function currentEmail(): Promise<string | null> {
  const { data } = await db().auth.getSession();
  return data.session?.user.email ?? null;
}
export async function signIn(email: string, password: string) {
  const { error } = await db().auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export async function signOut() {
  await db().auth.signOut();
}
export async function isAdmin(): Promise<boolean> {
  return ok(await db().rpc("is_admin")) === true;
}

// ── данные ──
export async function loadAll() {
  const [teams, matches, zones, avail] = await Promise.all([
    db().from("teams").select("id,name_ru,short,color").order("is_home_club", { ascending: false }).order("name_ru"),
    db().from("matches").select("id,home_team_id,away_team_id,kickoff,competition,round,price_factor,big,status,is_demo").order("kickoff"),
    db().from("zone_prices").select("zone,base_price"),
    db().rpc("match_availability"),
  ]);
  return {
    teams: ok(teams) as Team[],
    matches: (ok(matches) as Match[]).map((m) => ({ ...m, price_factor: Number(m.price_factor) })),
    zones: Object.fromEntries((ok(zones) as { zone: Zone; base_price: number }[]).map((z) => [z.zone, z.base_price])) as Record<Zone, number>,
    taken: new Map((ok(avail) as { match_id: string; taken: number }[]).map((a) => [a.match_id, a.taken])),
  };
}

export async function saveZonePrices(prices: Record<Zone, number>) {
  for (const z of ZONES) ok(await db().from("zone_prices").update({ base_price: prices[z.id] }).eq("zone", z.id).select("zone").single());
}

export async function saveMatch(id: string, patch: Partial<Match>) {
  ok(await db().from("matches").update(patch).eq("id", id).select("id").single());
}
export async function createMatch(m: Omit<Match, "id" | "is_demo">) {
  ok(await db().from("matches").insert({ ...m, is_demo: false }).select("id").single());
}

export async function loadOverrides(matchId: string) {
  return ok(await db().from("price_overrides").select("sector_id,price").eq("match_id", matchId).order("sector_id")) as { sector_id: string; price: number }[];
}
export async function setOverride(matchId: string, sectorId: string, price: number) {
  ok(await db().from("price_overrides").upsert({ match_id: matchId, sector_id: sectorId, price }).select("sector_id").single());
}
export async function removeOverride(matchId: string, sectorId: string) {
  ok(await db().from("price_overrides").delete().eq("match_id", matchId).eq("sector_id", sectorId));
}
/** Цена конкретного места — та же формула, по которой продаёт сервер. */
export async function seatPrice(matchId: string, seatId: string): Promise<number | null> {
  return ok(await db().rpc("seat_price", { p_match: matchId, p_seat: seatId })) as number | null;
}

export async function loadTickets(filter: { matchId?: string; code?: string }): Promise<Ticket[]> {
  let q = db()
    .from("tickets")
    .select("id,match_id,seat_id,price,status,created_at,orders!inner(code,buyer_name,buyer_phone,buyer_email)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (filter.matchId) q = q.eq("match_id", filter.matchId);
  if (filter.code) q = q.ilike("orders.code", `%${filter.code.replace(/[%_]/g, "")}%`);
  return ok(await q) as unknown as Ticket[];
}
export async function cancelTicket(id: string) {
  ok(await db().rpc("admin_cancel_ticket", { p_ticket: id }));
}

// ── время матча: всё по Кызылорде (UTC+5) ──
export function toLocalInput(iso: string) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600e3);
  return d.toISOString().slice(0, 16);
}
export const fromLocalInput = (v: string) => `${v}:00+05:00`;
export function fmtKickoff(iso: string) {
  const [d, t] = toLocalInput(iso).split("T");
  const [y, m, day] = d.split("-");
  return `${day}.${m}.${y}, ${t}`;
}
