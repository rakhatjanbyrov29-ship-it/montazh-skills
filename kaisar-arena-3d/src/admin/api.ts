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
  if (/row-level security|permission denied|forbidden/i.test(m)) return "Нет прав на это действие.";
  if (/Failed to fetch|NetworkError|fetch failed/i.test(m)) return "Нет связи с сервером. Проверьте интернет.";
  if (/Cannot coerce|0 rows|no rows/i.test(m)) return "Изменение не сохранено: нет прав администратора или запись не найдена.";
  if (/foreign key|23503|still referenced/i.test(m)) return "Нельзя удалить: команда участвует в матчах. Сначала удалите или измените эти матчи.";
  if (/duplicate key|23505/i.test(m)) return "Такая запись уже есть (совпадает код).";
  if (/does not exist|could not find|schema cache/i.test(m) && /media_templates|media_assets/i.test(m))
    return "В базе нет таблиц медиа-центра. Выполните девятый SQL-файл (20261222000100_stage8_media.sql).";
  if (/does not exist|could not find|schema cache/i.test(m) && /polls|poll_|fan_claim|my_attendance|my_ticket_matches/i.test(m))
    return "В базе нет таблиц голосований и кабинета болельщика. Выполните восьмой SQL-файл (20261221000100_stage7_fan.sql).";
  if (/does not exist|could not find|schema cache/i.test(m) && /fixture|tournament|standing_adjustments|first_en|pos_code|other_pos|is_editor|sports_/i.test(m))
    return "В базе нет таблиц матч-центра. Выполните шестой SQL-файл (20261219000100_stage6_sports.sql).";
  if (/admin_attendance|admin_scan_timeline|admin_staff|admin_set_role_by_email|ticket_scans|payments|tickets_1\.code|column tickets\.code/i.test(m)) return "В базе нет функций электронных билетов. Выполните четвёртый SQL-файл (20261217000100_stage4_tickets.sql).";
  if (/admin_close_seats|admin_seat_stats|sector_prices|logo_url|Could not find the function/i.test(m)) return "В базе нет функций админ-панели. Выполните третий SQL-файл (20261216000100_stage3_admin.sql).";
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

// ── команды ──
export interface TeamFull { id: string; name_kk: string; name_ru: string; name_en: string; short: string; color: string; ink: string; is_home_club: boolean; logo_url: string | null }
export async function loadTeams(): Promise<TeamFull[]> {
  return ok(await db().from("teams").select("id,name_kk,name_ru,name_en,short,color,ink,is_home_club,logo_url").order("is_home_club", { ascending: false }).order("name_ru")) as TeamFull[];
}
export async function saveTeam(t: TeamFull, isNew: boolean) {
  if (isNew) ok(await db().from("teams").insert(t).select("id").single());
  else {
    const { id, ...rest } = t;
    ok(await db().from("teams").update(rest).eq("id", id).select("id").single());
  }
}
export async function deleteTeam(id: string) {
  ok(await db().from("teams").delete().eq("id", id).select("id").single());
}
/** Код команды из английского названия: 'Shakhter Karagandy' → 'shakhter-karagandy'. */
export const teamSlug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

// ── игроки ──
export type Position = "GK" | "DF" | "MF" | "FW";
export const POSITIONS: Record<Position, string> = { GK: "Вратарь", DF: "Защитник", MF: "Полузащитник", FW: "Нападающий" };
export interface Player { id?: string; team_id: string; full_name: string; shirt_number: number | null; position: Position; photo_url: string | null; active: boolean }
export async function loadPlayers(teamId: string): Promise<Player[]> {
  return ok(await db().from("players").select("id,team_id,full_name,shirt_number,position,photo_url,active").eq("team_id", teamId).order("shirt_number", { nullsFirst: false })) as Player[];
}
export async function savePlayer(p: Player) {
  if (p.id) {
    const { id, ...rest } = p;
    ok(await db().from("players").update(rest).eq("id", id).select("id").single());
  } else ok(await db().from("players").insert(p).select("id").single());
}
export async function deletePlayer(id: string) {
  ok(await db().from("players").delete().eq("id", id).select("id").single());
}

// ── постоянные цены секторов ──
export async function loadSectorPrices(): Promise<Record<string, number>> {
  const rows = ok(await db().from("sector_prices").select("sector_id,base_price")) as { sector_id: string; base_price: number }[];
  return Object.fromEntries(rows.map((r) => [r.sector_id, r.base_price]));
}
export async function setSectorPrice(sectorId: string, price: number | null) {
  if (price === null) ok(await db().from("sector_prices").delete().eq("sector_id", sectorId));
  else ok(await db().from("sector_prices").upsert({ sector_id: sectorId, base_price: price, updated_at: new Date().toISOString() }).select("sector_id").single());
}

// ── места ──
export interface SectorStat { sector_id: string; total: number; press: number; free: number; held: number; sold: number; blocked: number }
export async function seatStats(matchId: string): Promise<SectorStat[]> {
  return ok(await db().rpc("admin_seat_stats", { p_match: matchId })) as SectorStat[];
}
export interface SeatLock { status: "held" | "sold" | "blocked"; expires_at: string | null }
/** Занятость мест одного сектора на матч (до 760 мест — одним запросом). */
export async function sectorLocks(matchId: string, sectorId: string): Promise<Map<string, SeatLock>> {
  const rows = ok(await db().from("seat_locks").select("seat_id,status,expires_at").eq("match_id", matchId).like("seat_id", `${sectorId}-%`).limit(1000)) as ({ seat_id: string } & SeatLock)[];
  return new Map(rows.map((r) => [r.seat_id, { status: r.status, expires_at: r.expires_at }]));
}
/** Закрыть или открыть места. matchIds = null — все будущие матчи. */
export async function closeSeats(o: { matchIds: string[] | null; sector: string | null; rows?: number[] | null; seats?: number[] | null; close: boolean }): Promise<number> {
  return ok(await db().rpc("admin_close_seats", { p_matches: o.matchIds, p_sector: o.sector, p_rows: o.rows ?? null, p_seats: o.seats ?? null, p_close: o.close })) as number;
}
export async function ticketForSeat(matchId: string, seatId: string): Promise<Ticket | null> {
  const r = ok(await db().from("tickets").select("id,match_id,seat_id,price,status,created_at,orders!inner(code,buyer_name,buyer_phone,buyer_email)").eq("match_id", matchId).eq("seat_id", seatId).eq("status", "valid").limit(1)) as unknown as Ticket[];
  return r[0] ?? null;
}

/** Уменьшает картинку в браузере и возвращает data:image/… для хранения в базе. */
export function shrinkImage(file: File, max: number, type: "image/png" | "image/jpeg" | "image/webp"): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file.type)) return reject(new Error("Нужен файл картинки (PNG, JPG, WebP)."));
    const url = globalThis.URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      globalThis.URL.revokeObjectURL(url);
      let out = c.toDataURL(type, 0.85);
      if (!out.startsWith("data:" + type)) out = c.toDataURL("image/png");
      if (out.length > 380000) out = c.toDataURL("image/jpeg", 0.7);
      if (out.length > 380000) return reject(new Error("Картинка слишком большая даже после сжатия."));
      resolve(out);
    };
    img.onerror = () => {
      globalThis.URL.revokeObjectURL(url);
      reject(new Error("Не удалось открыть картинку."));
    };
    img.src = url;
  });
}

// ── заказы, посещаемость, сотрудники (четвёртый SQL-файл) ──
export interface OrderRow {
  id: string;
  code: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string | null;
  total: number;
  status: "pending" | "paid_test" | "paid" | "cancelled" | "refunded";
  created_at: string;
  tickets: { code: string; match_id: string; seat_id: string; price: number; status: "valid" | "used" | "cancelled"; used_at: string | null }[];
  payments: { provider: string; amount: number; status: string; provider_ref: string | null; created_at: string }[];
}
export async function loadOrders(f: { q?: string; matchId?: string; status?: string }): Promise<OrderRow[]> {
  const byTicket = /^T-/i.test(f.q ?? "");
  let q = db()
    .from("orders")
    .select(
      `id,code,buyer_name,buyer_phone,buyer_email,total,status,created_at,tickets${byTicket || f.matchId ? "!inner" : ""}(code,match_id,seat_id,price,status,used_at),payments(provider,amount,status,provider_ref,created_at)`,
    )
    .order("created_at", { ascending: false })
    .limit(50);
  const s = (f.q ?? "").trim().replace(/[%_,()]/g, "");
  if (s) {
    if (byTicket) q = q.ilike("tickets.code", `%${s}%`);
    else q = q.or(`code.ilike.%${s}%,buyer_phone.ilike.%${s}%,buyer_name.ilike.%${s}%`);
  }
  if (f.matchId) q = q.eq("tickets.match_id", f.matchId);
  if (f.status) q = q.eq("status", f.status);
  return ok(await q) as unknown as OrderRow[];
}
export interface StandRow { stand: string; sold: number; entered: number; revenue: number }
export async function attendance(matchId: string): Promise<StandRow[]> {
  return (ok(await db().rpc("admin_attendance", { p_match: matchId })) as StandRow[]).map((r) => ({ ...r, revenue: Number(r.revenue) }));
}
export async function scanTimeline(matchId: string): Promise<{ slot: string; ok: number; rejected: number }[]> {
  return ok(await db().rpc("admin_scan_timeline", { p_match: matchId })) as { slot: string; ok: number; rejected: number }[];
}
export interface ScanRow { id: number; result: string; created_at: string; tickets: { code: string; seat_id: string } | null }
export async function recentScans(matchId: string): Promise<ScanRow[]> {
  return ok(
    await db().from("ticket_scans").select("id,result,created_at,tickets(code,seat_id)").eq("match_id", matchId).order("created_at", { ascending: false }).limit(30),
  ) as unknown as ScanRow[];
}
export async function staff(): Promise<{ user_id: string; email: string; role: "admin" | "controller" | "editor" }[]> {
  return ok(await db().rpc("admin_staff")) as { user_id: string; email: string; role: "admin" | "controller" | "editor" }[];
}
export async function setRoleByEmail(email: string, role: "fan" | "controller" | "editor"): Promise<boolean> {
  return ok(await db().rpc("admin_set_role_by_email", { p_email: email, p_role: role })) === true;
}
