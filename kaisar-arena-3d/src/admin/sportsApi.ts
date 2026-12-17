/**
 * Спортивные данные в админ-панели: состав, матчи (LIVE), турниры и таблица.
 * Права проверяет база: менять может только администратор или спортивный редактор (роль editor).
 */
import { sb } from "./api";
import type { EventKind, Fixture, LineupRow, MatchEvent, Rules, Side, Stat, Tournament } from "../sports/types";

const db = () => sb!;
const ok = <T,>(r: { data: T; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data;
};

export type Role = "admin" | "editor" | "controller" | "fan" | "anon";
export async function myRole(): Promise<Role> {
  return (ok(await db().rpc("my_role")) as Role) ?? "anon";
}

// ── состав клуба ──
export interface SquadPlayer {
  id?: string;
  team_id: string;
  full_name: string;
  shirt_number: number | null;
  position: "GK" | "DF" | "MF" | "FW";
  photo_url: string | null;
  active: boolean;
  first_kk: string;
  first_ru: string;
  first_en: string;
  last_kk: string;
  last_ru: string;
  last_en: string;
  nat: string | null;
  born: string | null;
  pos_code: string | null;
  other_pos: string[];
  // этап 9: данные лиги
  ext_id?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  nat_note?: string | null;
  source_url?: string | null;
  checked_at?: string | null;
}
const PCOLS_OLD = "id,team_id,full_name,shirt_number,position,photo_url,active,first_kk,first_ru,first_en,last_kk,last_ru,last_en,nat,born,pos_code,other_pos";
const PCOLS = PCOLS_OLD + ",ext_id,height_cm,weight_kg,nat_note,source_url,checked_at";

export async function homeClub(): Promise<string | null> {
  const r = ok(await db().from("teams").select("id").eq("is_home_club", true).limit(1)) as { id: string }[];
  return r[0]?.id ?? null;
}
export async function loadSquad(teamId: string): Promise<SquadPlayer[]> {
  const q = (cols: string) => db().from("players").select(cols).eq("team_id", teamId).order("active", { ascending: false }).order("shirt_number", { nullsFirst: false });
  const r = await q(PCOLS);
  // база ещё без полей этапа 9 — работаем со старым набором
  if (r.error) return ok(await q(PCOLS_OLD)) as unknown as SquadPlayer[];
  return r.data as unknown as SquadPlayer[];
}

// ── статистика сезона (этап 9) ──
export interface SeasonStat {
  player_id: string;
  tournament_id: string;
  games: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  source: string;
  checked_at: string;
}
export const STAT_FIELDS = ["games", "starts", "minutes", "goals", "assists", "yellow", "red"] as const;
export async function loadSeasonStats(playerId: string): Promise<SeasonStat[]> {
  return ok(await db().from("player_season_stats").select("player_id,tournament_id,games,starts,minutes,goals,assists,yellow,red,source,checked_at").eq("player_id", playerId)) as SeasonStat[];
}
export async function saveSeasonStat(s: SeasonStat) {
  ok(await db().from("player_season_stats").upsert({ ...s, updated_at: new Date().toISOString() }, { onConflict: "player_id,tournament_id" }).select("player_id").single());
}
export async function deleteSeasonStat(playerId: string, tournamentId: string) {
  ok(await db().from("player_season_stats").delete().eq("player_id", playerId).eq("tournament_id", tournamentId).select("player_id").single());
}
export async function saveSquadPlayer(p: SquadPlayer) {
  const { id, ...rest } = p;
  if (id) ok(await db().from("players").update(rest).eq("id", id).select("id").single());
  else ok(await db().from("players").insert(rest).select("id").single());
}
export async function deleteSquadPlayer(id: string) {
  ok(await db().from("players").delete().eq("id", id).select("id").single());
}

// ── команды (короткий список) ──
export interface TeamLite { id: string; name_ru: string; short: string; color: string; ink: string; logo_url: string | null; is_home_club: boolean }
export async function loadTeams(): Promise<TeamLite[]> {
  return ok(await db().from("teams").select("id,name_ru,short,color,ink,logo_url,is_home_club").order("is_home_club", { ascending: false }).order("name_ru")) as TeamLite[];
}
export async function loadTicketMatches(): Promise<{ id: string; home_team_id: string; away_team_id: string; kickoff: string }[]> {
  return ok(await db().from("matches").select("id,home_team_id,away_team_id,kickoff").order("kickoff")) as { id: string; home_team_id: string; away_team_id: string; kickoff: string }[];
}

// ── турниры ──
export async function loadTournaments(): Promise<Tournament[]> {
  return ok(await db().from("tournaments").select("*").order("is_main", { ascending: false }).order("sort").order("id")) as Tournament[];
}
export async function saveTournament(t: Omit<Tournament, "rules"> & { rules: Rules }, isNew: boolean) {
  if (isNew) ok(await db().from("tournaments").insert(t).select("id").single());
  else {
    const { id, ...rest } = t;
    ok(await db().from("tournaments").update(rest).eq("id", id).select("id").single());
  }
}
export async function deleteTournament(id: string) {
  ok(await db().from("tournaments").delete().eq("id", id).select("id").single());
}
/** Нет колонки excluded — седьмой SQL-файл ещё не выполнен. */
const noExcluded = (e: { code?: string; message?: string } | null) => !!e && (e.code === "42703" || /excluded/i.test(e.message ?? ""));
export async function loadTournamentTeams(tid: string): Promise<string[]> {
  const r = await db().from("tournament_teams").select("team_id").eq("tournament_id", tid).eq("excluded", false);
  if (noExcluded(r.error)) return (ok(await db().from("tournament_teams").select("team_id").eq("tournament_id", tid)) as { team_id: string }[]).map((x) => x.team_id);
  return (ok(r) as { team_id: string }[]).map((x) => x.team_id);
}
/** Убрать клуб из турнира: строка остаётся с пометкой excluded, матчи и поправки не удаляются. */
export async function setTournamentTeam(tid: string, team: string, on: boolean) {
  const r = await db().from("tournament_teams").upsert({ tournament_id: tid, team_id: team, excluded: !on }).select("team_id").single();
  if (!noExcluded(r.error)) return void ok(r);
  if (on) ok(await db().from("tournament_teams").upsert({ tournament_id: tid, team_id: team }).select("team_id").single());
  else ok(await db().from("tournament_teams").delete().eq("tournament_id", tid).eq("team_id", team));
}
export interface AdjRow { id: string; tournament_id: string; team_id: string; points: number; reason: string }
export async function loadAdjustments(tid: string): Promise<AdjRow[]> {
  return ok(await db().from("standing_adjustments").select("id,tournament_id,team_id,points,reason").eq("tournament_id", tid).order("created_at")) as AdjRow[];
}
export async function addAdjustment(a: Omit<AdjRow, "id">) {
  ok(await db().from("standing_adjustments").insert(a).select("id").single());
}
export async function deleteAdjustment(id: string) {
  ok(await db().from("standing_adjustments").delete().eq("id", id).select("id").single());
}

// ── матчи ──
const FCOLS =
  "id,tournament_id,round,home_team_id,away_team_id,kickoff,venue,status,period,clock_start,minute,home_score,away_score,home_pen,away_pen,auto_score,confirmed,home_formation,away_formation,ticket_match_id,version,updated_at";
export async function loadFixtures(): Promise<Fixture[]> {
  return ok(await db().from("fixtures").select(FCOLS).order("kickoff", { ascending: false }).limit(500)) as Fixture[];
}
export type NewFixture = Pick<Fixture, "tournament_id" | "round" | "home_team_id" | "away_team_id" | "kickoff" | "venue" | "ticket_match_id">;
export async function createFixture(f: NewFixture): Promise<Fixture> {
  return ok(await db().from("fixtures").insert(f).select(FCOLS).single()) as Fixture;
}
export async function updateFixture(id: string, patch: Partial<Fixture>): Promise<Fixture> {
  return ok(await db().from("fixtures").update(patch).eq("id", id).select(FCOLS).single()) as Fixture;
}
export async function deleteFixture(id: string) {
  ok(await db().from("fixtures").delete().eq("id", id).select("id").single());
}
export async function getFixture(id: string): Promise<Fixture> {
  return ok(await db().from("fixtures").select(FCOLS).eq("id", id).single()) as Fixture;
}

export async function loadEvents(fid: string): Promise<MatchEvent[]> {
  return ok(await db().from("fixture_events").select("id,kind,side,minute,extra,player,player2,note").eq("fixture_id", fid).order("minute").order("extra", { nullsFirst: true }).order("created_at")) as MatchEvent[];
}
export async function addEvent(fid: string, e: { kind: EventKind; side: Side; minute: number; extra: number | null; player: string; player2: string; note: string }) {
  ok(await db().from("fixture_events").insert({ fixture_id: fid, ...e }).select("id").single());
}
export async function deleteEvent(id: string) {
  ok(await db().from("fixture_events").delete().eq("id", id).select("id").single());
}

export async function loadStats(fid: string): Promise<Stat[]> {
  return ok(await db().from("fixture_stats").select("side,possession,shots,shots_on,corners,offsides,fouls").eq("fixture_id", fid)) as Stat[];
}
export async function saveStats(fid: string, rows: Stat[]) {
  ok(await db().from("fixture_stats").upsert(rows.map((r) => ({ fixture_id: fid, ...r }))).select("side"));
}

export async function loadLineups(fid: string): Promise<LineupRow[]> {
  return ok(await db().from("fixture_lineups").select("id,side,starter,slot,number,name").eq("fixture_id", fid).order("starter", { ascending: false }).order("slot")) as LineupRow[];
}
/** Заменить состав одной команды целиком. */
export async function saveLineup(fid: string, side: Side, rows: { starter: boolean; number: number | null; name: string }[]) {
  ok(await db().from("fixture_lineups").delete().eq("fixture_id", fid).eq("side", side));
  if (!rows.length) return;
  let s = 0;
  let b = 0;
  ok(
    await db()
      .from("fixture_lineups")
      .insert(rows.map((r) => ({ fixture_id: fid, side, starter: r.starter, slot: r.starter ? s++ : 20 + b++, number: r.number, name: r.name })))
      .select("id"),
  );
}

// ── голосования «Лучший игрок матча» ──
export interface PollRow {
  id: string;
  slug: string;
  fixture_id: string | null;
  title_kk: string | null;
  title_ru: string | null;
  title_en: string | null;
  status: "draft" | "open" | "closed";
  closes_at: string | null;
  hide_results: boolean;
  results_published: boolean;
  ip_limit: number;
  created_at: string;
}
const POLL_COLS = "id,slug,fixture_id,title_kk,title_ru,title_en,status,closes_at,hide_results,results_published,ip_limit,created_at";
export async function loadPolls(): Promise<PollRow[]> {
  return ok(await db().from("polls").select(POLL_COLS).order("created_at", { ascending: false }).limit(200)) as PollRow[];
}
export async function savePoll(p: Partial<PollRow> & { id?: string }): Promise<PollRow> {
  const { id, created_at: _c, slug: _s, ...rest } = p;
  void _c;
  void _s;
  if (id) return ok(await db().from("polls").update(rest).eq("id", id).select(POLL_COLS).single()) as PollRow;
  return ok(await db().from("polls").insert(rest).select(POLL_COLS).single()) as PollRow;
}
export async function deletePoll(id: string) {
  ok(await db().from("polls").delete().eq("id", id).select("id").single());
}
export async function loadPollOptions(pollId: string): Promise<string[]> {
  return (ok(await db().from("poll_options").select("player_id,sort").eq("poll_id", pollId).order("sort")) as { player_id: string }[]).map((r) => r.player_id);
}
export async function setPollOptions(pollId: string, players: string[]) {
  ok(await db().from("poll_options").delete().eq("poll_id", pollId).select("player_id"));
  if (players.length) ok(await db().from("poll_options").insert(players.map((player_id, sort) => ({ poll_id: pollId, player_id, sort }))).select("player_id"));
}
export interface PollStats {
  total: number;
  void: number;
  ips: number;
  by_player: Record<string, number>;
  top_ips: { ip: string; n: number; void: boolean }[];
  by_hour: [string, number][];
}
export async function pollStats(pollId: string): Promise<PollStats> {
  return ok(await db().rpc("poll_stats", { p_poll: pollId })) as PollStats;
}
export async function pollVoidIp(pollId: string, ip: string, v: boolean): Promise<number> {
  return ok(await db().rpc("poll_void_ip", { p_poll: pollId, p_ip: ip, p_void: v })) as number;
}
