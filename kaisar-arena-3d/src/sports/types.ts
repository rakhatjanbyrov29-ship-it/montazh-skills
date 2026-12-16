/** Спортивные данные KAISAR ARENA: общие типы для матч-центра, таблицы и админ-панели. */
export type Lang = "kk" | "ru" | "en";
export type Side = "home" | "away";
export type FixtureStatus = "scheduled" | "live" | "ht" | "finished" | "postponed" | "cancelled";
export type Period = "1h" | "2h" | "et1" | "et2" | "pen";
export type EventKind = "goal" | "own_goal" | "pen_goal" | "pen_miss" | "yellow" | "second_yellow" | "red" | "sub" | "var";
export type Tiebreak = "h2h_points" | "h2h_gd" | "h2h_gf" | "gd" | "gf" | "wins" | "away_gf";

export interface Rules {
  win: number;
  draw: number;
  loss: number;
  tiebreak: Tiebreak[];
  /** Зоны таблицы: места from..to (например, еврокубки и вылет). */
  zones?: { from: number; to: number; kind: "top" | "euro" | "down" | "playoff"; label?: string }[];
}

export interface Tournament {
  id: string;
  name_kk: string;
  name_ru: string;
  name_en: string;
  season: string;
  kind: "league" | "cup" | "friendly";
  rules: Rules;
  is_main: boolean;
  sort: number;
}

export interface Team {
  id: string;
  name_kk: string;
  name_ru: string;
  name_en: string;
  short: string;
  color: string;
  ink: string;
  home: boolean;
  logo: string | null;
}

export interface Fixture {
  id: string;
  tournament_id: string | null;
  round: string;
  home_team_id: string;
  away_team_id: string;
  kickoff: string;
  venue: string;
  status: FixtureStatus;
  period: Period | null;
  clock_start: string | null;
  minute: number | null;
  home_score: number | null;
  away_score: number | null;
  home_pen: number | null;
  away_pen: number | null;
  auto_score: boolean;
  confirmed: boolean;
  home_formation: string | null;
  away_formation: string | null;
  ticket_match_id: string | null;
  version: number;
  updated_at: string;
}

export interface MatchEvent {
  id: string;
  kind: EventKind;
  side: Side;
  minute: number;
  extra: number | null;
  player: string;
  player2: string;
  note: string;
}

export interface Stat {
  side: Side;
  possession: number | null;
  shots: number | null;
  shots_on: number | null;
  corners: number | null;
  offsides: number | null;
  fouls: number | null;
}

export interface LineupRow {
  id: string;
  side: Side;
  starter: boolean;
  slot: number;
  number: number | null;
  name: string;
}

export interface Adjustment {
  t: string;
  team: string;
  points: number;
  reason: string;
}

export interface Snapshot {
  tournaments: Tournament[];
  tteams: [string, string][];
  teams: Team[];
  fixtures: Fixture[];
  adjust: Adjustment[];
  rev: number;
}

export interface FixtureDetail {
  fixture: Fixture;
  events: MatchEvent[];
  stats: Stat[];
  lineups: LineupRow[];
}

export const STAT_KEYS = ["possession", "shots", "shots_on", "corners", "offsides", "fouls"] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export const DEFAULT_RULES: Rules = { win: 3, draw: 1, loss: 0, tiebreak: ["h2h_points", "h2h_gd", "h2h_gf", "gd", "gf", "wins"], zones: [] };

export const isLive = (f: Pick<Fixture, "status">) => f.status === "live" || f.status === "ht";
export const hasScore = (f: Fixture) => f.home_score !== null && f.away_score !== null;

/**
 * Игровая минута. Если редактор запустил часы тайма (clock_start), минуту считает браузер —
 * без запросов к базе. Иначе берётся минута, введённая вручную.
 */
export function liveMinute(f: Fixture, now = Date.now()): { min: number; extra: number } | null {
  if (f.status !== "live") return null;
  const base = { "1h": 0, "2h": 45, et1: 90, et2: 105, pen: 120 }[f.period ?? "1h"];
  const len = f.period === "et1" || f.period === "et2" ? 15 : 45;
  if (f.period === "pen") return { min: 120, extra: 0 };
  if (f.clock_start) {
    const passed = Math.max(0, Math.floor((now - Date.parse(f.clock_start)) / 60000)) + 1;
    return passed > len ? { min: base + len, extra: Math.min(passed - len, 30) } : { min: base + passed, extra: 0 };
  }
  return f.minute !== null ? { min: f.minute, extra: 0 } : null;
}
