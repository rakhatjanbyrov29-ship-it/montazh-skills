import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import crest from "../assets/squad/crest.webp";
import { clubLogo } from "../sports/clubs";
import { saveLang, savedLang } from "../squad/i18n";
import { emptySnapshot, manualProvider, publicClient, sportsConfigured, type SportsProvider } from "../sports/provider";
import { computeStandings, type Row } from "../sports/standings";
import {
  STAT_KEYS, hasScore, isLive, liveMinute,
  type Fixture, type FixtureDetail, type Lang, type LineupRow, type MatchEvent, type Side, type Snapshot, type Team, type Tournament,
} from "../sports/types";
import { dateLong, dayKey, evName, formLetter, formTitle, roundText, statName, timeText, tt } from "./i18n";

const LANGS: [Lang, string][] = [
  ["kk", "ҚАЗ"],
  ["ru", "РУС"],
  ["en", "ENG"],
];
const LIVE_POLL = 15_000; // подробности LIVE-матча
const REV_POLL = 60_000; // метка изменений, пока идёт или скоро начнётся матч
const provider: SportsProvider = manualProvider;

const teamName = (t: Team | undefined, l: Lang) => (t ? t[`name_${l}`] : "—");
const tourName = (t: Tournament | undefined, l: Lang) => (t ? t[`name_${l}`] : "");

/** Какой матч показать главным: LIVE «Кайсара» → любой LIVE → ближайший «Кайсара» → последний «Кайсара» → любой. */
function pickFeatured(fx: Fixture[], homeId: string | undefined): Fixture | undefined {
  const club = (f: Fixture) => !!homeId && (f.home_team_id === homeId || f.away_team_id === homeId);
  const now = Date.now();
  const playable = fx.filter((f) => f.status !== "cancelled");
  const next = (list: Fixture[]) => list.filter((f) => f.status === "scheduled" && Date.parse(f.kickoff) > now - 3 * 3600e3).sort((a, b) => a.kickoff.localeCompare(b.kickoff))[0];
  const last = (list: Fixture[]) => list.filter((f) => f.status === "finished").sort((a, b) => b.kickoff.localeCompare(a.kickoff))[0];
  const clubs = playable.filter(club);
  return clubs.find(isLive) ?? playable.find(isLive) ?? next(clubs) ?? last(clubs) ?? next(playable) ?? last(playable) ?? playable[0];
}

export function Match() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<string | null>(() => new URLSearchParams(location.search).get("m"));
  const [detail, setDetail] = useState<FixtureDetail | null>(null);
  const [, tick] = useState(0);
  const featuredRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = tt(lang, "doc");
    saveLang(lang);
  }, [lang]);

  const load = useCallback(async () => {
    if (!sportsConfigured) return setSnap(emptySnapshot);
    try {
      setSnap(await provider.snapshot());
      setFailed(false);
    } catch (e) {
      console.warn("[match] снимок не загружен", e);
      // в базе ещё нет шестого SQL-файла — просто пустой матч-центр, без сообщения об ошибке
      const code = (e as { code?: string })?.code;
      if (code === "PGRST202" || code === "42883") return setSnap(emptySnapshot);
      setFailed(true);
      setSnap((s) => s ?? emptySnapshot);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const teams = useMemo(() => new Map((snap?.teams ?? []).map((t) => [t.id, t])), [snap]);
  const homeClub = useMemo(() => snap?.teams.find((t) => t.home)?.id, [snap]);
  const featured = useMemo(() => {
    if (!snap) return undefined;
    return snap.fixtures.find((f) => f.id === chosen) ?? pickFeatured(snap.fixtures, homeClub);
  }, [snap, chosen, homeClub]);

  // подробности главного матча; при LIVE — опрос по версии (пустой ответ, если ничего не изменилось)
  const fid = featured?.id;
  const live = !!featured && (isLive(featured) || (featured.status === "scheduled" && Math.abs(Date.parse(featured.kickoff) - Date.now()) < 30 * 60e3));
  useEffect(() => {
    if (!fid || !sportsConfigured) return setDetail(null);
    let stop = false;
    let version = 0;
    setDetail(null);
    const pull = async () => {
      if (document.hidden) return;
      try {
        const d = await provider.fixture(fid, version);
        if (stop || !d) return;
        version = d.fixture.version;
        setDetail(d);
        // свежий счёт и статус — сразу в список матчей и таблицу
        setSnap((s) => (s ? { ...s, fixtures: s.fixtures.map((f) => (f.id === d.fixture.id ? d.fixture : f)) } : s));
      } catch (e) {
        console.warn("[match] матч не обновлён", e);
      }
    };
    void pull();
    if (!live) return () => void (stop = true);
    const t = setInterval(pull, LIVE_POLL);
    const vis = () => !document.hidden && void pull();
    document.addEventListener("visibilitychange", vis);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [fid, live]);

  // другие матчи: дешёвая метка изменений, только когда какой-то матч идёт или скоро начнётся
  const anyActive = useMemo(
    () => !!snap?.fixtures.some((f) => isLive(f) || (f.status === "scheduled" && Math.abs(Date.parse(f.kickoff) - Date.now()) < 3 * 3600e3)),
    [snap],
  );
  const rev = snap?.rev ?? 0;
  useEffect(() => {
    if (!anyActive || !sportsConfigured) return;
    const check = async () => {
      if (document.hidden) return;
      try {
        if ((await provider.revision()) > rev + 0.0005) void load();
      } catch {
        /* следующий раз */
      }
    };
    const t = setInterval(check, REV_POLL);
    const vis = () => !document.hidden && void check();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [anyActive, rev, load]);

  // минута идёт сама: перерисовка раз в 10 с, только при LIVE
  useEffect(() => {
    if (!featured || featured.status !== "live") return;
    const t = setInterval(() => tick((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, [featured]);

  const choose = (id: string) => {
    setChosen(id);
    const u = new URL(location.href);
    u.searchParams.set("m", id);
    history.replaceState(null, "", u);
    featuredRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  const fx = detail && featured && detail.fixture.id === featured.id ? detail.fixture : featured;
  return (
    <>
      <header className="bar">
        <a className="home" href="/" aria-label={tt(lang, "stadium")}>
          <img src={crest} alt="" width="30" height="36" />
          <span>KAISAR ARENA</span>
        </a>
        <nav className="links">
          <a href="/">{tt(lang, "stadium")}</a>
          <a href="/squad">{tt(lang, "squad")}</a>
          <a href="/clubs">{tt(lang, "clubs")}</a>
          <a href="/#tickets" className="cta">
            {tt(lang, "tickets")}
          </a>
        </nav>
        <div className="langs" role="group" aria-label="Language">
          {LANGS.map(([l, label]) => (
            <button key={l} className={l === lang ? "on" : ""} aria-pressed={l === lang} onClick={() => setLang(l)}>
              {label}
            </button>
          ))}
        </div>
      </header>

      <main>
        <section className="mhero">
          <img className="hero-mark" src={crest} alt="" aria-hidden />
          <h1>{tt(lang, "title")}</h1>
          <p>{tt(lang, "lead")}</p>
        </section>

        {!snap ? (
          <div className="skeleton" aria-busy="true" />
        ) : (
          <>
            {!sportsConfigured && <p className="notice">{tt(lang, "offline")}</p>}
            {failed && <p className="notice bad">{tt(lang, "error")}</p>}
            <section ref={featuredRef} className="featured-wrap" aria-label={tt(lang, "featured")}>
              {fx ? (
                <Featured f={fx} detail={detail?.fixture.id === fx.id ? detail : null} teams={teams} tour={snap.tournaments.find((t) => t.id === fx.tournament_id)} lang={lang} />
              ) : (
                <div className="empty big">
                  <img src={crest} alt="" width="64" height="77" />
                  <p>{tt(lang, "noMatches")}</p>
                </div>
              )}
            </section>
            <div className="cols">
              <Fixtures snap={snap} teams={teams} homeClub={homeClub} lang={lang} active={fx?.id} onPick={choose} />
              <Standings snap={snap} teams={teams} homeClub={homeClub} lang={lang} />
            </div>
          </>
        )}
      </main>

      <footer className="foot">
        <img src={crest} alt="" width="40" height="48" />
        <span>FC KAYSAR · KYZYLORDA · 1968</span>
      </footer>
    </>
  );
}

// ───────────────────────── эмблема ─────────────────────────

function Logo({ t, size = 56 }: { t: Team | undefined; size?: number }) {
  const src = t?.home ? t.logo : clubLogo(t?.id, t?.logo);
  if (src) return <img className="logo" src={src} alt="" width={size} height={size} loading="lazy" decoding="async" />;
  if (t?.home) return <img className="logo" src={crest} alt="" width={size} height={size} />;
  return (
    <span className="logo mono" style={{ width: size, height: size, background: t?.color ?? "#333", color: t?.ink ?? "#fff", fontSize: size * 0.3 }} aria-hidden>
      {t?.short ?? "?"}
    </span>
  );
}

// ───────────────────────── главный матч ─────────────────────────

function StatusBadge({ f, lang }: { f: Fixture; lang: Lang }) {
  if (f.status === "live") {
    const m = liveMinute(f);
    return (
      <span className="status live" aria-live="polite">
        <i className="pulse" aria-hidden />
        LIVE{m && <b>{m.extra ? `${m.min}+${m.extra}'` : `${m.min}'`}</b>}
      </span>
    );
  }
  if (f.status === "ht")
    return (
      <span className="status live">
        <i className="pulse" aria-hidden />
        {tt(lang, "ht")}
      </span>
    );
  if (f.status === "finished") return <span className="status">{tt(lang, "ft")}</span>;
  if (f.status === "postponed") return <span className="status warn">{tt(lang, "postponed")}</span>;
  if (f.status === "cancelled") return <span className="status warn">{tt(lang, "cancelled")}</span>;
  return <span className="status">{timeText(lang, f.kickoff)}</span>;
}

function Featured({ f, detail, teams, tour, lang }: { f: Fixture; detail: FixtureDetail | null; teams: Map<string, Team>; tour?: Tournament; lang: Lang }) {
  const [tab, setTab] = useState<"timeline" | "stats" | "lineups">("timeline");
  const home = teams.get(f.home_team_id);
  const away = teams.get(f.away_team_id);
  const scored = hasScore(f) && f.status !== "scheduled";
  const goals = (side: Side) =>
    (detail?.events ?? []).filter((e) => (e.kind === "goal" || e.kind === "pen_goal" ? e.side === side : e.kind === "own_goal" && e.side !== side));
  return (
    <article className={`featured ${isLive(f) ? "is-live" : ""}`}>
      <div className="f-top">
        <span>
          {tourName(tour, lang)}
          {f.round && ` · ${roundText(lang, f.round)}`}
        </span>
        <span>
          {dateLong(lang, f.kickoff)}
          {f.venue && ` · ${f.venue}`}
        </span>
      </div>
      <div className="board">
        <div className="side home">
          <Logo t={home} size={84} />
          <h2>{teamName(home, lang)}</h2>
          <Scorers list={goals("home")} />
        </div>
        <div className="score">
          <StatusBadge f={f} lang={lang} />
          <div className="nums" aria-label={scored ? `${f.home_score}:${f.away_score}` : undefined}>
            {scored ? (
              <>
                <span>{f.home_score}</span>
                <i>:</i>
                <span>{f.away_score}</span>
              </>
            ) : (
              <span className="vs">VS</span>
            )}
          </div>
          {f.home_pen !== null && f.away_pen !== null && (
            <small className="pens">
              {tt(lang, "pens")} {f.home_pen}:{f.away_pen}
            </small>
          )}
          {f.ticket_match_id && f.status === "scheduled" && (
            <a className="buy" href="/#tickets">
              {tt(lang, "buy")}
            </a>
          )}
        </div>
        <div className="side away">
          <Logo t={away} size={84} />
          <h2>{teamName(away, lang)}</h2>
          <Scorers list={goals("away")} />
        </div>
      </div>
      {isLive(f) && <p className="auto">{tt(lang, "auto")}</p>}
      <div className="ftabs" role="tablist">
        {(["timeline", "stats", "lineups"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {tt(lang, k)}
          </button>
        ))}
      </div>
      <div className="fpanel" role="tabpanel">
        {!detail ? (
          <div className="skeleton small" />
        ) : tab === "timeline" ? (
          <Timeline events={detail.events} f={f} lang={lang} />
        ) : tab === "stats" ? (
          <Stats detail={detail} lang={lang} />
        ) : (
          <Lineups detail={detail} teams={teams} lang={lang} />
        )}
      </div>
    </article>
  );
}

const mins = (e: Pick<MatchEvent, "minute" | "extra">) => (e.extra ? `${e.minute}+${e.extra}'` : `${e.minute}'`);

function Scorers({ list }: { list: MatchEvent[] }) {
  if (!list.length) return null;
  return (
    <ul className="scorers">
      {list.map((e) => (
        <li key={e.id}>
          {e.player || "—"} {mins(e)}
          {e.kind === "pen_goal" && " (P)"}
          {e.kind === "own_goal" && " (OG)"}
        </li>
      ))}
    </ul>
  );
}

// ───────────────────────── хронология ─────────────────────────

function EvIcon({ k }: { k: MatchEvent["kind"] }) {
  switch (k) {
    case "goal":
    case "pen_goal":
    case "own_goal":
      return (
        <svg viewBox="0 0 24 24" className={`ev-ic ball ${k === "own_goal" ? "og" : ""}`} aria-hidden>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 7l4 3-1.5 4.8h-5L8 10z" />
        </svg>
      );
    case "pen_miss":
      return (
        <svg viewBox="0 0 24 24" className="ev-ic miss" aria-hidden>
          <circle cx="12" cy="12" r="10" />
          <path d="M7 7l10 10M17 7L7 17" />
        </svg>
      );
    case "yellow":
      return <i className="ev-ic card yellow" aria-hidden />;
    case "red":
      return <i className="ev-ic card red" aria-hidden />;
    case "second_yellow":
      return <i className="ev-ic card second" aria-hidden />;
    case "sub":
      return (
        <svg viewBox="0 0 24 24" className="ev-ic sub" aria-hidden>
          <path className="in" d="M7 20V6m0 0l-4 4m4-4l4 4" />
          <path className="out" d="M17 4v14m0 0l-4-4m4 4l4-4" />
        </svg>
      );
    default:
      return <i className="ev-ic var">VAR</i>;
  }
}

function Timeline({ events, f, lang }: { events: MatchEvent[]; f: Fixture; lang: Lang }) {
  if (!events.length) return <p className="empty">{tt(lang, "noEvents")}</p>;
  // свежие события — сверху, как в LIVE-лентах; разделитель перерыва
  const list = [...events].reverse();
  const out: React.ReactNode[] = [];
  let shownHt = false;
  const showHt = f.status !== "scheduled" && events.some((e) => e.minute > 45);
  list.forEach((e) => {
    if (showHt && !shownHt && e.minute <= 45) {
      shownHt = true;
      out.push(
        <li key="ht" className="sep">
          {tt(lang, "ht")}
        </li>,
      );
    }
    const goal = e.kind === "goal" || e.kind === "pen_goal" || e.kind === "own_goal";
    out.push(
      <li key={e.id} className={`ev ${e.side} ${goal ? "goal" : ""}`}>
        <span className="min">{mins(e)}</span>
        <div className="what">
          <EvIcon k={e.kind} />
          <div>
            <b>{e.kind === "sub" ? e.player || "—" : e.player || evName(lang, e.kind)}</b>
            <small>
              {e.kind === "sub"
                ? `↓ ${e.player2 || "—"}`
                : [evName(lang, e.kind), e.kind === "goal" && e.player2 ? `${tt(lang, "assist")}: ${e.player2}` : "", e.note].filter(Boolean).join(" · ")}
            </small>
          </div>
        </div>
      </li>,
    );
  });
  return <ol className="timeline">{out}</ol>;
}

// ───────────────────────── статистика ─────────────────────────

function Stats({ detail, lang }: { detail: FixtureDetail; lang: Lang }) {
  const h = detail.stats.find((s) => s.side === "home");
  const a = detail.stats.find((s) => s.side === "away");
  const keys = STAT_KEYS.filter((k) => h?.[k] != null || a?.[k] != null);
  if (!keys.length) return <p className="empty">{tt(lang, "noStats")}</p>;
  return (
    <ul className="stats">
      {keys.map((k) => {
        const hv = h?.[k] ?? 0;
        const av = a?.[k] ?? 0;
        const sum = hv + av || 1;
        const suf = k === "possession" ? "%" : "";
        return (
          <li key={k}>
            <div className="st-row">
              <b className={hv > av ? "lead" : ""}>{h?.[k] ?? "—"}{h?.[k] != null && suf}</b>
              <span>{statName(lang, k)}</span>
              <b className={av > hv ? "lead" : ""}>{a?.[k] ?? "—"}{a?.[k] != null && suf}</b>
            </div>
            <div className="bars" aria-hidden>
              <i className="h" style={{ "--v": hv / sum } as React.CSSProperties} />
              <i className="a" style={{ "--v": av / sum } as React.CSSProperties} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ───────────────────────── составы и схема ─────────────────────────

/** Координаты игроков на поле по схеме (например 4-3-3). Хозяева — снизу, гости — сверху (зеркально). */
function placeOnPitch(rows: LineupRow[], formation: string | null, side: Side) {
  const lines = formation ? [1, ...formation.split("-").map(Number)] : null;
  if (!lines || lines.reduce((s, n) => s + n, 0) !== rows.length) return null;
  const pts: { r: LineupRow; x: number; y: number }[] = [];
  let i = 0;
  lines.forEach((n, li) => {
    const frac = li / (lines.length - 1); // 0 — вратарь, 1 — нападение
    const y = side === "home" ? 90 - frac * 37 : 10 + frac * 37;
    for (let k = 0; k < n; k++) {
      const x = ((k + 1) / (n + 1)) * 100;
      pts.push({ r: rows[i++], x: side === "home" ? x : 100 - x, y });
    }
  });
  return pts;
}

/** Ссылки на страницы футболистов: какой строке состава соответствует игрок из базы (заполняет редактор). */
function useLineupPlayers(fixtureId: string, rows: number) {
  const [map, setMap] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!sportsConfigured || !rows) return;
    let stop = false;
    publicClient()
      .then((db) => db.from("fixture_lineups").select("id,player_id").eq("fixture_id", fixtureId).not("player_id", "is", null))
      .then((r) => !stop && !r.error && setMap(new Map((r.data as { id: string; player_id: string }[]).map((x) => [x.id, x.player_id]))))
      .catch(() => undefined);
    return () => void (stop = true);
  }, [fixtureId, rows]);
  return map;
}
function PName({ r, ids }: { r: LineupRow; ids: Map<string, string> }) {
  const pid = ids.get(r.id);
  return pid ? <a className="pl-link" href={`/player/${pid}`}>{r.name}</a> : <>{r.name}</>;
}

function Lineups({ detail, teams, lang }: { detail: FixtureDetail; teams: Map<string, Team>; lang: Lang }) {
  const f = detail.fixture;
  const ids = useLineupPlayers(f.id, detail.lineups.length);
  const of = (side: Side, starter: boolean) => detail.lineups.filter((l) => l.side === side && l.starter === starter).sort((a, b) => a.slot - b.slot);
  if (!detail.lineups.length) return <p className="empty">{tt(lang, "noLineups")}</p>;
  const hs = of("home", true);
  const as = of("away", true);
  const hp = placeOnPitch(hs, f.home_formation, "home");
  const ap = placeOnPitch(as, f.away_formation, "away");
  const home = teams.get(f.home_team_id);
  const away = teams.get(f.away_team_id);
  return (
    <div className="lineups">
      {(hp || ap) && (
        <div className="pitch" role="img" aria-label={`${tt(lang, "formation")}: ${f.home_formation ?? "—"} / ${f.away_formation ?? "—"}`}>
          <svg viewBox="0 0 68 105" preserveAspectRatio="none" aria-hidden>
            <rect x="1" y="1" width="66" height="103" />
            <line x1="1" y1="52.5" x2="67" y2="52.5" />
            <circle cx="34" cy="52.5" r="9.15" />
            <rect x="13.84" y="1" width="40.32" height="16.5" />
            <rect x="13.84" y="87.5" width="40.32" height="16.5" />
            <rect x="24.84" y="1" width="18.32" height="5.5" />
            <rect x="24.84" y="98.5" width="18.32" height="5.5" />
          </svg>
          <span className="fm top">{teamName(away, lang)} · {f.away_formation ?? "—"}</span>
          <span className="fm bottom">{teamName(home, lang)} · {f.home_formation ?? "—"}</span>
          {[...(hp ?? []).map((p) => ({ ...p, s: "home" })), ...(ap ?? []).map((p) => ({ ...p, s: "away" }))].map((p) => (
            <span key={p.r.id} className={`dot ${p.s}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              <b>{p.r.number ?? ""}</b>
              <small>{p.r.name.split(" ").slice(-1)[0]}</small>
            </span>
          ))}
        </div>
      )}
      <div className="lists">
        {(["home", "away"] as const).map((s) => (
          <div key={s} className={`list ${s}`}>
            <h4>
              <Logo t={s === "home" ? home : away} size={22} /> {teamName(s === "home" ? home : away, lang)}
              {(s === "home" ? f.home_formation : f.away_formation) && <em>{s === "home" ? f.home_formation : f.away_formation}</em>}
            </h4>
            {!of(s, true).length && !of(s, false).length && <p className="empty">{tt(lang, "noLineups")}</p>}
            {of(s, true).length > 0 && <h5>{tt(lang, "starting")}</h5>}
            <ul>{of(s, true).map((r) => <li key={r.id}><b>{r.number ?? ""}</b><PName r={r} ids={ids} /></li>)}</ul>
            {of(s, false).length > 0 && (
              <>
                <h5>{tt(lang, "bench")}</h5>
                <ul className="bench">{of(s, false).map((r) => <li key={r.id}><b>{r.number ?? ""}</b><PName r={r} ids={ids} /></li>)}</ul>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ───────────────────────── матчи ─────────────────────────

function Fixtures({ snap, teams, homeClub, lang, active, onPick }: { snap: Snapshot; teams: Map<string, Team>; homeClub?: string; lang: Lang; active?: string; onPick: (id: string) => void }) {
  const [mode, setMode] = useState<"upcoming" | "results">(() => (snap.fixtures.some((f) => f.status === "scheduled" || isLive(f)) ? "upcoming" : "results"));
  const [only, setOnly] = useState(true);
  const list = snap.fixtures
    .filter((f) => !only || !homeClub || f.home_team_id === homeClub || f.away_team_id === homeClub)
    .filter((f) => (mode === "upcoming" ? f.status === "scheduled" || isLive(f) || f.status === "postponed" : f.status === "finished" || f.status === "cancelled"))
    .sort((a, b) => (mode === "upcoming" ? a.kickoff.localeCompare(b.kickoff) : b.kickoff.localeCompare(a.kickoff)))
    .slice(0, 40);
  const days: [string, Fixture[]][] = [];
  for (const f of list) {
    const k = dayKey(f.kickoff);
    const last = days[days.length - 1];
    if (last && last[0] === k) last[1].push(f);
    else days.push([k, [f]]);
  }
  return (
    <section className="panel fixtures" aria-labelledby="h-fx">
      <div className="p-head">
        <h2 id="h-fx">{tt(lang, "matches")}</h2>
        <div className="chips">
          <button className={only ? "on" : ""} aria-pressed={only} onClick={() => setOnly(true)}>{tt(lang, "club")}</button>
          <button className={!only ? "on" : ""} aria-pressed={!only} onClick={() => setOnly(false)}>{tt(lang, "all")}</button>
        </div>
      </div>
      <div className="seg" role="tablist">
        {(["upcoming", "results"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
            {tt(lang, m)}
          </button>
        ))}
      </div>
      {!days.length ? (
        <p className="empty">{tt(lang, "noMatches")}</p>
      ) : (
        days.map(([k, fs]) => (
          <div key={k} className="day">
            <h3>{dateLong(lang, fs[0].kickoff)}</h3>
            <ul>
              {fs.map((f) => {
                const h = teams.get(f.home_team_id);
                const a = teams.get(f.away_team_id);
                const sc = hasScore(f) && f.status !== "scheduled";
                const hw = sc && f.home_score! > f.away_score!;
                const aw = sc && f.away_score! > f.home_score!;
                return (
                  <li key={f.id}>
                    <button className={`fx ${isLive(f) ? "live" : ""} ${active === f.id ? "on" : ""}`} onClick={() => onPick(f.id)}>
                      <span className="when"><StatusBadge f={f} lang={lang} /></span>
                      <span className={`t ${hw ? "w" : ""} ${h?.home ? "club" : ""}`}><Logo t={h} size={22} />{teamName(h, lang)}</span>
                      <span className="sc">{sc ? `${f.home_score} : ${f.away_score}` : "–"}</span>
                      <span className={`t ${aw ? "w" : ""} ${a?.home ? "club" : ""}`}><Logo t={a} size={22} />{teamName(a, lang)}</span>
                      {f.status === "finished" && !f.confirmed && <span className="unconf" title="?">·</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

// ───────────────────────── таблица ─────────────────────────

function Standings({ snap, teams, homeClub, lang }: { snap: Snapshot; teams: Map<string, Team>; homeClub?: string; lang: Lang }) {
  const leagues = snap.tournaments.filter((t) => t.kind === "league");
  const [tid, setTid] = useState(() => (leagues.find((t) => t.is_main) ?? leagues[0])?.id);
  const tour = leagues.find((t) => t.id === tid) ?? leagues[0];
  const rows: Row[] = useMemo(
    () =>
      tour
        ? computeStandings({
            tournament: tour.id,
            teams: snap.tteams.filter(([t]) => t === tour.id).map(([, team]) => team),
            fixtures: snap.fixtures,
            adjust: snap.adjust,
            rules: tour.rules,
          })
        : [],
    [snap, tour],
  );
  const zone = (pos: number) => tour?.rules.zones?.find((z) => pos >= z.from && pos <= z.to);
  const adj = snap.adjust.filter((a) => a.t === tour?.id);
  return (
    <section className="panel table" aria-labelledby="h-tb">
      <div className="p-head">
        <h2 id="h-tb">{tt(lang, "standings")}</h2>
        {leagues.length > 1 ? (
          <select value={tour?.id} onChange={(e) => setTid(e.target.value)} aria-label={tt(lang, "standings")}>
            {leagues.map((t) => <option key={t.id} value={t.id}>{tourName(t, lang)} {t.season}</option>)}
          </select>
        ) : (
          tour && <span className="season">{tourName(tour, lang)} · {tour.season}</span>
        )}
      </div>
      {!rows.length ? (
        <p className="empty">{tt(lang, "noTeams")}</p>
      ) : (
        <div className="tscroll">
          <table>
            <thead>
              <tr>
                <th className="n">#</th>
                <th className="tm">{tt(lang, "team")}</th>
                <th title={tt(lang, "p")}>{tt(lang, "p")}</th>
                <th>{tt(lang, "w")}</th>
                <th>{tt(lang, "d")}</th>
                <th>{tt(lang, "l")}</th>
                <th className="hide-s">{tt(lang, "goals")}</th>
                <th>{tt(lang, "gd")}</th>
                <th className="pts">{tt(lang, "pts")}</th>
                <th className="frm">{tt(lang, "form")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const t = teams.get(r.team);
                const z = zone(r.pos);
                return (
                  <tr key={r.team} className={`${r.team === homeClub ? "club" : ""} ${z ? `z-${z.kind}` : ""}`}>
                    <td className="n"><span>{r.pos}</span></td>
                    <td className="tm"><a className="tm-link" href={`/club/${encodeURIComponent(r.team)}`} title={teamName(t, lang)}><Logo t={t} size={22} /><span>{teamName(t, lang)}</span></a>{r.adj !== 0 && <sup title={tt(lang, "adj")}>*</sup>}</td>
                    <td>{r.p}</td>
                    <td>{r.w}</td>
                    <td>{r.d}</td>
                    <td>{r.l}</td>
                    <td className="hide-s">{r.gf}:{r.ga}</td>
                    <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                    <td className="pts">{r.pts}</td>
                    <td className="frm">
                      <span className="form">
                        {r.form.map((m, i) => (
                          <i key={m.fixture} className={`${m.r} ${i === r.form.length - 1 ? "last" : ""}`} title={formTitle(lang, m.r)}>{formLetter(lang, m.r)}</i>
                        ))}
                        {Array.from({ length: 5 - r.form.length }, (_, i) => <i key={`e${i}`} className="E" aria-hidden />)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">
        {tt(lang, "tableNote")}
        {adj.map((a, i) => (
          <span key={i}> * {teamName(teams.get(a.team), lang)}: {a.points > 0 ? `+${a.points}` : a.points} — {a.reason}.</span>
        ))}
      </p>
    </section>
  );
}
