/**
 * Кабинет болельщика: вход, регистрация, билеты, история посещений, привязка билетов.
 * Сессия общая с 3D-сайтом (тот же клиент Supabase), поэтому покупка и кабинет видят одни билеты.
 * Права проверяет база (RLS и функции): болельщик видит только свои билеты и свой профиль.
 */
import type { Session } from "@supabase/supabase-js";
import { getClient, myTickets, remoteEnabled, type RemoteTicket } from "../services/remote";

export { remoteEnabled };
export type { RemoteTicket };

const CLAIM = "kaisar-claim";

export const isAnon = (s: Session | null) => !!s && (s.user.is_anonymous === true || !s.user.email);

export async function currentSession(): Promise<Session | null> {
  const sb = await getClient();
  return (await sb.auth.getSession()).data.session;
}

export async function onAuth(cb: (event: string, s: Session | null) => void) {
  const sb = await getClient();
  return sb.auth.onAuthStateChange((e, s) => cb(e, s)).data.subscription;
}

/** Анонимная сессия с покупками: запомнить одноразовый ключ, чтобы после входа перенести билеты. */
async function prepareClaim() {
  const s = await currentSession();
  if (!isAnon(s)) return;
  const sb = await getClient();
  const { data } = await sb.rpc("fan_claim_start");
  if (typeof data === "string" && data) {
    try {
      localStorage.setItem(CLAIM, JSON.stringify({ t: data, until: Date.now() + 23 * 3600 * 1000 }));
    } catch {
      /* приватный режим */
    }
  }
}

/** После входа: перенести билеты, купленные на этом устройстве без регистрации. Возвращает число билетов. */
export async function finishClaim(): Promise<number> {
  let saved: { t: string; until: number } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(CLAIM) || "null");
  } catch {
    saved = null;
  }
  if (!saved) return 0;
  const s = await currentSession();
  if (!s || isAnon(s)) return 0;
  localStorage.removeItem(CLAIM);
  if (saved.until < Date.now()) return 0;
  const sb = await getClient();
  const { data, error } = await sb.rpc("fan_claim_device", { p_token: saved.t });
  if (error) return 0;
  return Number(data) || 0;
}

export type AuthErr = "login" | "confirm" | "exists" | "weak" | "rate" | "net";
function authErr(e: { message?: string; status?: number; code?: string } | null): AuthErr {
  const m = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (/invalid.*credentials|invalid login/i.test(m)) return "login";
  if (/not.?confirmed/i.test(m)) return "confirm";
  if (/already.*(registered|exists)|user_already_exists/i.test(m)) return "exists";
  if (/password/i.test(m)) return "weak";
  if (/rate|too many|over_.*limit/i.test(m) || e?.status === 429) return "rate";
  return "net";
}

export async function signIn(email: string, password: string): Promise<AuthErr | null> {
  await prepareClaim().catch(() => undefined);
  const sb = await getClient();
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  return error ? authErr(error) : null;
}

/** Регистрация. "mail" — нужно подтвердить почту (так настроен Supabase Auth). */
export async function signUp(email: string, password: string, name: string): Promise<AuthErr | "mail" | null> {
  await prepareClaim().catch(() => undefined);
  const sb = await getClient();
  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { full_name: name.trim().slice(0, 120) }, emailRedirectTo: `${location.origin}/fan` },
  });
  if (error) return authErr(error);
  // Supabase не раскрывает, занята ли почта: в этом случае приходит пользователь без способов входа
  if (data.user && data.user.identities && data.user.identities.length === 0) return "exists";
  return data.session ? null : "mail";
}

export async function sendReset(email: string): Promise<AuthErr | null> {
  const sb = await getClient();
  const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/fan` });
  return error ? authErr(error) : null;
}

export async function setPassword(password: string): Promise<AuthErr | null> {
  const sb = await getClient();
  const { error } = await sb.auth.updateUser({ password });
  return error ? authErr(error) : null;
}

export async function signOut() {
  const sb = await getClient();
  await sb.auth.signOut();
}

/** Сколько билетов куплено в текущей (анонимной) сессии — для подсказки «войдите, и они привяжутся». */
export async function deviceTicketCount(): Promise<number> {
  const s = await currentSession();
  if (!isAnon(s)) return 0;
  return (await myTickets()).length;
}

export { myTickets };

export interface MatchRow { id: string; home_team_id: string; away_team_id: string; kickoff: string; competition: "league" | "cup"; round: string; status: string }
export interface TeamRow { id: string; name_kk: string; name_ru: string; name_en: string; short: string; color: string; ink: string; is_home_club: boolean; logo_url: string | null }
export interface Visit { ticket_id: string; ticket_code: string; match_id: string; kickoff: string; home_team_id: string; away_team_id: string; competition: string; round: string; seat_id: string; entered_at: string }

export async function ticketMatches(): Promise<MatchRow[]> {
  const sb = await getClient();
  const { data, error } = await sb.rpc("my_ticket_matches");
  if (error) throw error;
  return data as MatchRow[];
}

export async function teams(): Promise<TeamRow[]> {
  const sb = await getClient();
  const { data, error } = await sb.from("teams").select("id,name_kk,name_ru,name_en,short,color,ink,is_home_club,logo_url");
  if (error) throw error;
  return data as TeamRow[];
}

export async function attendance(): Promise<Visit[]> {
  const sb = await getClient();
  const { data, error } = await sb.rpc("my_attendance");
  if (error) throw error;
  return data as Visit[];
}

export type ClaimResult = "ok" | "mine" | "not_found" | "owned" | "rate_limited";
export async function claimOrder(code: string, phone: string): Promise<{ result: ClaimResult; tickets: number }> {
  const sb = await getClient();
  const { data, error } = await sb.rpc("fan_claim_order", { p_code: code, p_phone: phone });
  if (error) throw error;
  return data as { result: ClaimResult; tickets: number };
}

export interface Profile { full_name: string | null; phone: string | null }
export async function profile(): Promise<Profile | null> {
  const sb = await getClient();
  const { data } = await sb.from("profiles").select("full_name,phone").maybeSingle();
  return (data as Profile | null) ?? null;
}
export async function saveProfile(p: Profile) {
  const s = await currentSession();
  if (!s) return;
  const sb = await getClient();
  const { error } = await sb.from("profiles").update({ full_name: p.full_name || null, phone: p.phone || null }).eq("id", s.user.id);
  if (error) throw error;
}
