/**
 * Связь с Supabase (этап 3). Включается, только если заданы VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY
 * (публичный ключ — его можно показывать в браузере; секретный service_role-ключ здесь НЕ используется никогда).
 * Без них сайт работает в прежнем демо-режиме.
 *
 * Что делает:
 *  - загружает матчи, команды и цены из базы;
 *  - держит карту занятых мест выбранного матча и обновляет её в реальном времени у всех зрителей;
 *  - бронирует места на сервере на 10 минут, снимает бронь, оформляет тестовую оплату (без денег);
 *  - восстанавливает корзину и билеты после перезагрузки страницы.
 */
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { DemoMatch, Team } from "../tickets/data";

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
/** Защита от ошибки: если в сайт по ошибке вписали секретный ключ service_role — не подключаемся вовсе. */
function isServiceKey(k: string) {
  if (k.startsWith("sb_secret_")) return true;
  try {
    return JSON.parse(atob(k.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role";
  } catch {
    return false;
  }
}
const SECRET_LEAK = !!KEY && isServiceKey(KEY);
if (SECRET_LEAK) console.error("VITE_SUPABASE_ANON_KEY содержит секретный ключ service_role. Supabase отключён — замените на публичный ключ anon.");
export const remoteEnabled = !!(URL && KEY) && !SECRET_LEAK;

export interface Lock {
  status: "held" | "sold" | "blocked";
  expiresAt: number | null;
}
export interface RemoteHold {
  matchId: string;
  seatId: string;
  price: number;
  expiresAt: number;
}
export interface RemoteTicket {
  orderId: string;
  code: string;
  createdAt: number;
  buyer: { name: string; phone: string; email: string };
  total: number;
  matchId: string;
  seatId: string;
  price: number;
  qr: string;
  /** номер билета T-XXXXXXXXXX (после четвёртого SQL-файла) */
  ticketCode?: string;
  status: "valid" | "used";
}
export interface Catalog {
  matches: DemoMatch[];
  zoneBase: Record<string, number>;
  overrides: Map<string, number>; // `${matchId}|${sectorId}` -> цена
  sectorBase: Map<string, number>; // sectorId -> постоянная базовая цена
  taken: Map<string, number>; // matchId -> занято мест
}

/** Ошибки сервера, понятные интерфейсу. */
export type RemoteError = "taken" | "limit" | "busy" | "expired" | "closed" | "auth" | "network";
export function toRemoteError(e: unknown): RemoteError {
  const msg = String((e as { message?: string })?.message ?? e);
  if (/seat_taken/.test(msg)) return "taken";
  if (/rate_limited/.test(msg)) return "busy";
  if (/limit/.test(msg)) return "limit";
  if (/hold_expired/.test(msg)) return "expired";
  if (/sales_closed/.test(msg)) return "closed";
  if (/auth_required|anonymous|signups? not allowed|JWT/i.test(msg)) return "auth";
  return "network";
}

let clientP: Promise<SupabaseClient> | null = null;
function client() {
  if (!remoteEnabled) throw new Error("Supabase не настроен");
  return (clientP ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true } }),
  ));
}

/** Общий клиент Supabase сайта (кабинет болельщика и голосование используют ту же сессию). */
export const getClient = () => client();

/** Сессия зрителя. Без регистрации — анонимный вход (его нужно включить в Supabase Auth). */
let sessionP: Promise<string> | null = null;
export function ensureSession(): Promise<string> {
  return (sessionP ??= (async () => {
    const sb = await client();
    const { data } = await sb.auth.getSession();
    if (data.session) return data.session.user.id;
    const { data: anon, error } = await sb.auth.signInAnonymously();
    if (error || !anon.user) throw error ?? new Error("auth_required");
    return anon.user.id;
  })().catch((e) => {
    sessionP = null;
    throw e;
  }));
}
async function hasSession() {
  const sb = await client();
  return !!(await sb.auth.getSession()).data.session;
}

// ── каталог: матчи, команды, цены ──

interface TeamRow { id: string; name_kk: string; name_ru: string; name_en: string; short: string; color: string; ink: string }
interface MatchRow { id: string; home_team_id: string; away_team_id: string; kickoff: string; competition: "league" | "cup"; round: string; price_factor: number; big: boolean; status: string }

/** Дата и время матча по Кызылорде (UTC+5). */
function localKickoff(iso: string): { date: [number, number, number]; time: string } {
  const d = new Date(new Date(iso).getTime() + 5 * 3600 * 1000);
  return { date: [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()], time: `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}` };
}

interface CatalogRows {
  teams: TeamRow[];
  matches: MatchRow[];
  zones: { zone: string; base_price: number }[];
  overrides: { match_id: string; sector_id: string; price: number }[];
  sectors: { sector_id: string; base_price: number }[];
  avail: { match_id: string; taken: number }[];
}
/** Пятый SQL-файл ещё не выполнен — функции нет (PostgREST отвечает PGRST202 / 404). */
const missingFn = (e: { code?: string; message?: string } | null) => !!e && (e.code === "PGRST202" || /could not find the function/i.test(e.message ?? ""));

/** Каталог одним запросом (пятый SQL-файл); без него — шесть запросов, как раньше. */
async function catalogRows(sb: SupabaseClient): Promise<CatalogRows> {
  const one = await sb.rpc("public_catalog");
  if (!one.error) return one.data as CatalogRows;
  if (!missingFn(one.error)) throw one.error;
  const [teams, matches, zones, over, avail, sectorPrices] = await Promise.all([
    sb.from("teams").select("id,name_kk,name_ru,name_en,short,color,ink"),
    sb.from("matches").select("id,home_team_id,away_team_id,kickoff,competition,round,price_factor,big,status").in("status", ["on_sale", "closed"]).gt("kickoff", new Date().toISOString()).order("kickoff"),
    sb.from("zone_prices").select("zone,base_price"),
    sb.from("price_overrides").select("match_id,sector_id,price"),
    sb.rpc("match_availability"),
    sb.from("sector_prices").select("sector_id,base_price"),
  ]);
  for (const r of [teams, matches, zones, over, avail]) if (r.error) throw r.error;
  return {
    teams: teams.data as TeamRow[],
    matches: matches.data as MatchRow[],
    zones: zones.data as CatalogRows["zones"],
    overrides: over.data as CatalogRows["overrides"],
    // таблица sector_prices появляется после третьего SQL-файла; без неё — цены по зонам, как раньше
    sectors: sectorPrices.error ? [] : (sectorPrices.data as CatalogRows["sectors"]),
    avail: avail.data as CatalogRows["avail"],
  };
}

export async function loadCatalog(): Promise<Catalog> {
  const sb = await client();
  const rows = await catalogRows(sb);
  const team = new Map<string, Team>(
    rows.teams.map((t) => [t.id, { id: t.id, name: { kk: t.name_kk, ru: t.name_ru, en: t.name_en }, short: t.short, color: t.color, ink: t.ink }]),
  );
  const list: DemoMatch[] = rows.matches
    .filter((m) => team.has(m.home_team_id) && team.has(m.away_team_id))
    .map((m) => ({
      id: m.id,
      home: team.get(m.home_team_id)!,
      away: team.get(m.away_team_id)!,
      ...localKickoff(m.kickoff),
      competition: m.competition,
      round: m.round === "qf" ? "qf" : Number(m.round) || 1,
      priceFactor: Number(m.price_factor),
      demand: 0,
      big: m.big,
      closed: m.status !== "on_sale",
    }));
  // логотипы, заменённые в админ-панели, — только для соперников из списка матчей
  const ids = [...new Set(list.flatMap((m) => [m.home.id, m.away.id]))].filter((id) => id !== "kaisar");
  if (ids.length) {
    const r = await sb.from("teams").select("id,logo_url").in("id", ids).not("logo_url", "is", null);
    if (!r.error) for (const row of r.data as { id: string; logo_url: string }[]) { const t = team.get(row.id); if (t) t.logo = row.logo_url; }
  }
  return {
    matches: list,
    zoneBase: Object.fromEntries(rows.zones.map((z) => [z.zone, z.base_price])),
    overrides: new Map(rows.overrides.map((o) => [`${o.match_id}|${o.sector_id}`, o.price])),
    sectorBase: new Map(rows.sectors.map((p) => [p.sector_id, p.base_price])),
    taken: new Map(rows.avail.map((a) => [a.match_id, a.taken])),
  };
}

// ── занятость мест + реальное время ──

const toMs = (s: string | null) => (s ? new Date(s).getTime() : null);

/** Все занятые места матча. База отдаёт не больше 1000 строк за раз — читаем страницами. */
export async function loadLocks(matchId: string): Promise<Map<string, Lock>> {
  const sb = await client();
  const out = new Map<string, Lock>();
  // пятый SQL-файл: вся карта одним компактным ответом
  const one = await sb.rpc("seat_map", { p_match: matchId });
  if (!one.error) {
    const m = one.data as { sold: string[]; blocked: string[]; held: Record<string, string> };
    for (const id of m.sold) out.set(id, { status: "sold", expiresAt: null });
    for (const id of m.blocked) out.set(id, { status: "blocked", expiresAt: null });
    for (const [id, exp] of Object.entries(m.held)) out.set(id, { status: "held", expiresAt: toMs(exp) });
    return out;
  }
  if (!missingFn(one.error)) throw one.error;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("seat_locks").select("seat_id,status,expires_at").eq("match_id", matchId).order("seat_id").range(from, from + 999);
    if (error) throw error;
    for (const r of data as { seat_id: string; status: Lock["status"]; expires_at: string | null }[]) out.set(r.seat_id, { status: r.status, expiresAt: toMs(r.expires_at) });
    if (data.length < 1000) return out;
  }
}

let channel: RealtimeChannel | null = null;
/**
 * Подписка на изменения мест у всех зрителей. В событиях только номер матча, место, статус и время —
 * никаких данных о людях. onDrop — сигнал, что связь прерывалась и карту мест надо перечитать.
 */
export async function watchLocks(onChange: (matchId: string, seatId: string, lock: Lock | null) => void, onDrop: () => void) {
  const sb = await client();
  if (channel) await sb.removeChannel(channel);
  let joined = false;
  channel = sb
    .channel("seat-locks")
    .on("postgres_changes", { event: "*", schema: "public", table: "seat_locks" }, (p) => {
      if (p.eventType === "DELETE") {
        const o = p.old as { match_id?: string; seat_id?: string };
        if (o.match_id && o.seat_id) onChange(o.match_id, o.seat_id, null);
      } else {
        const n = p.new as { match_id: string; seat_id: string; status: Lock["status"]; expires_at: string | null };
        onChange(n.match_id, n.seat_id, { status: n.status, expiresAt: toMs(n.expires_at) });
      }
    })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        if (joined) onDrop(); // переподключились — могли пропустить события
        joined = true;
      }
    });
}

// ── действия зрителя ──

export async function hold(matchId: string, seatIds: string[]): Promise<RemoteHold[]> {
  await ensureSession();
  const sb = await client();
  const { data, error } = await sb.rpc("hold_seats", { p_match: matchId, p_seats: seatIds });
  if (error) throw error;
  return (data as { seat_id: string; price: number; expires_at: string }[]).map((r) => ({ matchId, seatId: r.seat_id, price: r.price, expiresAt: toMs(r.expires_at)! }));
}

export async function release(matchId?: string, seatIds?: string[]) {
  if (!(await hasSession())) return;
  const sb = await client();
  const { error } = await sb.rpc("release_seats", { p_match: matchId ?? null, p_seats: seatIds ?? null });
  if (error) throw error;
}

export async function myHolds(): Promise<RemoteHold[]> {
  if (!(await hasSession())) return [];
  const sb = await client();
  const { data, error } = await sb.rpc("my_holds");
  if (error) throw error;
  return (data as { match_id: string; seat_id: string; price: number; expires_at: string }[]).map((r) => ({ matchId: r.match_id, seatId: r.seat_id, price: r.price, expiresAt: toMs(r.expires_at)! }));
}

export async function checkout(buyer: { name: string; phone: string; email: string }): Promise<string> {
  await ensureSession();
  const sb = await client();
  const { data, error } = await sb.rpc("checkout_test", { p_name: buyer.name, p_phone: buyer.phone, p_email: buyer.email });
  // база без четвёртого SQL-файла ещё требует email — просим его ввести, бронь при этом сохраняется
  if (error && !buyer.email && /buyer_email/.test(error.message)) throw new Error("email_required");
  if (error) throw error;
  return (data as { order_id: string }[])[0].order_id;
}

interface TicketRow {
  code?: string;
  status: "valid" | "used";
  match_id: string;
  seat_id: string;
  price: number;
  qr_token: string;
  orders: { id: string; code: string; created_at: string; buyer_name: string; buyer_phone: string; buyer_email: string | null; total: number };
}
/** Мои билеты (только свои — это гарантирует RLS на сервере). */
export async function myTickets(): Promise<RemoteTicket[]> {
  if (!(await hasSession())) return [];
  const sb = await client();
  const query = (cols: string) =>
    sb
      .from("tickets")
      .select(cols + "match_id,seat_id,price,qr_token,status,orders!inner(id,code,created_at,buyer_name,buyer_phone,buyer_email,total)")
      .in("status", ["valid", "used"])
      .order("created_at", { ascending: false });
  let { data, error } = await query("code,");
  // база без четвёртого SQL-файла: номеров билетов ещё нет
  if (error && /code/.test(error.message)) ({ data, error } = await query(""));
  if (error) throw error;
  return (data as unknown as TicketRow[]).map((r) => ({
    orderId: r.orders.id,
    code: r.orders.code,
    createdAt: new Date(r.orders.created_at).getTime(),
    buyer: { name: r.orders.buyer_name, phone: r.orders.buyer_phone, email: r.orders.buyer_email ?? "" },
    total: r.orders.total,
    matchId: r.match_id,
    seatId: r.seat_id,
    price: r.price,
    qr: r.qr_token,
    ticketCode: r.code,
    status: r.status,
  }));
}
