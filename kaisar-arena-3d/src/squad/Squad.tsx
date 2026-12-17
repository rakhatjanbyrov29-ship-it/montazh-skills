import { useEffect, useRef, useState } from "react";
import { ageOf, LINES, PLAYERS, type Lang, type Line, type Player } from "./players";
import { ageText, dateText, lineName, saveLang, savedLang, tt } from "./i18n";
import crest from "../assets/squad/crest.webp";
import { loadSquad } from "./remote";

// портреты: p<номер>.webp (2×) и p<номер>-s.webp (1×)
const IMG = import.meta.glob("../assets/squad/p*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const src = (no: number, small: boolean) => IMG[`../assets/squad/p${no}${small ? "-s" : ""}.webp`];

const LANGS: [Lang, string][] = [
  ["kk", "ҚАЗ"],
  ["ru", "РУС"],
  ["en", "ENG"],
];

export function Squad() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [active, setActive] = useState<Line | "all">("all");
  // встроенный состав сразу, затем — актуальный из базы (его ведёт редактор в админ-панели)
  const [players, setPlayers] = useState<Player[]>(PLAYERS);
  useEffect(() => {
    loadSquad().then((list) => list && setPlayers(list));
  }, []);
  const sections = useRef<Partial<Record<Line, HTMLElement | null>>>({});

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = tt(lang, "doc");
    saveLang(lang);
  }, [lang]);

  // какая линия сейчас на экране — подсвечиваем её во вкладках
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => {
        const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setActive((vis.target as HTMLElement).dataset.line as Line);
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    for (const el of Object.values(sections.current)) if (el) io.observe(el);
    const top = () => window.scrollY < 120 && setActive("all");
    window.addEventListener("scroll", top, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", top);
    };
  }, []);

  const go = (l: Line | "all") => {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (l === "all") window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
    else sections.current[l]?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  };

  let order = 0; // для поочерёдного появления карточек
  return (
    <>
      <header className="bar">
        <a className="home" href="/" aria-label={tt(lang, "stadium")}>
          <img src={crest} alt="" width="30" height="36" />
          <span>KAISAR ARENA</span>
        </a>
        <nav className="links">
          <a href="/">{tt(lang, "stadium")}</a>
          <a href="/match">{tt(lang, "match")}</a>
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
        <section className="hero">
          <img className="hero-mark" src={crest} alt="" aria-hidden />
          <div className="hero-text">
            <h1>{tt(lang, "title")}</h1>
            <p>
              {tt(lang, "lead")} · <b>{players.length}</b> {tt(lang, "players")}
            </p>
          </div>
          <img className="hero-crest" src={crest} alt="FC Kaysar" width="220" height="265" />
        </section>

        <nav className="tabs" aria-label={tt(lang, "title")}>
          <div className="tabs-in">
            {(["all", ...LINES] as const).map((l) => (
              <button key={l} className={active === l ? "on" : ""} aria-current={active === l} onClick={() => go(l)}>
                {l === "all" ? tt(lang, "all") : lineName(lang, l)}
                {l !== "all" && <span className="n">{players.filter((p) => p.line === l).length}</span>}
              </button>
            ))}
          </div>
        </nav>

        {LINES.map((line) => {
          const list = players.filter((p) => p.line === line);
          if (!list.length) return null;
          return (
            <section key={line} className="line" data-line={line} ref={(el) => void (sections.current[line] = el)} aria-labelledby={`h-${line}`}>
              <h2 id={`h-${line}`}>
                {lineName(lang, line)} <span>{list.length}</span>
              </h2>
              <ul className={`grid ${list.length === 1 ? "solo" : ""}`}>
                {list.map((p) => (
                  <Card key={p.no} p={p} lang={lang} index={order++} />
                ))}
              </ul>
            </section>
          );
        })}
      </main>

      <footer className="foot">
        <img src={crest} alt="" width="40" height="48" />
        <span>FC KAYSAR · KYZYLORDA · 1968</span>
      </footer>
    </>
  );
}

function Card({ p, lang, index }: { p: Player; lang: Lang; index: number }) {
  const [loaded, setLoaded] = useState(false);
  const first = index < 4; // первая строка видна сразу — грузим без задержки
  return (
    <li className={`card ${loaded ? "ready" : ""}`} style={{ "--i": index } as React.CSSProperties}>
      {p.id && <a className="card-link" href={`/player/${p.id}`} aria-label={`${p.first[lang]} ${p.last[lang]} — ${tt(lang, "more")}`} />}
      <div className="stage">
        <span className={`bignum ${p.no > 9 ? "two" : ""}`} aria-hidden>
          {p.no}
        </span>
        <img
          src={p.photo ?? src(p.no, true) ?? crest}
          srcSet={p.photo || !src(p.no, true) ? undefined : `${src(p.no, true)} 1x, ${src(p.no, false)} 2x`}
          alt={`${p.first[lang]} ${p.last[lang]}`}
          loading={first ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoaded(true)}
          ref={(el) => void (el?.complete && el.naturalWidth && !loaded && setLoaded(true))}
        />
      </div>
      <div className="meta">
        <div className="who">
          <span className="no" aria-label={`${tt(lang, "no")} ${p.no}`}>
            {p.no}
          </span>
          <h3>
            <span className="first">{p.first[lang]}</span>
            <span className="last">{p.last[lang]}</span>
          </h3>
        </div>
        <p className="pos">{p.pos[lang]}</p>
        <dl>
          <div>
            <dt>{tt(lang, "nat")}</dt>
            <dd>{p.nat[lang]}</dd>
          </div>
          <div>
            <dt>{tt(lang, "born")}</dt>
            <dd>
              {p.born ? (
                <>
                  {dateText(p.born)} <span className="age">{ageText(lang, ageOf(p.born))}</span>
                </>
              ) : (
                "—"
              )}
            </dd>
          </div>
        </dl>
        {p.other.length > 0 && (
          <p className="other">
            <span>{tt(lang, "other")}:</span> {p.other.map((o) => o[lang]).join(", ")}
          </p>
        )}
      </div>
    </li>
  );
}
