/**
 * Клубы и футболисты КПЛ — только из Supabase (публичный ключ, чтение).
 * Один набор запросов при открытии страницы; дальше переходы между клубами и игроками без сети.
 * Нет данных — так и показываем. Ничего не досчитываем и не придумываем.
 */
import crest from "../assets/squad/crest.webp";
import { clubLogo } from "../sports/clubs";
import { publicClient, sportsConfigured } from "../sports/provider";
import { natName, posName, type Lang, type Line } from "../squad/players";

export type T3 = Record<Lang, string>;
export interface CTeam { id: string; name: T3; short: string; color: string; ink: string; logo: string | null; home: boolean }
export interface CTour { id: string; name: T3; season: string; main: boolean }
export interface CPlayer {
  id: string;
  team: string;
  ext: string | null;
  no: number | null;
  line: Line;
  pos: T3;
  first: T3;
  last: T3;
  nat: string | null;
  natNote: string | null;
  born: string | null;
  height: number | null;
  weight: number | null;
  photo: string | null;
  active: boolean;
  source: string | null;
  checked: string | null;
}
export interface CStat { player: string; tour: string; games: number; starts: number; minutes: number; goals: number; assists: number; yellow: number; red: number; source: string; checked: string }
export interface CDB {
  teams: Map<string, CTeam>;
  /** клубы лиги (в порядке названия), если турнир не настроен — все команды */
  clubs: CTeam[];
  tours: CTour[];
  players: CPlayer[];
  byId: Map<string, CPlayer>;
  stats: CStat[];
  /** статистика игрока: player_id → (tournament_id → строка) */
  statOf: Map<string, Map<string, CStat>>;
  /** база ещё без новых полей этапа 9 — рост, вес и статистика не показываются */
  legacy: boolean;
}

const LINE: Record<string, Line> = { GK: "gk", DF: "df", MF: "mf", FW: "fw" };
const DEF_POS: Record<Line, string> = { gk: "gk", df: "cb", mf: "cm", fw: "cf" };

// портреты «Кайсара», вшитые в сайт: те же, что на странице состава
const PHOTOS = import.meta.glob<string>("../assets/squad/p*.webp", { eager: true, query: "?url", import: "default" });
export const kaisarPhoto = (no: number | null, small = false) => (no ? PHOTOS[`../assets/squad/p${no}${small ? "-s" : ""}.webp`] ?? null : null);

import { latin } from "../lib/latin";
export { latin };

/** Поиск без учёта регистра, казахских букв, «ё» и латиницы. */
const KZ: Record<string, string> = { ә: "а", ғ: "г", қ: "к", ң: "н", ө: "о", ұ: "у", ү: "у", һ: "х", і: "и", ё: "е", й: "и" };
export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[әғқңөұүһіёй]/g, (c) => KZ[c])
    .replace(/[^a-zа-я0-9]+/g, " ")
    .trim();
export const searchKey = (p: CPlayer) => fold([p.first.ru, p.last.ru, p.first.kk, p.last.kk, p.first.en, p.last.en, p.no ?? ""].join(" ")) + " " + fold(latin(`${p.first.ru} ${p.last.ru}`));

const ok = <T,>(r: { data: T; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data;
};

interface PRow {
  id: string; team_id: string; full_name: string; shirt_number: number | null; position: string; photo_url: string | null; active: boolean;
  first_kk: string | null; first_ru: string | null; first_en: string | null; last_kk: string | null; last_ru: string | null; last_en: string | null;
  nat: string | null; born: string | null; pos_code: string | null;
  ext_id?: string | null; height_cm?: number | null; weight_kg?: number | null; nat_note?: string | null; source_url?: string | null; checked_at?: string | null;
}
const BASE_COLS = "id,team_id,full_name,shirt_number,position,photo_url,active,first_kk,first_ru,first_en,last_kk,last_ru,last_en,nat,born,pos_code";
const NEW_COLS = ",ext_id,height_cm,weight_kg,nat_note,source_url,checked_at";

function player(r: PRow, home: boolean): CPlayer {
  const parts = r.full_name.trim().split(/\s+/);
  const fr = r.first_ru || r.first_kk || parts.slice(0, -1).join(" ") || "";
  const lr = r.last_ru || r.last_kk || parts.at(-1) || "";
  const line = LINE[r.position] ?? "mf";
  return {
    id: r.id,
    team: r.team_id,
    ext: r.ext_id ?? null,
    no: r.shirt_number,
    line,
    pos: posName(r.pos_code ?? DEF_POS[line]),
    first: { kk: r.first_kk || fr, ru: fr, en: r.first_en || latin(fr) },
    last: { kk: r.last_kk || lr, ru: lr, en: r.last_en || latin(lr) },
    nat: r.nat,
    natNote: r.nat_note ?? null,
    born: r.born,
    height: r.height_cm ?? null,
    weight: r.weight_kg ?? null,
    photo: r.photo_url || (home ? kaisarPhoto(r.shirt_number) : null),
    active: r.active,
    source: r.source_url ?? null,
    checked: r.checked_at ?? null,
  };
}

let cache: Promise<CDB> | null = null;
export const loadDB = () => (cache ??= load());

async function load(): Promise<CDB> {
  if (!sportsConfigured) throw new Error("offline");
  const db = await publicClient();
  const [teamsR, toursR, ttR] = await Promise.all([
    db.from("teams").select("id,name_kk,name_ru,name_en,short,color,ink,logo_url,is_home_club"),
    db.from("tournaments").select("id,name_kk,name_ru,name_en,season,kind,is_main,sort").order("sort"),
    db.from("tournament_teams").select("tournament_id,team_id,excluded"),
  ]);
  const teamRows = ok(teamsR) as { id: string; name_kk: string; name_ru: string; name_en: string; short: string; color: string; ink: string; logo_url: string | null; is_home_club: boolean }[];
  const teams = new Map<string, CTeam>(
    teamRows.map((t) => [
      t.id,
      { id: t.id, name: { kk: t.name_kk, ru: t.name_ru, en: t.name_en }, short: t.short, color: t.color, ink: t.ink, home: t.is_home_club, logo: t.is_home_club ? t.logo_url || crest : clubLogo(t.id, t.logo_url) },
    ]),
  );
  const tourRows = (toursR.error ? [] : toursR.data) as { id: string; name_kk: string; name_ru: string; name_en: string; season: string; kind: string; is_main: boolean }[];
  const tours: CTour[] = tourRows.map((t) => ({ id: t.id, name: { kk: t.name_kk, ru: t.name_ru, en: t.name_en }, season: t.season, main: t.is_main }));
  const tt = (ttR.error ? [] : ttR.data) as { tournament_id: string; team_id: string; excluded: boolean }[];
  const league = tourRows.find((t) => t.kind === "league" && t.is_main) ?? tourRows.find((t) => t.kind === "league");
  const inLeague = new Set(tt.filter((r) => r.tournament_id === league?.id && !r.excluded).map((r) => r.team_id));
  const homeId = teamRows.find((t) => t.is_home_club)?.id;

  // игроки: сначала с новыми полями; если их ещё нет в базе — старый набор
  let legacy = false;
  let rows: PRow[];
  const pr = await db.from("players").select(BASE_COLS + NEW_COLS).order("shirt_number", { nullsFirst: false }).range(0, 4999);
  if (pr.error) {
    legacy = true;
    rows = ok(await db.from("players").select(BASE_COLS).order("shirt_number", { nullsFirst: false }).range(0, 4999)) as unknown as PRow[];
  } else rows = pr.data as unknown as PRow[];
  const players = rows.map((r) => player(r, r.team_id === homeId));

  let stats: CStat[] = [];
  if (!legacy) {
    const sr = await db.from("player_season_stats").select("player_id,tournament_id,games,starts,minutes,goals,assists,yellow,red,source,checked_at").range(0, 9999);
    if (!sr.error)
      stats = (sr.data as { player_id: string; tournament_id: string; games: number; starts: number; minutes: number; goals: number; assists: number; yellow: number; red: number; source: string; checked_at: string }[]).map((s) => ({
        player: s.player_id, tour: s.tournament_id, games: s.games, starts: s.starts, minutes: s.minutes, goals: s.goals, assists: s.assists, yellow: s.yellow, red: s.red, source: s.source, checked: s.checked_at,
      }));
  }
  const statOf = new Map<string, Map<string, CStat>>();
  for (const s of stats) {
    if (!statOf.has(s.player)) statOf.set(s.player, new Map());
    statOf.get(s.player)!.set(s.tour, s);
  }
  const byName = (a: CTeam, b: CTeam) => a.name.ru.localeCompare(b.name.ru, "ru");
  const clubs = [...teams.values()].filter((t) => (inLeague.size ? inLeague.has(t.id) : true)).sort(byName);
  return { teams, clubs, tours, players, byId: new Map(players.map((p) => [p.id, p])), stats, statOf, legacy };
}

/** Сезоны, по которым в базе есть статистика (главный турнир первым). */
export const statTours = (d: CDB) => {
  const used = new Set(d.stats.map((s) => s.tour));
  return d.tours.filter((t) => used.has(t.id)).sort((a, b) => Number(b.main) - Number(a.main) || b.season.localeCompare(a.season));
};

/** Тот же человек в других клубах (по номеру игрока в базе лиги). */
export const sameMan = (d: CDB, p: CPlayer) => (p.ext ? d.players.filter((x) => x.ext === p.ext && x.id !== p.id) : []);

/** Матчи игрока в матч-центре (составы, внесённые редактором). */
export interface PMatch { id: string; kickoff: string; home: string; away: string; hs: number | null; as: number | null; status: string; starter: boolean }
export async function playerMatches(id: string): Promise<PMatch[]> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return [];
  const db = await publicClient();
  const l = await db.from("fixture_lineups").select("fixture_id,starter").eq("player_id", id).limit(200);
  if (l.error || !l.data.length) return [];
  const st = new Map((l.data as { fixture_id: string; starter: boolean }[]).map((r) => [r.fixture_id, r.starter]));
  const f = await db.from("fixtures").select("id,kickoff,home_team_id,away_team_id,home_score,away_score,status").in("id", [...st.keys()]).order("kickoff", { ascending: false });
  if (f.error) return [];
  return (f.data as { id: string; kickoff: string; home_team_id: string; away_team_id: string; home_score: number | null; away_score: number | null; status: string }[]).map((r) => ({
    id: r.id, kickoff: r.kickoff, home: r.home_team_id, away: r.away_team_id, hs: r.home_score, as: r.away_score, status: r.status, starter: st.get(r.id) ?? false,
  }));
}

export { natName };
