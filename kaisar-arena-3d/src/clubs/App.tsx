/**
 * Клубы и футболисты КПЛ: /clubs (все клубы и поиск), /club/<id> (клуб), /player/<id> (футболист).
 * Одна страница: данные загружаются один раз, переходы — без перезагрузки.
 */
import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import crest from "../assets/squad/crest.webp";
import { ageOf, LINES, natName, type Lang, type Line } from "../squad/players";
import { fold, kaisarPhoto, loadDB, playerMatches, sameMan, searchKey, statTours, type CDB, type CPlayer, type CStat, type CTeam, type PMatch } from "./data";
import { ageText, dateShort, dateText, lineName, num, saveLang, savedLang, tt } from "./i18n";

const LANGS: [Lang, string][] = [
  ["kk", "ҚАЗ"],
  ["ru", "РУС"],
  ["en", "ENG"],
];

// ───────────────────────── маршруты ─────────────────────────

type Route = { v: "hub" } | { v: "club"; id: string; tab: Tab } | { v: "player"; id: string };
type Tab = "squad" | "stats" | "archive";
function parse(): Route {
  const parts = location.pathname.replace(/\.html$/, "").split("/").filter(Boolean);
  const q = new URLSearchParams(location.search);
  if (parts[0] === "club" && parts[1]) return { v: "club", id: decodeURIComponent(parts[1]), tab: (["stats", "archive"].includes(q.get("tab") ?? "") ? q.get("tab") : "squad") as Tab };
  if (parts[0] === "player" && parts[1]) return { v: "player", id: decodeURIComponent(parts[1]) };
  if (q.get("club")) return { v: "club", id: q.get("club")!, tab: "squad" };
  if (q.get("player")) return { v: "player", id: q.get("player")! };
  return { v: "hub" };
}
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function go(href: string, e?: MouseEvent) {
  if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) return;
  e?.preventDefault();
  const swap = () => {
    history.pushState(null, "", href);
    window.dispatchEvent(new Event("route"));
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const d = document as Document & { startViewTransition?: (f: () => void) => unknown };
  if (d.startViewTransition && !reduced()) d.startViewTransition(swap);
  else swap();
}
function A({ href, className, style, children, label }: { href: string; className?: string; style?: CSSProperties; children: ReactNode; label?: string }) {
  return (
    <a href={href} className={className} style={style} aria-label={label} onClick={(e) => go(href, e)}>
      {children}
    </a>
  );
}
export const clubHref = (id: string) => `/club/${encodeURIComponent(id)}`;
export const playerHref = (id: string) => `/player/${encodeURIComponent(id)}`;

// ───────────────────────── приложение ─────────────────────────

export function App() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [route, setRoute] = useState<Route>(parse);
  const [db, setDb] = useState<CDB | null>(null);
  const [fail, setFail] = useState<"" | "offline" | "error">("");

  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener("popstate", on);
    window.addEventListener("route", on);
    return () => {
      window.removeEventListener("popstate", on);
      window.removeEventListener("route", on);
    };
  }, []);
  useEffect(() => {
    loadDB()
      .then(setDb)
      .catch((e) => {
        console.warn("[clubs] данные не загружены", e);
        setFail((e as Error)?.message === "offline" ? "offline" : "error");
      });
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    saveLang(lang);
  }, [lang]);

  // заголовок вкладки
  useEffect(() => {
    if (route.v === "club" && db?.teams.get(route.id)) document.title = `${db.teams.get(route.id)!.name[lang]} — ${tt(lang, "clubs")} · KAISAR ARENA`;
    else if (route.v === "player" && db?.byId.get(route.id)) {
      const p = db.byId.get(route.id)!;
      document.title = `${p.first[lang]} ${p.last[lang]} — ${db.teams.get(p.team)?.name[lang] ?? ""} · KAISAR ARENA`;
    } else document.title = tt(lang, "docHub");
  }, [route, db, lang]);

  // цвет клуба на всей странице
  const team = !db ? undefined : route.v === "club" ? db.teams.get(route.id) : route.v === "player" ? db.teams.get(db.byId.get(route.id)?.team ?? "") : undefined;
  const accent = team ? accentOf(team) : "#d71920";
  const accentInk = inkOn(accent);

  return (
    <div className="app" style={{ "--club": accent, "--club-ink": accentInk } as CSSProperties}>
      <header className="bar">
        <A className="home" href="/" label={tt(lang, "stadium")}>
          <img src={crest} alt="" width="30" height="36" />
          <span>KAISAR ARENA</span>
        </A>
        <nav className="links">
          <a href="/match">{tt(lang, "match")}</a>
          <A href="/clubs" className={route.v === "hub" ? "on" : ""}>{tt(lang, "clubs")}</A>
          <a href="/#tickets" className="cta">{tt(lang, "tickets")}</a>
        </nav>
        <div className="langs" role="group" aria-label="Language">
          {LANGS.map(([l, label]) => (
            <button key={l} className={l === lang ? "on" : ""} aria-pressed={l === lang} onClick={() => setLang(l)}>
              {label}
            </button>
          ))}
        </div>
      </header>

      <main key={route.v + (route.v !== "hub" ? route.id : "")} className="view">
        {fail ? (
          <p className="notice">{tt(lang, fail)}</p>
        ) : !db ? (
          <div className="skel" aria-busy="true"><span>{tt(lang, "loading")}</span></div>
        ) : route.v === "club" ? (
          <ClubView db={db} id={route.id} tab={route.tab} lang={lang} />
        ) : route.v === "player" ? (
          <PlayerView db={db} id={route.id} lang={lang} />
        ) : (
          <Hub db={db} lang={lang} />
        )}
      </main>

      <footer className="foot">
        <img src={crest} alt="" width="40" height="48" />
        <span>KAISAR ARENA · KYZYLORDA</span>
      </footer>
    </div>
  );
}

/** Слишком тёмный цвет клуба на чёрном фоне не виден — осветляем только акцент, сам цвет клуба не меняем. */
function accentOf(t: CTeam) {
  const hex = /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : "#d71920";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum > 0.16) return hex;
  const ink = /^#[0-9a-f]{6}$/i.test(t.ink) ? t.ink : "#ffffff";
  const [ir, ig, ib] = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
  const inkLum = (0.2126 * ir + 0.7152 * ig + 0.0722 * ib) / 255;
  if (inkLum < 0.9 && inkLum > 0.2) return ink; // цветной второй цвет клуба (например, голубой у «Каспия»)
  const mix = (c: number) => Math.round(c + (255 - c) * 0.45);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/** Цвет текста на фоне акцента: чёрный или белый — что читается лучше. */
function inkOn(c: string) {
  const m = c.match(/\d+/g);
  const [r, g, b] = c.startsWith("#") ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : (m ?? ["0", "0", "0"]).map(Number);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#111" : "#fff";
}

// ───────────────────────── мелкие части ─────────────────────────

function Crest({ t, size = 48 }: { t: CTeam | undefined; size?: number }) {
  if (t?.logo) return <img className="crest" src={t.logo} alt="" width={size} height={size} loading="lazy" decoding="async" />;
  return (
    <span className="crest mono" style={{ width: size, height: size, background: t?.color ?? "#333", color: t?.ink ?? "#fff", fontSize: size * 0.3 }} aria-hidden>
      {t?.short ?? "?"}
    </span>
  );
}

/** Портрет: фото из базы или вшитое фото «Кайсара»; иначе — нейтральная заглушка с номером в цвете клуба. */
function Portrait({ p, t, lang, big = false }: { p: CPlayer; t?: CTeam; lang: Lang; big?: boolean }) {
  const [ok, setOk] = useState(false);
  const small = t?.home && !p.photo?.startsWith("data:") ? kaisarPhoto(p.no, true) : null;
  if (p.photo)
    return (
      <img
        className={`portrait ${ok ? "ready" : ""}`}
        src={big || !small ? p.photo : small}
        srcSet={!big && small ? `${small} 1x, ${p.photo} 2x` : undefined}
        alt={`${p.first[lang]} ${p.last[lang]}`}
        loading="lazy"
        decoding="async"
        onLoad={() => setOk(true)}
        ref={(el) => void (el?.complete && el.naturalWidth && !ok && setOk(true))}
      />
    );
  return (
    <svg className="portrait ph" viewBox="0 0 200 220" role="img" aria-label={tt(lang, "photoNote")}>
      <defs>
        <linearGradient id={`g-${p.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="rgba(255,255,255,.16)" />
          <stop offset="1" stopColor="rgba(255,255,255,.04)" />
        </linearGradient>
      </defs>
      <circle cx="100" cy="78" r="38" fill={`url(#g-${p.id})`} />
      <path d="M28 220c4-52 34-86 72-86s68 34 72 86z" fill={`url(#g-${p.id})`} />
    </svg>
  );
}

const age = (born: string | null, lang: Lang) => (born ? ageText(lang, ageOf(born)) : "");
const natText = (code: string | null, lang: Lang) => (code ? natName(code)[lang] : tt(lang, "unknown"));
const flag = (code: string | null) =>
  code && /^[a-z]{2}$/.test(code) ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "";

function PlayerCard({ p, t, lang, i, stat }: { p: CPlayer; t?: CTeam; lang: Lang; i: number; stat?: CStat }) {
  return (
    <li className="pc" style={{ "--i": i } as CSSProperties}>
      <A href={playerHref(p.id)} className="pc-in" label={`${p.first[lang]} ${p.last[lang]}`}>
        <div className="pc-stage">
          <span className="pc-num" aria-hidden>{p.no ?? ""}</span>
          <Portrait p={p} t={t} lang={lang} />
        </div>
        <div className="pc-meta">
          <h3>
            <span>{p.first[lang]}</span>
            <b>{p.last[lang]}</b>
          </h3>
          <p className="pc-pos">
            {p.no !== null && <span className="no">{p.no}</span>}
            {p.pos[lang]}
          </p>
          <p className="pc-sub">
            <span title={natText(p.nat, lang)}>{flag(p.nat)} {natText(p.nat, lang)}</span>
            {p.born && <span>{age(p.born, lang)}</span>}
          </p>
          {stat && (
            <p className="pc-stat" aria-label={tt(lang, "seasonStats")}>
              <span><b>{stat.games}</b>{tt(lang, "gShort")}</span>
              <span><b>{stat.goals}</b>{tt(lang, "goalShort")}</span>
              <span><b>{stat.assists}</b>{tt(lang, "astShort")}</span>
            </p>
          )}
        </div>
      </A>
    </li>
  );
}

// ───────────────────────── все клубы + поиск ─────────────────────────

const PAGE = 40;
function Hub({ db, lang }: { db: CDB; lang: Lang }) {
  const tours = statTours(db);
  const q0 = new URLSearchParams(location.search);
  const [q, setQ] = useState(q0.get("q") ?? "");
  const [club, setClub] = useState(q0.get("c") ?? "");
  const [line, setLine] = useState<Line | "">((q0.get("pos") as Line) ?? "");
  const [tour, setTour] = useState(q0.get("s") ?? tours[0]?.id ?? "");
  const [status, setStatus] = useState<"current" | "archive" | "everyone">((q0.get("st") as "current") ?? "current");
  const [shown, setShown] = useState(PAGE);

  // фильтры — в адресе страницы, чтобы ссылкой можно было поделиться
  useEffect(() => {
    const u = new URL(location.href);
    const set = (k: string, v: string, def = "") => (v && v !== def ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    set("q", q.trim());
    set("c", club);
    set("pos", line);
    set("s", tour, tours[0]?.id ?? "");
    set("st", status, "current");
    history.replaceState(null, "", u);
    setShown(PAGE);
  }, [q, club, line, tour, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const keys = useMemo(() => new Map(db.players.map((p) => [p.id, searchKey(p)])), [db]);
  const clubIds = useMemo(() => new Set(db.clubs.map((c) => c.id)), [db]);
  const list = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    let res = db.players.filter((p) => clubIds.has(p.team) || db.teams.get(p.team)?.home);
    if (status === "current") res = res.filter((p) => p.active);
    if (status === "archive") res = res.filter((p) => !p.active);
    if (status === "everyone") {
      // один человек — одна строка: берём актуальный клуб
      const seen = new Map<string, CPlayer>();
      for (const p of res) {
        const k = p.ext ?? p.id;
        const prev = seen.get(k);
        if (!prev || (!prev.active && p.active)) seen.set(k, p);
      }
      res = [...seen.values()];
    }
    if (club) res = res.filter((p) => p.team === club);
    if (line) res = res.filter((p) => p.line === line);
    if (words.length) res = res.filter((p) => words.every((w) => keys.get(p.id)!.includes(w)));
    const st = (p: CPlayer) => db.statOf.get(p.id)?.get(tour);
    return res.sort((a, b) => (st(b)?.minutes ?? -1) - (st(a)?.minutes ?? -1) || a.last.ru.localeCompare(b.last.ru, "ru"));
  }, [db, q, club, line, tour, status, keys, clubIds]);

  const count = (id: string) => db.players.filter((p) => p.team === id && p.active).length;
  return (
    <>
      <section className="hub-hero">
        <div className="hub-glow" aria-hidden />
        <h1>{tt(lang, "hubTitle")}</h1>
        <p>{tt(lang, "hubLead")}</p>
        {db.legacy && <p className="notice soft">{tt(lang, "legacy")}</p>}
      </section>

      <section className="clubs-grid" aria-label={tt(lang, "clubs")}>
        {db.clubs.map((c, i) => (
          <A key={c.id} href={clubHref(c.id)} className="club-tile" style={{ "--c": accentOf(c), "--i": i } as CSSProperties} label={c.name[lang]}>
            <Crest t={c} size={64} />
            <span className="ct-name">{c.name[lang]}</span>
            <span className="ct-n">{count(c.id) ? `${count(c.id)} ${tt(lang, "players")}` : "—"}</span>
          </A>
        ))}
      </section>

      <section className="finder" aria-labelledby="h-find">
        <h2 id="h-find">{tt(lang, "search")}</h2>
        <div className="filters">
          <label className="search">
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            <input type="search" value={q} placeholder={tt(lang, "searchPh")} aria-label={tt(lang, "search")} onChange={(e) => setQ(e.target.value)} />
          </label>
          <select value={club} onChange={(e) => setClub(e.target.value)} aria-label={tt(lang, "clubs")}>
            <option value="">{tt(lang, "allClubs")}</option>
            {db.clubs.map((c) => <option key={c.id} value={c.id}>{c.name[lang]}</option>)}
          </select>
          <select value={tour} onChange={(e) => setTour(e.target.value)} aria-label={tt(lang, "season")}>
            {!tours.length && <option value="">{tt(lang, "noSeason")}</option>}
            {tours.map((t) => <option key={t.id} value={t.id}>{t.name[lang]} · {t.season}</option>)}
          </select>
          <div className="chips" role="group" aria-label={tt(lang, "pos")}>
            {(["", ...LINES] as const).map((l) => (
              <button key={l || "all"} className={line === l ? "on" : ""} aria-pressed={line === l} onClick={() => setLine(l)}>
                {l ? lineName(lang, l) : tt(lang, "allPos")}
              </button>
            ))}
          </div>
          <div className="chips" role="group" aria-label={tt(lang, "status")}>
            {(["current", "archive", "everyone"] as const).map((s) => (
              <button key={s} className={status === s ? "on" : ""} aria-pressed={status === s} onClick={() => setStatus(s)}>
                {tt(lang, s)}
              </button>
            ))}
          </div>
        </div>
        <p className="found" aria-live="polite">{tt(lang, "found")}: <b>{list.length}</b></p>
        {!list.length ? (
          <p className="empty">{tt(lang, "nothing")}</p>
        ) : (
          <>
            <ul className="rows">
              {list.slice(0, shown).map((p) => {
                const t = db.teams.get(p.team);
                const s = db.statOf.get(p.id)?.get(tour);
                return (
                  <li key={p.id}>
                    <A href={playerHref(p.id)} className={`prow ${p.active ? "" : "gone"}`} style={{ "--c": t ? accentOf(t) : undefined } as CSSProperties}>
                      <span className="pr-no">{p.no ?? "—"}</span>
                      <span className="pr-who">
                        <b>{p.first[lang]} {p.last[lang]}</b>
                        <small>
                          <Crest t={t} size={16} /> {t?.name[lang]} · {p.pos[lang]}{!p.active && ` · ${tt(lang, "left")}`}
                        </small>
                      </span>
                      <span className="pr-st">
                        {s ? (
                          <>
                            <span><b>{s.games}</b><i>{tt(lang, "gShort")}</i></span>
                            <span><b>{s.goals}</b><i>{tt(lang, "goalShort")}</i></span>
                            <span className="hide-s"><b>{s.assists}</b><i>{tt(lang, "astShort")}</i></span>
                            <span className="hide-s"><b>{num(s.minutes)}</b><i>{tt(lang, "minShort")}</i></span>
                          </>
                        ) : (
                          <span className="dim">—</span>
                        )}
                      </span>
                    </A>
                  </li>
                );
              })}
            </ul>
            {shown < list.length && (
              <button className="more" onClick={() => setShown((n) => n + PAGE)}>
                {tt(lang, "more")} · {list.length - shown}
              </button>
            )}
          </>
        )}
      </section>
    </>
  );
}

// ───────────────────────── страница клуба ─────────────────────────

type SortKey = "games" | "minutes" | "goals" | "assists" | "yellow" | "red";
function ClubView({ db, id, tab: tab0, lang }: { db: CDB; id: string; tab: Tab; lang: Lang }) {
  const t = db.teams.get(id);
  const [tab, setTab] = useState<Tab>(tab0);
  const tours = statTours(db);
  const [tour, setTour] = useState(tours[0]?.id ?? "");
  const [sort, setSort] = useState<SortKey>("minutes");
  const all = db.players.filter((p) => p.team === id);
  const squad = all.filter((p) => p.active);
  const archive = all.filter((p) => !p.active);
  const st = (p: CPlayer) => db.statOf.get(p.id)?.get(tour);

  const pick = (x: Tab) => {
    setTab(x);
    const u = new URL(location.href);
    if (x === "squad") u.searchParams.delete("tab");
    else u.searchParams.set("tab", x);
    history.replaceState(null, "", u);
  };
  if (!t) return <NotFound lang={lang} />;

  const born = squad.filter((p) => p.born);
  const avg = born.length ? born.reduce((a, p) => a + ageOf(p.born!), 0) / born.length : null;
  const foreign = squad.filter((p) => p.nat && p.nat !== "kz").length;
  const withStats = all.filter((p) => st(p));
  const goals = withStats.length ? withStats.reduce((a, p) => a + st(p)!.goals, 0) : null;
  let order = 0;

  return (
    <>
      <section className="club-hero">
        <div className="ch-bg" aria-hidden />
        <Crest t={t} size={150} />
        <div className="ch-text">
          <A href="/clubs" className="back">← {tt(lang, "back")}</A>
          <h1>{t.name[lang]}</h1>
          <ul className="kpis">
            <li><b>{squad.length || "—"}</b>{tt(lang, "players")}</li>
            <li><b>{squad.length ? foreign : "—"}</b>{tt(lang, "foreign")}</li>
            <li><b>{avg !== null ? avg.toFixed(1).replace(".", lang === "en" ? "." : ",") : "—"}</b>{tt(lang, "avgAge")}</li>
            <li><b>{goals ?? "—"}</b>{tt(lang, "goalsSeason")}</li>
          </ul>
          {t.home && <a className="to-squad" href="/squad">{tt(lang, "squad")} →</a>}
        </div>
      </section>

      <nav className="tabs" aria-label={t.name[lang]}>
        {(["squad", "stats", "archive"] as const).map((x) => (
          <button key={x} className={tab === x ? "on" : ""} aria-current={tab === x} onClick={() => pick(x)}>
            {tt(lang, `${x}Tab` as "squadTab")}
            <span className="n">{x === "squad" ? squad.length : x === "archive" ? archive.length : withStats.length}</span>
          </button>
        ))}
        {tab !== "squad" && tours.length > 1 && (
          <select value={tour} onChange={(e) => setTour(e.target.value)} aria-label={tt(lang, "season")}>
            {tours.map((x) => <option key={x.id} value={x.id}>{x.name[lang]} · {x.season}</option>)}
          </select>
        )}
      </nav>

      {tab === "squad" &&
        (!squad.length ? (
          <p className="empty pad">{tt(lang, "noSquad")}</p>
        ) : (
          LINES.map((l) => {
            const list = squad.filter((p) => p.line === l).sort((a, b) => (a.no ?? 999) - (b.no ?? 999));
            if (!list.length) return null;
            return (
              <section key={l} className="line" aria-labelledby={`h-${l}`}>
                <h2 id={`h-${l}`}>{lineName(lang, l)} <span>{list.length}</span></h2>
                <ul className="pgrid">
                  {list.map((p) => <PlayerCard key={p.id} p={p} t={t} lang={lang} i={order++} stat={st(p)} />)}
                </ul>
              </section>
            );
          })
        ))}

      {tab === "stats" && (
        <section className="line">
          {!withStats.length ? (
            <p className="empty">{tt(lang, "noStats")}</p>
          ) : (
            <div className="tscroll">
              <table className="stbl">
                <thead>
                  <tr>
                    <th className="pl">{tt(lang, "player")}</th>
                    {(["games", "minutes", "goals", "assists", "yellow", "red"] as const).map((k) => (
                      <th key={k} className={sort === k ? "on" : ""} aria-sort={sort === k ? "descending" : "none"}>
                        <button onClick={() => setSort(k)} title={tt(lang, k)}>
                          {tt(lang, ({ games: "gShort", minutes: "minShort", goals: "goalShort", assists: "astShort", yellow: "yShort", red: "rShort" } as const)[k])}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {withStats
                    .sort((a, b) => st(b)![sort] - st(a)![sort] || st(b)!.minutes - st(a)!.minutes)
                    .map((p) => {
                      const s = st(p)!;
                      return (
                        <tr key={p.id} className={p.active ? "" : "gone"}>
                          <td className="pl">
                            <A href={playerHref(p.id)}>
                              <span className="no">{p.no ?? "—"}</span>
                              <span>{p.first[lang]} <b>{p.last[lang]}</b>{!p.active && <em> · {tt(lang, "left")}</em>}</span>
                            </A>
                          </td>
                          <td>{s.games}</td>
                          <td>{num(s.minutes)}</td>
                          <td className="hl">{s.goals}</td>
                          <td>{s.assists}</td>
                          <td><i className="yc">{s.yellow}</i></td>
                          <td><i className="rc">{s.red}</i></td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
              <p className="src">{tt(lang, "source")}: {[...new Set(withStats.map((p) => st(p)!.source))].join(", ")} · {tt(lang, "checked")} {[...new Set(withStats.map((p) => dateText(st(p)!.checked)))].join(", ")}</p>
            </div>
          )}
        </section>
      )}

      {tab === "archive" && (
        <section className="line">
          {!archive.length ? (
            <p className="empty">{tt(lang, "noArchive")}</p>
          ) : (
            <>
              <p className="lead">{tt(lang, "archiveNote")}</p>
              <ul className="pgrid">
                {archive.map((p) => <PlayerCard key={p.id} p={p} t={t} lang={lang} i={order++} stat={st(p)} />)}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  );
}

// ───────────────────────── страница футболиста ─────────────────────────

function PlayerView({ db, id, lang }: { db: CDB; id: string; lang: Lang }) {
  const p = db.byId.get(id);
  const tours = statTours(db);
  const [tour, setTour] = useState(tours[0]?.id ?? "");
  const [matches, setMatches] = useState<PMatch[] | null>(null);
  useEffect(() => {
    setMatches(null);
    playerMatches(id).then(setMatches).catch(() => setMatches([]));
  }, [id]);
  if (!p) return <NotFound lang={lang} />;
  const t = db.teams.get(p.team);
  const s = db.statOf.get(p.id)?.get(tour);
  const others = sameMan(db, p);
  const otherStats = others.map((o) => db.statOf.get(o.id)?.get(tour)).filter(Boolean) as CStat[];
  const total = s && otherStats.length ? [s, ...otherStats].reduce((a, x) => ({ ...a, games: a.games + x.games, minutes: a.minutes + x.minutes, goals: a.goals + x.goals, assists: a.assists + x.assists, yellow: a.yellow + x.yellow, red: a.red + x.red })) : null;

  const facts: [string, ReactNode][] = [
    [tt(lang, "no"), p.no ?? tt(lang, "unknown")],
    [tt(lang, "pos"), p.pos[lang]],
    [tt(lang, "nat"), <>{flag(p.nat)} {natText(p.nat, lang)}{p.natNote && <small>{p.natNote}</small>}</>],
    [tt(lang, "born"), p.born ? <>{dateText(p.born)} <small>{age(p.born, lang)}</small></> : tt(lang, "unknown")],
    [tt(lang, "height"), p.height ? `${p.height} ${tt(lang, "cm")}` : tt(lang, "unknown")],
    [tt(lang, "weight"), p.weight ? `${p.weight} ${tt(lang, "kg")}` : tt(lang, "unknown")],
  ];
  const tiles: [keyof CStat & SortKey, string][] = [
    ["games", tt(lang, "games")],
    ["minutes", tt(lang, "minutes")],
    ["goals", tt(lang, "goals")],
    ["assists", tt(lang, "assists")],
    ["yellow", tt(lang, "yellow")],
    ["red", tt(lang, "red")],
  ];
  return (
    <>
      <section className="pl-hero">
        <div className="ph-bg" aria-hidden />
        <span className="ph-num" aria-hidden>{p.no ?? ""}</span>
        <div className="ph-photo">
          <Portrait p={p} t={t} lang={lang} big />
        </div>
        <div className="ph-text">
          <A href={clubHref(p.team)} className="ph-club">
            <Crest t={t} size={28} /> {t?.name[lang]}
          </A>
          <h1>
            <span>{p.first[lang]}</span>
            <b>{p.last[lang]}</b>
          </h1>
          <p className="ph-pos">{p.no !== null && <span className="no">{p.no}</span>}{p.pos[lang]}{!p.active && <em> · {tt(lang, "left")}</em>}</p>
        </div>
      </section>

      <section className="facts" aria-label={tt(lang, "player")}>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </section>

      <section className="pstats" aria-labelledby="h-ps">
        <div className="ps-head">
          <h2 id="h-ps">{tt(lang, "seasonStats")}</h2>
          {tours.length > 0 && (
            <select value={tour} onChange={(e) => setTour(e.target.value)} aria-label={tt(lang, "season")}>
              {tours.map((x) => <option key={x.id} value={x.id}>{x.name[lang]} · {x.season}</option>)}
            </select>
          )}
        </div>
        {!s ? (
          <p className="empty">{db.legacy ? tt(lang, "legacy") : tt(lang, "noStats")}</p>
        ) : (
          <>
            {others.length > 0 && <p className="lead">{t?.name[lang]} · {tt(lang, "forClub")}</p>}
            <ul className="tiles">
              {tiles.map(([k, label], i) => (
                <li key={k} className={k} style={{ "--i": i } as CSSProperties}>
                  <b>{k === "minutes" ? num(s[k]) : s[k]}</b>
                  <span>{label}</span>
                  {k === "games" && <small>{tt(lang, "starts")}: {s.starts}</small>}
                </li>
              ))}
            </ul>
            {total && (
              <p className="lead">
                {tt(lang, "total")}: {total.games} · {num(total.minutes)} {tt(lang, "minShort").toLowerCase()} · {total.goals} {tt(lang, "goalShort")} · {total.assists} {tt(lang, "astShort")}
              </p>
            )}
            <p className="src">
              {tt(lang, "source")}: {p.source ? <a href={p.source} target="_blank" rel="noopener noreferrer">{s.source}</a> : s.source} · {tt(lang, "checked")} {dateText(s.checked)}
            </p>
          </>
        )}
        {others.length > 0 && (
          <div className="also">
            <h3>{tt(lang, "alsoPlayed")}</h3>
            <ul>
              {others.map((o) => {
                const ot = db.teams.get(o.team);
                const os = db.statOf.get(o.id)?.get(tour);
                return (
                  <li key={o.id}>
                    <A href={playerHref(o.id)}>
                      <Crest t={ot} size={24} /> {ot?.name[lang]}
                      {os && <span className="dim"> · {os.games} {tt(lang, "gShort")} · {os.goals} {tt(lang, "goalShort")}</span>}
                    </A>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {matches && matches.length > 0 && (
        <section className="pmatches" aria-labelledby="h-pm">
          <h2 id="h-pm">{tt(lang, "inMatchCentre")}</h2>
          <ul>
            {matches.map((m) => {
              const h = db.teams.get(m.home), a = db.teams.get(m.away);
              return (
                <li key={m.id}>
                  <a href={`/match?m=${m.id}`}>
                    <span className="dim">{dateShort(m.kickoff, lang)}</span>
                    <span className="mt"><Crest t={h} size={20} /> {h?.name[lang]}</span>
                    <b>{m.hs !== null && m.as !== null && m.status !== "scheduled" ? `${m.hs} : ${m.as}` : "–"}</b>
                    <span className="mt"><Crest t={a} size={20} /> {a?.name[lang]}</span>
                    <span className="dim">{tt(lang, m.starter ? "starter" : "bench")}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="pad"><A href={clubHref(p.team)} className="more">{tt(lang, "toClub")} →</A></p>
    </>
  );
}

function NotFound({ lang }: { lang: Lang }) {
  return (
    <section className="hub-hero">
      <h1>404</h1>
      <p>{tt(lang, "notFound")}</p>
      <p><A href="/clubs" className="more">{tt(lang, "back")} →</A></p>
    </section>
  );
}
