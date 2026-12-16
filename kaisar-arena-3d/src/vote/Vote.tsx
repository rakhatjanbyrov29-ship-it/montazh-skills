import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import crest from "../assets/squad/crest.webp";
import kaisarLogo from "../assets/fc-kaysar-logo.jpg";
import { savedLang, saveLang } from "../squad/i18n";
import type { Lang } from "../lib/store";
import { clubLogo } from "../sports/clubs";
import { getClient, ensureSession, remoteEnabled } from "../services/remote";
import { vt, type VKey } from "./i18n";

const LANGS: [Lang, string][] = [["kk", "ҚАЗ"], ["ru", "РУС"], ["en", "ENG"]];
const PHOTOS = import.meta.glob<string>("../assets/squad/p*-s.webp", { eager: true, query: "?url", import: "default" });
const photoOf = (no: number | null) => (no ? PHOTOS[`../assets/squad/p${no}-s.webp`] : undefined);

interface TeamJ { id: string; name_kk: string; name_ru: string; name_en: string; short: string; color: string; ink: string; home: boolean; logo: string | null }
interface Option {
  id: string; no: number | null; position: string; pos_code: string | null; photo: string | null; full_name: string;
  first_kk: string | null; first_ru: string | null; first_en: string | null; last_kk: string | null; last_ru: string | null; last_en: string | null;
  votes: number | null;
}
interface Poll {
  slug: string; title_kk: string | null; title_ru: string | null; title_en: string | null;
  status: "open" | "closed" | "draft"; closes_at: string | null; show_results: boolean; my_vote: string | null; total: number | null;
  fixture: { kickoff: string; status: string; home_score: number | null; away_score: number | null; home: TeamJ; away: TeamJ } | null;
  options: Option[];
}

/** Код голосования из адреса: /vote/<код> (или ?p=<код>). */
function slugFromUrl() {
  const m = location.pathname.match(/\/vote\/([a-z0-9-]{4,40})\/?$/i);
  return (m?.[1] ?? new URLSearchParams(location.search).get("p") ?? "").toLowerCase();
}

function names(o: Option, lang: Lang) {
  const first = o[`first_${lang}`] || o.first_ru || o.first_kk || o.first_en;
  const last = o[`last_${lang}`] || o.last_ru || o.last_kk || o.last_en;
  if (first || last) return { first: first ?? "", last: last ?? "" };
  const parts = o.full_name.split(" ");
  return { first: parts.slice(0, -1).join(" "), last: parts.at(-1) ?? "" };
}
const POS: Record<string, Record<Lang, string>> = {
  GK: { kk: "Қақпашы", ru: "Вратарь", en: "Goalkeeper" },
  DF: { kk: "Қорғаушы", ru: "Защитник", en: "Defender" },
  MF: { kk: "Жартылай қорғаушы", ru: "Полузащитник", en: "Midfielder" },
  FW: { kk: "Шабуылшы", ru: "Нападающий", en: "Forward" },
};

function Logo({ t, size }: { t: TeamJ; size: number }) {
  const src = t.home ? t.logo || kaisarLogo : clubLogo(t.id, t.logo);
  if (src) return <img className="tlogo" src={src} alt="" width={size} height={size} />;
  return (
    <span className="tlogo mono" style={{ width: size, height: size, background: t.color, color: t.ink, fontSize: size * 0.3 }}>
      {t.short}
    </span>
  );
}

export function Vote() {
  const slug = useMemo(slugFromUrl, []);
  const [lang, setLang] = useState<Lang>(savedLang);
  const [poll, setPoll] = useState<Poll | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ k: VKey; bad?: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const t = useCallback((k: VKey, v?: Record<string, string | number>) => vt(lang, k, v), [lang]);
  const closingRef = useRef(false);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = vt(lang, "doc");
    saveLang(lang);
  }, [lang]);

  const load = useCallback(async () => {
    if (!remoteEnabled || !slug) return setPoll(null);
    try {
      const sb = await getClient();
      const { data, error } = await sb.rpc("poll_view", { p_slug: slug });
      if (error) throw error;
      setPoll((data as Poll | null) ?? null);
    } catch {
      setPoll((p) => (p === undefined ? null : p));
      setMsg({ k: "errNet", bad: true });
    }
  }, [slug]);
  useEffect(() => {
    void load();
  }, [load]);

  // часы для обратного отсчёта; итоги обновляются раз в 20 с, только пока открыто, видно и вкладка активна
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!poll || poll.status !== "open" || !poll.show_results) return;
    const id = setInterval(() => document.visibilityState === "visible" && void load(), 20000);
    return () => clearInterval(id);
  }, [poll, load]);
  const ends = poll?.closes_at ? new Date(poll.closes_at).getTime() : null;
  useEffect(() => {
    if (poll?.status === "open" && ends && now >= ends && !closingRef.current) {
      closingRef.current = true;
      void load();
    }
  }, [now, ends, poll?.status, load]);

  const vote = async (o: Option) => {
    if (!poll || poll.status !== "open" || poll.my_vote || busy) return;
    setBusy(o.id);
    setMsg(null);
    try {
      await ensureSession();
      const sb = await getClient();
      const { data, error } = await sb.rpc("cast_vote", { p_slug: poll.slug, p_player: o.id });
      if (error) {
        const m = error.message;
        const k: VKey = /already_voted/.test(m) ? "already" : /ip_limit/.test(m) ? "ipLimit" : /poll_closed/.test(m) ? "closedNow" : "errNet";
        setMsg({ k, bad: k !== "already" });
        await load();
      } else {
        setPoll(data as Poll);
        setMsg({ k: "thanks" });
        navigator.vibrate?.(30);
      }
    } catch (e) {
      setMsg({ k: /anonymous|signups? not allowed|auth/i.test(String((e as Error)?.message)) ? "errAuth" : "errNet", bad: true });
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    const url = `${location.origin}/vote/${slug}`;
    try {
      if (navigator.share) await navigator.share({ url, title: vt(lang, "doc") });
      else {
        await navigator.clipboard.writeText(url);
        setMsg({ k: "copied" });
      }
    } catch {
      /* отмена */
    }
  };

  const total = poll?.total ?? 0;
  const pct = (o: Option) => (total > 0 && o.votes !== null ? Math.round((o.votes / total) * 100) : 0);
  const winners = useMemo(() => {
    if (!poll || poll.status !== "closed" || !poll.show_results || !total) return [];
    const max = Math.max(...poll.options.map((o) => o.votes ?? 0));
    return max > 0 ? poll.options.filter((o) => o.votes === max) : [];
  }, [poll, total]);

  const title = poll ? poll[`title_${lang}`] || poll.title_ru || poll.title_kk || poll.title_en || t("mvp") : t("mvp");
  const left = ends ? Math.max(0, ends - now) : null;
  const leftText = left === null ? null : left >= 172800000 ? t("leftD", { d: Math.floor(left / 86400000), h: Math.floor((left % 86400000) / 3600000) }) : left >= 3600000 ? t("leftH", { h: Math.floor(left / 3600000), m: Math.floor((left % 3600000) / 60000) }) : t("leftM", { m: Math.floor(left / 60000), s: String(Math.floor((left % 60000) / 1000)).padStart(2, "0") });

  return (
    <>
      <header className="bar vbar">
        <a className="home" href="/match" aria-label="KAISAR ARENA">
          <img src={crest} alt="" width="26" height="31" />
          <span>KAISAR ARENA</span>
        </a>
        <div className="langs" role="group" aria-label="Language">
          {LANGS.map(([l, label]) => (
            <button key={l} className={l === lang ? "on" : ""} aria-pressed={l === lang} onClick={() => setLang(l)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      <main className="vote">
        {poll === undefined ? (
          <p className="vload">{t("loading")}</p>
        ) : poll === null ? (
          <section className="vnone">
            <h1>{t("notFound")}</h1>
            <p className="muted">{t("notFoundLead")}</p>
            <a className="btn red" href="/match">
              {t("toMatch")}
            </a>
          </section>
        ) : (
          <>
            <section className="vhero">
              <p className="eyebrow">{poll.status === "open" ? t("open") : poll.status === "draft" ? t("draft") : t("closed")}</p>
              <h1>{title}</h1>
              {poll.fixture && (
                <div className="vmatch">
                  <Logo t={poll.fixture.home} size={36} />
                  <b>{poll.fixture.home[`name_${lang}`]}</b>
                  <span className="vscore">
                    {poll.fixture.home_score !== null && poll.fixture.status !== "scheduled" ? `${poll.fixture.home_score}:${poll.fixture.away_score}` : "—"}
                  </span>
                  <b>{poll.fixture.away[`name_${lang}`]}</b>
                  <Logo t={poll.fixture.away} size={36} />
                </div>
              )}
              {poll.status === "open" && (
                <p className="vlead">
                  {poll.my_vote ? t("votedLead") : t("tapLead")}
                  {leftText && <span className="left"> · {leftText}</span>}
                </p>
              )}
            </section>

            {winners.length > 0 && (
              <section className="winner" aria-live="polite">
                <p className="eyebrow">{winners.length > 1 ? t("winnersTie") : t("winner")}</p>
                <div className="wlist">
                  {winners.map((o) => {
                    const n = names(o, lang);
                    return (
                      <div key={o.id} className="wcard">
                        <div className="wphoto">
                          <img src={o.photo || photoOf(o.no) || crest} alt="" />
                          <span className="wno">{o.no}</span>
                        </div>
                        <div className="wtext">
                          <span>{n.first}</span>
                          <b>{n.last}</b>
                          <em>
                            {pct(o)}% · {t("votesN", { n: o.votes ?? 0 })}
                          </em>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {msg && (
              <p className={`vmsg ${msg.bad ? "bad" : ""}`} role="status">
                {t(msg.k)}
              </p>
            )}
            {poll.status === "closed" && !poll.show_results && <p className="vmsg">{t("soon")}</p>}

            <ul className={`vgrid ${poll.status === "open" && !poll.my_vote ? "live" : ""}`}>
              {poll.options.map((o, i) => {
                const n = names(o, lang);
                const mine = poll.my_vote === o.id;
                const can = poll.status === "open" && !poll.my_vote;
                return (
                  <li key={o.id} style={{ animationDelay: `${i * 40}ms` }}>
                    <button
                      className={`pcard ${mine ? "mine" : ""} ${busy === o.id ? "busy" : ""} ${winners.some((w) => w.id === o.id) ? "win" : ""}`}
                      disabled={!can || !!busy}
                      aria-pressed={mine}
                      aria-label={`${o.no ?? ""} ${n.first} ${n.last}`}
                      onClick={() => void vote(o)}
                    >
                      <span className="pphoto">
                        <img src={o.photo || photoOf(o.no) || crest} alt="" loading={i < 6 ? "eager" : "lazy"} decoding="async" />
                        <span className="pno">{o.no}</span>
                        {mine && <span className="pmine">{t("yourChoice")}</span>}
                      </span>
                      <span className="pname">
                        <span>{n.first}</span>
                        <b>{n.last}</b>
                        <small>{POS[o.position]?.[lang] ?? ""}</small>
                      </span>
                      {poll.show_results && o.votes !== null && (
                        <span className="pbar" aria-label={`${pct(o)}%`}>
                          <i style={{ width: `${pct(o)}%` }} />
                          <em>{pct(o)}%</em>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {poll.show_results && <p className="vtotal muted">{t("total", { n: total })}</p>}
            {poll.status === "open" && !poll.show_results && poll.my_vote && <p className="vtotal muted">{t("hidden")}</p>}
            <div className="vfoot">
              <button className="btn ghost" onClick={() => void share()}>
                {t("share")}
              </button>
              <a className="btn ghost" href="/match">
                {t("toMatch")}
              </a>
            </div>
            <p className="vfair muted">{t("fair")}</p>
          </>
        )}
      </main>
    </>
  );
}
