// Данные для постеров — только из существующей базы (матч-центр, состав, голосования).
// Если чего-то нет, это попадает в список missing, а элемент не рисуется. Ничего не придумываем.
import crest from "../assets/squad/crest.webp";
import { clubLogo } from "../sports/clubs";
import { manualProvider } from "../sports/provider";
import { computeStandings } from "../sports/standings";
import type { Fixture, FixtureDetail, MatchEvent, Snapshot, Stat, Team, Tournament } from "../sports/types";
import { posName } from "../squad/players";
import { latin } from "../lib/latin";
import { sb } from "../admin/api";
import { loadPollOptions, loadPolls, pollStats, type PollRow } from "../admin/sportsApi";
import { L, ageText, dateLong, minuteText, roundLabel, time, weekday } from "./i18n";
import type { Kind, Lang, Source, T3 } from "./types";

const PHOTOS = import.meta.glob<string>("../assets/squad/p*.webp", { eager: true, query: "?url", import: "default" });
const bundled = (no: number | null) => (no ? PHOTOS[`../assets/squad/p${no}.webp`] ?? null : null);

export interface MTeam { id: string; name: T3; short: string; color: string; ink: string; logo: string | null; home: boolean }
export interface MPlayer { id: string; no: number | null; first: T3; last: T3; full: string; pos: T3; born: string | null; photo: string | null }
export interface DB {
  snap: Snapshot;
  teams: Map<string, MTeam>;
  home: MTeam | null;
  players: MPlayer[];
  polls: PollRow[];
  /** статистика сезона главного турнира (этап 9): игроки всех клубов, у кого она есть */
  pstats: PStat[];
}
export interface PStat { p: MPlayer; team: string; games: number; minutes: number; goals: number; assists: number; yellow: number; red: number; source: string; checked: string }

const ok = <T,>(r: { data: T; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data;
};

export function teamOf(t: Team): MTeam {
  return {
    id: t.id,
    name: { kk: t.name_kk, ru: t.name_ru, en: t.name_en },
    short: t.short,
    color: t.color,
    ink: t.ink,
    home: t.home,
    logo: t.home ? t.logo || crest : clubLogo(t.id, t.logo),
  };
}

export async function loadDB(): Promise<DB> {
  const snap = await manualProvider.snapshot();
  const teams = new Map(snap.teams.map((t) => [t.id, teamOf(t)]));
  const home = [...teams.values()].find((t) => t.home) ?? null;
  let players: MPlayer[] = [];
  if (home) {
    const rows = ok(
      await sb!
        .from("players")
        .select("id,full_name,shirt_number,position,photo_url,first_kk,first_ru,first_en,last_kk,last_ru,last_en,born,pos_code,active")
        .eq("team_id", home.id)
        .eq("active", true)
        .order("shirt_number", { nullsFirst: false }),
    ) as {
      id: string; full_name: string; shirt_number: number | null; position: string; photo_url: string | null; born: string | null; pos_code: string | null;
      first_kk: string | null; first_ru: string | null; first_en: string | null; last_kk: string | null; last_ru: string | null; last_en: string | null;
    }[];
    players = rows.map((r) => {
      const f = r.first_ru || r.first_kk || r.first_en || "", l = r.last_ru || r.last_kk || r.last_en || "";
      const parts = r.full_name.trim().split(/\s+/);
      return {
        id: r.id,
        no: r.shirt_number,
        full: r.full_name,
        first: { kk: r.first_kk || f || parts.slice(0, -1).join(" "), ru: r.first_ru || f || parts.slice(0, -1).join(" "), en: r.first_en || r.first_ru || "" },
        last: { kk: r.last_kk || l || parts.at(-1) || "", ru: r.last_ru || l || parts.at(-1) || "", en: r.last_en || r.last_ru || parts.at(-1) || "" },
        pos: posName(r.pos_code ?? { GK: "gk", DF: "cb", MF: "cm", FW: "cf" }[r.position] ?? "cm"),
        born: r.born,
        photo: r.photo_url || bundled(r.shirt_number),
      };
    });
  }
  let polls: PollRow[] = [];
  try {
    polls = await loadPolls();
  } catch {
    polls = []; // восьмой SQL-файл не выполнен — голосований просто нет
  }
  return { snap, teams, home, players, polls, pstats: await loadPStats(snap, home) };
}

type PRow = {
  id: string; team_id: string; full_name: string; shirt_number: number | null; position: string; photo_url: string | null; born: string | null; pos_code: string | null;
  first_kk: string | null; first_ru: string | null; first_en: string | null; last_kk: string | null; last_ru: string | null; last_en: string | null;
};
function mplayer(r: PRow, home: boolean): MPlayer {
  const f = r.first_ru || r.first_kk || r.first_en || "", l = r.last_ru || r.last_kk || r.last_en || "";
  const parts = r.full_name.trim().split(/\s+/);
  return {
    id: r.id,
    no: r.shirt_number,
    full: r.full_name,
    first: { kk: r.first_kk || f || parts.slice(0, -1).join(" "), ru: r.first_ru || f || parts.slice(0, -1).join(" "), en: r.first_en || latin(r.first_ru || f) },
    last: { kk: r.last_kk || l || parts.at(-1) || "", ru: r.last_ru || l || parts.at(-1) || "", en: r.last_en || latin(r.last_ru || l || parts.at(-1) || "") },
    pos: posName(r.pos_code ?? { GK: "gk", DF: "cb", MF: "cm", FW: "cf" }[r.position] ?? "cm"),
    born: r.born,
    // фото — только своё (из базы или вшитое у «Кайсара»); у других клубов без разрешённого фото рисуется эмблема клуба
    photo: r.photo_url || (home ? bundled(r.shirt_number) : null),
  };
}
async function loadPStats(snap: Snapshot, home: MTeam | null): Promise<PStat[]> {
  const leagues = snap.tournaments.filter((t) => t.kind === "league");
  const main = leagues.find((t) => t.is_main) ?? leagues[0];
  if (!main) return [];
  const r = await sb!
    .from("player_season_stats")
    .select("games,minutes,goals,assists,yellow,red,source,checked_at,players!inner(id,team_id,full_name,shirt_number,position,photo_url,born,pos_code,first_kk,first_ru,first_en,last_kk,last_ru,last_en,active)")
    .eq("tournament_id", main.id)
    .eq("players.active", true)
    .range(0, 4999);
  if (r.error) return []; // база ещё без статистики сезона (этап 9) — такого постера просто нет данных
  return (r.data as unknown as { games: number; minutes: number; goals: number; assists: number; yellow: number; red: number; source: string; checked_at: string; players: PRow }[]).map((x) => ({
    p: mplayer(x.players, x.players.team_id === home?.id),
    team: x.players.team_id,
    games: x.games, minutes: x.minutes, goals: x.goals, assists: x.assists, yellow: x.yellow, red: x.red, source: x.source, checked: x.checked_at,
  }));
}

export const detail = (id: string) => manualProvider.fixture(id, -1) as Promise<FixtureDetail>;

// ───────── выбор по умолчанию ─────────
const now = () => Date.now();
const homeFixtures = (db: DB) => db.snap.fixtures.filter((f) => !db.home || f.home_team_id === db.home.id || f.away_team_id === db.home.id);
export function nextFixture(db: DB) {
  return homeFixtures(db)
    .filter((f) => (f.status === "scheduled" || f.status === "live" || f.status === "ht") && new Date(f.kickoff).getTime() > now() - 3 * 3600_000)
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff))[0];
}
export function lastFinished(db: DB) {
  return homeFixtures(db)
    .filter((f) => f.status === "finished")
    .sort((a, b) => b.kickoff.localeCompare(a.kickoff))[0];
}
export function fixtureChoices(db: DB, kind: Kind): Fixture[] {
  const list = homeFixtures(db);
  if (kind === "matchday") return list.filter((f) => f.status !== "cancelled").sort((a, b) => a.kickoff.localeCompare(b.kickoff));
  return list.filter((f) => f.status === "finished" || f.status === "live" || f.status === "ht").sort((a, b) => b.kickoff.localeCompare(a.kickoff));
}
export function defaultSource(db: DB, kind: Kind): Source {
  switch (kind) {
    case "matchday":
      return { fixture: nextFixture(db)?.id };
    case "lineup":
      return { fixture: (nextFixture(db) ?? lastFinished(db))?.id };
    case "fulltime":
      return { fixture: lastFinished(db)?.id };
    case "halftime":
    case "goal":
      return { fixture: (homeFixtures(db).filter((f) => f.status === "live" || f.status === "ht")[0] ?? lastFinished(db))?.id };
    case "poll":
    case "motm":
      return { poll: (kind === "poll" ? db.polls.find((p) => p.status === "open") : db.polls.find((p) => p.status === "closed"))?.id ?? db.polls[0]?.id };
    case "table":
      return { tournament: mainLeague(db)?.id };
    case "calendar":
      return {};
    case "birthday": {
      const p = [...db.players].filter((x) => x.born).sort((a, b) => nextBirthday(a.born!).getTime() - nextBirthday(b.born!).getTime())[0];
      return { player: p?.id };
    }
    case "pstats": {
      // сначала игроки нашего клуба, затем лучший бомбардир лиги
      const own = db.pstats.filter((x) => x.team === db.home?.id).sort((a, b) => b.goals - a.goals || b.minutes - a.minutes)[0];
      const top = [...db.pstats].sort((a, b) => b.goals - a.goals || b.minutes - a.minutes)[0];
      return { player: (own ?? top)?.p.id };
    }
  }
}
export function mainLeague(db: DB): Tournament | undefined {
  const leagues = db.snap.tournaments.filter((t) => t.kind === "league");
  return leagues.find((t) => t.is_main) ?? leagues[0];
}
export function nextBirthday(born: string, from = new Date()) {
  const [, m, d] = born.split("-").map(Number);
  const kzNow = new Date(from.getTime() + 5 * 3600_000);
  let y = kzNow.getUTCFullYear();
  const today = Date.UTC(y, kzNow.getUTCMonth(), kzNow.getUTCDate());
  if (Date.UTC(y, m - 1, d) < today) y++;
  return new Date(Date.UTC(y, m - 1, d));
}

// ───────── данные одного постера ─────────
export interface Scorer { side: "home" | "away"; name: string; minute: string; note: string }
export interface Data {
  kind: Kind;
  lang: Lang;
  fx?: Fixture;
  homeT?: MTeam;
  awayT?: MTeam;
  tournament?: string;
  round?: string;
  date?: string;
  weekday?: string;
  time?: string;
  venue?: string;
  score?: [number, number];
  pens?: [number, number] | null;
  scorers?: Scorer[];
  stats?: { label: string; h: number; a: number; pct?: boolean }[];
  // состав
  club?: MTeam;
  formation?: string | null;
  starters?: { no: number | null; name: string; photo: string | null; slot: number }[];
  // гол / игрок
  player?: MPlayer | null;
  playerName?: string;
  goalMinute?: string;
  goalNote?: string;
  // голосование
  pollTitle?: string;
  pollLink?: string;
  options?: MPlayer[];
  winner?: { p: MPlayer; votes: number; pct: number; total: number } | null;
  // таблица и календарь
  rows?: { pos: number; team: MTeam; p: number; w: number; d: number; l: number; gd: number; pts: number }[];
  upcoming?: { fx: Fixture; home: MTeam; away: MTeam; date: string; time: string; tournament: string }[];
  // статистика игрока
  pst?: PStat;
  // день рождения
  age?: string;
  bdate?: string;
  missing: string[];
  blocked?: string;
}

const name3 = (p: MPlayer, lang: Lang) => ({ first: p.first[lang] || p.first.ru, last: p.last[lang] || p.last.ru || p.full });
export const playerName = (p: MPlayer, lang: Lang) => {
  const n = name3(p, lang);
  return `${n.first} ${n.last}`.trim();
};

function fixtureBase(db: DB, fx: Fixture, lang: Lang, d: Data) {
  d.fx = fx;
  d.homeT = db.teams.get(fx.home_team_id);
  d.awayT = db.teams.get(fx.away_team_id);
  const t = db.snap.tournaments.find((x) => x.id === fx.tournament_id);
  d.tournament = t ? t[`name_${lang}`] : "";
  d.round = roundLabel(fx.round, lang);
  d.date = dateLong(fx.kickoff, lang);
  d.weekday = weekday(fx.kickoff, lang);
  d.time = time(fx.kickoff);
  d.venue = fx.venue || "";
  if (!d.venue) d.missing.push("Стадион матча не указан в Матч-центре — строка со стадионом не показана.");
  if (!d.tournament) d.missing.push("У матча не выбран турнир — название турнира не показано.");
}
const goalKinds = new Set(["goal", "own_goal", "pen_goal"]);
const scoringSide = (e: MatchEvent) => (e.kind === "own_goal" ? (e.side === "home" ? "away" : "home") : e.side);
function scorerList(events: MatchEvent[], lang: Lang, firstHalfOnly = false): Scorer[] {
  return events
    .filter((e) => goalKinds.has(e.kind) && (!firstHalfOnly || e.minute <= 45))
    .sort((a, b) => a.minute - b.minute || (a.extra ?? 0) - (b.extra ?? 0))
    .map((e) => ({
      side: scoringSide(e),
      name: e.player || "—",
      minute: minuteText(e.minute, e.extra),
      note: e.kind === "own_goal" ? L.ownGoal[lang] : e.kind === "pen_goal" ? L.pen[lang] : "",
    }));
}
function findPlayer(db: DB, name: string, no?: number | null): MPlayer | null {
  if (no) {
    const byNo = db.players.find((p) => p.no === no);
    if (byNo) return byNo;
  }
  const n = name.trim().toLowerCase();
  if (!n) return null;
  return (
    db.players.find((p) => [p.full, `${p.first.ru} ${p.last.ru}`, `${p.first.kk} ${p.last.kk}`, `${p.first.en} ${p.last.en}`].some((x) => x.trim().toLowerCase() === n)) ??
    db.players.find((p) => [p.last.ru, p.last.kk, p.last.en].some((x) => x && n.includes(x.toLowerCase()))) ??
    null
  );
}

export async function buildData(db: DB, kind: Kind, src: Source, lang: Lang, origin: string): Promise<Data> {
  const d: Data = { kind, lang, missing: [] };
  const fx = src.fixture ? db.snap.fixtures.find((f) => f.id === src.fixture) : undefined;
  const needFx = ["matchday", "lineup", "halftime", "fulltime", "goal"].includes(kind);
  if (needFx && !fx) {
    d.blocked = "Нет матча: добавьте матч в разделе «Матч-центр» и выберите его здесь.";
    return d;
  }
  let det: FixtureDetail | null = null;
  if (fx && kind !== "matchday") det = await detail(fx.id);

  switch (kind) {
    case "matchday":
      fixtureBase(db, fx!, lang, d);
      break;
    case "lineup": {
      fixtureBase(db, fx!, lang, d);
      const side = db.home && fx!.away_team_id === db.home.id ? "away" : "home";
      d.club = side === "home" ? d.homeT : d.awayT;
      d.formation = side === "home" ? fx!.home_formation : fx!.away_formation;
      const rows = (det?.lineups ?? []).filter((r) => r.side === side && r.starter).sort((a, b) => a.slot - b.slot);
      if (!rows.length) {
        d.blocked = "Стартовый состав на этот матч не заполнен. Заполните его в «Матч-центр» → матч → «Составы».";
        return d;
      }
      d.starters = rows.map((r) => {
        const p = findPlayer(db, r.name, r.number);
        return { no: r.number, name: p ? name3(p, lang).last : r.name, photo: p?.photo ?? null, slot: r.slot };
      });
      if (rows.length !== 11) d.missing.push(`В составе ${rows.length} игроков (обычно 11).`);
      if (!d.formation) d.missing.push("Схема (например 4-3-3) не указана — расстановка показана списком.");
      break;
    }
    case "halftime":
    case "fulltime": {
      fixtureBase(db, fx!, lang, d);
      const ev = det?.events ?? [];
      if (kind === "fulltime") {
        if (fx!.status !== "finished" || fx!.home_score === null || fx!.away_score === null) {
          d.blocked = "Матч ещё не завершён или счёт не внесён. Итоговый счёт появится после статуса «Завершён».";
          return d;
        }
        d.score = [fx!.home_score, fx!.away_score];
        d.pens = fx!.home_pen !== null && fx!.away_pen !== null ? [fx!.home_pen, fx!.away_pen] : null;
        d.scorers = scorerList(ev, lang);
      } else {
        if (fx!.status === "scheduled" || fx!.status === "postponed" || fx!.status === "cancelled") {
          d.blocked = "Первый тайм этого матча ещё не сыгран.";
          return d;
        }
        if (fx!.status === "ht" || (fx!.status === "live" && fx!.period === "1h")) {
          if (fx!.home_score === null || fx!.away_score === null) {
            d.blocked = "Счёт матча не внесён.";
            return d;
          }
          d.score = [fx!.home_score, fx!.away_score];
        } else {
          // перерыв уже прошёл: счёт первого тайма считаем по голам до 45-й минуты (с добавленным временем)
          const total = (fx!.home_score ?? 0) + (fx!.away_score ?? 0);
          const goals = ev.filter((e) => goalKinds.has(e.kind));
          if (goals.length !== total || fx!.home_score === null) {
            d.blocked = "Нельзя точно восстановить счёт первого тайма: в хронологии не все голы. Внесите голы с минутами в «Матч-центре».";
            return d;
          }
          const first = goals.filter((e) => e.minute <= 45);
          d.score = [first.filter((e) => scoringSide(e) === "home").length, first.filter((e) => scoringSide(e) === "away").length];
        }
        d.scorers = scorerList(ev, lang, true);
      }
      const st = det?.stats ?? [];
      const h = st.find((s) => s.side === "home"), a = st.find((s) => s.side === "away");
      if (kind === "fulltime" && h && a) {
        const pick = (k: keyof Stat, label: string, pct?: boolean) =>
          h[k] !== null && a[k] !== null ? [{ label, h: h[k] as number, a: a[k] as number, pct }] : [];
        d.stats = [...pick("possession", L.possession[lang], true), ...pick("shots", L.shots[lang]), ...pick("shots_on", L.shotsOn[lang]), ...pick("corners", L.corners[lang])];
      }
      break;
    }
    case "goal": {
      fixtureBase(db, fx!, lang, d);
      const goals = (det?.events ?? []).filter((e) => goalKinds.has(e.kind)).sort((a, b) => a.minute - b.minute || (a.extra ?? 0) - (b.extra ?? 0));
      if (!goals.length) {
        d.blocked = "В хронологии матча нет голов. Внесите гол в «Матч-центре».";
        return d;
      }
      const e = goals.find((g) => g.id === src.event) ?? goals.at(-1)!;
      const idx = goals.indexOf(e);
      const upto = goals.slice(0, idx + 1);
      d.score = [upto.filter((g) => scoringSide(g) === "home").length, upto.filter((g) => scoringSide(g) === "away").length];
      const clubSide = db.home && fx!.away_team_id === db.home.id ? "away" : "home";
      d.player = e.side === clubSide && e.kind !== "own_goal" ? findPlayer(db, e.player) : null;
      d.playerName = d.player ? playerName(d.player, lang) : e.player || "—";
      d.goalMinute = minuteText(e.minute, e.extra);
      d.goalNote = e.kind === "own_goal" ? L.ownGoal[lang] : e.kind === "pen_goal" ? L.pen[lang] : "";
      d.club = db.teams.get(scoringSide(e) === "home" ? fx!.home_team_id : fx!.away_team_id);
      if (!d.player) d.missing.push("Фото автора гола нет в составе клуба — показан логотип команды.");
      break;
    }
    case "poll":
    case "motm": {
      const poll = db.polls.find((p) => p.id === src.poll);
      if (!poll) {
        d.blocked = "Нет голосования. Создайте его в разделе «Голосования».";
        return d;
      }
      d.pollTitle = poll[`title_${lang}`] || "";
      d.pollLink = `${origin}/vote/${poll.slug}`;
      const pf = poll.fixture_id ? db.snap.fixtures.find((f) => f.id === poll.fixture_id) : undefined;
      if (pf) fixtureBase(db, pf, lang, d);
      d.missing = d.missing.filter((m) => !m.startsWith("Стадион"));
      const ids = await loadPollOptions(poll.id);
      d.options = ids.map((id) => db.players.find((p) => p.id === id)).filter(Boolean) as MPlayer[];
      if (!d.options.length) {
        d.blocked = "В голосовании не выбраны игроки.";
        return d;
      }
      if (kind === "motm") {
        const st = await pollStats(poll.id);
        const best = d.options.map((p) => ({ p, votes: st.by_player[p.id] ?? 0 })).sort((a, b) => b.votes - a.votes);
        if (!st.total || !best[0].votes) {
          d.blocked = "В голосовании ещё нет голосов.";
          return d;
        }
        if (best[1] && best[1].votes === best[0].votes) d.missing.push("Ничья по голосам — показан первый из лидеров. Проверьте статистику голосования.");
        if (poll.status !== "closed") d.missing.push("Голосование ещё идёт — результат может измениться.");
        d.winner = { p: best[0].p, votes: best[0].votes, total: st.total, pct: Math.round((best[0].votes / st.total) * 100) };
      }
      break;
    }
    case "table": {
      const t = db.snap.tournaments.find((x) => x.id === src.tournament) ?? mainLeague(db);
      if (!t) {
        d.blocked = "Нет турнира. Добавьте турнир в разделе «Таблица».";
        return d;
      }
      d.tournament = t[`name_${lang}`];
      const rows = computeStandings({
        tournament: t.id,
        teams: db.snap.tteams.filter(([x]) => x === t.id).map(([, team]) => team),
        fixtures: db.snap.fixtures,
        adjust: db.snap.adjust,
        rules: t.rules,
      });
      d.rows = rows
        .map((r) => ({ pos: r.pos, team: db.teams.get(r.team)!, p: r.p, w: r.w, d: r.d, l: r.l, gd: r.gd, pts: r.pts }))
        .filter((r) => r.team);
      if (!d.rows.length) {
        d.blocked = "В турнире нет команд.";
        return d;
      }
      if (d.rows.every((r) => r.p === 0)) d.missing.push("Подтверждённых результатов ещё нет — у всех команд 0 матчей.");
      break;
    }
    case "calendar": {
      const list = homeFixtures(db)
        .filter((f) => f.status === "scheduled" && new Date(f.kickoff).getTime() > now())
        .sort((a, b) => a.kickoff.localeCompare(b.kickoff));
      if (!list.length) {
        d.blocked = "Нет предстоящих матчей. Добавьте их в «Матч-центре».";
        return d;
      }
      d.upcoming = list.slice(0, 6).map((f) => ({
        fx: f,
        home: db.teams.get(f.home_team_id)!,
        away: db.teams.get(f.away_team_id)!,
        date: f.kickoff,
        time: time(f.kickoff),
        tournament: db.snap.tournaments.find((x) => x.id === f.tournament_id)?.[`name_${lang}`] ?? "",
      }));
      d.homeT = db.home ?? undefined;
      break;
    }
    case "birthday": {
      const p = db.players.find((x) => x.id === src.player);
      if (!p) {
        d.blocked = "Выберите игрока.";
        return d;
      }
      if (!p.born) {
        d.blocked = "У игрока не указана дата рождения (раздел «Состав»).";
        return d;
      }
      d.player = p;
      const bd = nextBirthday(p.born);
      d.bdate = bd.toISOString();
      d.age = ageText(bd.getUTCFullYear() - Number(p.born.slice(0, 4)), lang);
      d.homeT = db.home ?? undefined;
      break;
    }
    case "pstats": {
      const st = db.pstats.find((x) => x.p.id === src.player);
      if (!st) {
        d.blocked = db.pstats.length ? "Выберите игрока." : "Статистики сезона в базе нет (этап 9). Её можно внести в «Составе» у игрока.";
        return d;
      }
      d.player = st.p;
      d.pst = st;
      d.club = db.teams.get(st.team);
      const t = mainLeague(db);
      d.tournament = t ? `${t[`name_${lang}`]} · ${t.season}` : "";
      if (!st.p.photo) d.missing.push("Разрешённого фото игрока нет — вместо фото показана эмблема клуба.");
      break;
    }
  }
  return d;
}
