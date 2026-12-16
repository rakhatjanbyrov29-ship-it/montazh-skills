import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import crest from "../assets/squad/crest.webp";
import kaisarLogo from "../assets/fc-kaysar-logo.jpg";
import { savedLang, saveLang } from "../squad/i18n";
import type { Lang } from "../lib/store";
import { DICT } from "../i18n";
import { GATE, fmtDate, fmtMoney, sectorById, type DemoMatch } from "../tickets/data";
import { Qr } from "../tickets/Qr";
import { clubLogo } from "../sports/clubs";
import * as api from "./api";
import { ft, type FKey } from "./i18n";

const LANGS: [Lang, string][] = [["kk", "ҚАЗ"], ["ru", "РУС"], ["en", "ENG"]];
type Say = (text: string, bad?: boolean) => void;

/** Дата и время матча по Кызылорде (UTC+5). */
function local(iso: string) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600 * 1000);
  return { date: [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()] as [number, number, number], time: `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}` };
}
const parseSeat = (id: string) => {
  const [sectorId, r, k] = id.split("-");
  return { sectorId, row: Number(r?.slice(1)), number: Number(k?.slice(1)) };
};

export function Fan() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const t = useCallback((k: FKey, v?: Record<string, string | number>) => ft(lang, k, v), [lang]);
  const say: Say = useCallback((text, bad) => setNote({ text, bad }), []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = ft(lang, "doc");
    saveLang(lang);
  }, [lang]);

  useEffect(() => {
    if (!api.remoteEnabled) {
      setSession(null);
      return;
    }
    let sub: { unsubscribe: () => void } | null = null;
    void api.currentSession().then(setSession, () => setSession(null));
    void api.onAuth((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setSession(s);
    }).then((x) => (sub = x));
    return () => sub?.unsubscribe();
  }, []);

  // после входа — перенести билеты, купленные на этом устройстве без регистрации
  // кабинет открывается после переноса, чтобы сразу показать перенесённые билеты
  const real = !!session && !api.isAnon(session);
  const [claimed, setClaimed] = useState(false);
  useEffect(() => {
    if (!real) return setClaimed(false);
    void api
      .finishClaim()
      .then((n) => n > 0 && say(ft(lang, "linked", { n })), () => undefined)
      .finally(() => setClaimed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real]);

  return (
    <>
      <header className="bar">
        <a className="home" href="/" aria-label={t("stadium")}>
          <img src={crest} alt="" width="30" height="36" />
          <span>KAISAR ARENA</span>
        </a>
        <nav className="links">
          <a href="/match">{t("match")}</a>
          <a href="/#tickets" className="cta">
            {t("tickets")}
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
      <main className="fan">
        <section className="fan-hero">
          <p className="eyebrow">KAISAR FAN CENTER</p>
          <h1>{t("title")}</h1>
          <p className="muted">{t("lead")}</p>
        </section>
        {note && (
          <p className={`note ${note.bad ? "bad" : ""}`} role="status" onClick={() => setNote(null)}>
            {note.text}
          </p>
        )}
        {!api.remoteEnabled ? (
          <p className="panel">{t("offline")}</p>
        ) : session === undefined || (real && !claimed) ? (
          <p className="panel muted">{t("loading")}</p>
        ) : recovery && real ? (
          <NewPassword t={t} say={say} done={() => setRecovery(false)} />
        ) : real ? (
          <Cabinet session={session!} lang={lang} t={t} say={say} />
        ) : (
          <AuthCard t={t} say={say} />
        )}
      </main>
      <footer className="foot">
        <img src={crest} alt="" width="40" height="48" />
        <span>FC KAYSAR · KYZYLORDA · 1968</span>
      </footer>
    </>
  );
}

type T = (k: FKey, v?: Record<string, string | number>) => string;

// ───────────────────────── вход и регистрация ─────────────────────────

function AuthCard({ t, say }: { t: T; say: Say }) {
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "mail">("login");
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState(0);
  useEffect(() => {
    void api.deviceTicketCount().then(setDevice, () => undefined);
  }, []);
  const errText = (e: api.AuthErr) => t(({ login: "errLogin", confirm: "errConfirm", exists: "errExists", weak: "errWeak", rate: "errRate", net: "errNet" } as const)[e]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "");
    const pw = String(f.get("password") ?? "");
    setBusy(true);
    try {
      if (mode === "login") {
        const r = await api.signIn(email, pw);
        if (r) say(errText(r), true);
      } else if (mode === "register") {
        const r = await api.signUp(email, pw, String(f.get("name") ?? ""));
        if (r === "mail") setMode("mail");
        else if (r) say(errText(r), true);
      } else if (mode === "forgot") {
        const r = await api.sendReset(email);
        if (r) say(errText(r), true);
        else say(t("resetSent"));
      }
    } catch {
      say(t("errNet"), true);
    } finally {
      setBusy(false);
    }
  };

  if (mode === "mail")
    return (
      <section className="panel auth">
        <p className="mail-sent">{t("checkMail")}</p>
        <button className="btn ghost" onClick={() => setMode("login")}>
          {t("back")}
        </button>
      </section>
    );

  return (
    <section className="panel auth">
      {device > 0 && <p className="device">{t("deviceTickets", { n: device })}</p>}
      {mode !== "forgot" && (
        <div className="seg" role="tablist">
          {(["login", "register"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
              {t(m)}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="form">
        {mode === "register" && (
          <label>
            {t("nameOpt")}
            <input name="name" autoComplete="name" maxLength={120} />
          </label>
        )}
        <label>
          {t("email")}
          <input name="email" type="email" required autoComplete="email" inputMode="email" maxLength={200} />
        </label>
        {mode !== "forgot" && (
          <label>
            {t("password")}
            <input name="password" type="password" required minLength={mode === "register" ? 8 : 6} autoComplete={mode === "register" ? "new-password" : "current-password"} />
            {mode === "register" && <small>{t("pwHint")}</small>}
          </label>
        )}
        <button className="btn red" disabled={busy}>
          {busy ? "…" : mode === "forgot" ? t("sendReset") : t(mode)}
        </button>
        {mode === "login" && (
          <button type="button" className="link" onClick={() => setMode("forgot")}>
            {t("forgot")}
          </button>
        )}
        {mode === "forgot" && (
          <button type="button" className="link" onClick={() => setMode("login")}>
            {t("back")}
          </button>
        )}
      </form>
      <p className="small muted">{t("noNeed")}</p>
    </section>
  );
}

function NewPassword({ t, say, done }: { t: T; say: Say; done: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <section className="panel auth">
      <h2>{t("newPw")}</h2>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await api.setPassword(String(new FormData(e.currentTarget).get("password") ?? ""));
          setBusy(false);
          if (r) say(t(r === "weak" ? "errWeak" : "errNet"), true);
          else {
            say(t("pwSaved"));
            done();
          }
        }}
      >
        <label>
          {t("password2")}
          <input name="password" type="password" required minLength={8} autoComplete="new-password" />
          <small>{t("pwHint")}</small>
        </label>
        <button className="btn red" disabled={busy}>
          {t("savePw")}
        </button>
      </form>
    </section>
  );
}

// ───────────────────────── кабинет ─────────────────────────

interface Ctx {
  lang: Lang;
  t: T;
  matches: Map<string, api.MatchRow>;
  teams: Map<string, api.TeamRow>;
}

function Cabinet({ session, lang, t, say }: { session: Session; lang: Lang; t: T; say: Say }) {
  const [tab, setTab] = useState<"tickets" | "history" | "profile">("tickets");
  const [tickets, setTickets] = useState<api.RemoteTicket[] | null>(null);
  const [visits, setVisits] = useState<api.Visit[] | null>(null);
  const [matches, setMatches] = useState(new Map<string, api.MatchRow>());
  const [teams, setTeams] = useState(new Map<string, api.TeamRow>());

  const load = useCallback(async () => {
    try {
      const [tk, ms, ts, vs] = await Promise.all([api.myTickets(), api.ticketMatches(), api.teams(), api.attendance()]);
      setTickets(tk);
      setMatches(new Map(ms.map((m) => [m.id, m])));
      setTeams(new Map(ts.map((x) => [x.id, x])));
      setVisits(vs);
    } catch {
      setTickets([]);
      setVisits([]);
      say(t("errNet"), true);
    }
  }, [say, t]);
  useEffect(() => {
    void load();
  }, [load]);

  const ctx: Ctx = { lang, t, matches, teams };
  return (
    <>
      <div className="who">
        <span>
          {t("hello")}, <b>{session.user.email}</b>
        </span>
        <button className="btn ghost sm" onClick={() => void api.signOut()}>
          {t("logout")}
        </button>
      </div>
      <div className="seg tabs" role="tablist">
        {(
          [
            ["tickets", "tabTickets"],
            ["history", "tabHistory"],
            ["profile", "tabProfile"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {t(label)}
          </button>
        ))}
      </div>
      {tab === "tickets" && (
        <>
          <TicketList ctx={ctx} tickets={tickets} say={say} />
          <ClaimForm t={t} say={say} done={load} />
        </>
      )}
      {tab === "history" && <History ctx={ctx} visits={visits} />}
      {tab === "profile" && <ProfileCard t={t} say={say} email={session.user.email ?? ""} />}
    </>
  );
}

function teamName(ctx: Ctx, id: string) {
  const x = ctx.teams.get(id);
  return x ? x[`name_${ctx.lang}`] : id;
}
function Mark({ ctx, id, size = 30 }: { ctx: Ctx; id: string; size?: number }) {
  const x = ctx.teams.get(id);
  const src = x?.is_home_club ? x.logo_url || kaisarLogo : clubLogo(id, x?.logo_url);
  if (src) return <img className="mark" src={src} alt="" width={size} height={size} loading="lazy" decoding="async" />;
  return (
    <span className="mark mono" style={{ width: size, height: size, background: x?.color ?? "#333", color: x?.ink ?? "#fff", fontSize: size * 0.3 }} aria-hidden>
      {x?.short ?? "?"}
    </span>
  );
}
function roundText(ctx: Ctx, m: api.MatchRow) {
  return m.competition === "cup" ? ctx.t("cup") : `${ctx.t("league")} · ${ctx.t("roundN", { n: m.round })}`;
}
function MatchLine({ ctx, m }: { ctx: Ctx; m: api.MatchRow }) {
  const d = local(m.kickoff);
  const f = fmtDate({ date: d.date } as DemoMatch, ctx.lang);
  return (
    <div className="mline">
      <div className="teams">
        <Mark ctx={ctx} id={m.home_team_id} />
        <b>{teamName(ctx, m.home_team_id)}</b>
        <span className="vs">—</span>
        <Mark ctx={ctx} id={m.away_team_id} />
        <b>{teamName(ctx, m.away_team_id)}</b>
      </div>
      <small className="muted">
        {f.full} · {d.time} · {roundText(ctx, m)}
      </small>
    </div>
  );
}

function ticketView(ctx: Ctx, tk: api.RemoteTicket, m: api.MatchRow) {
  const L = DICT[ctx.lang];
  const d = local(m.kickoff);
  const s = parseSeat(tk.seatId);
  const sec = sectorById(s.sectorId);
  const home = ctx.teams.get(m.home_team_id);
  const away = ctx.teams.get(m.away_team_id);
  return {
    title: "KAISAR ARENA",
    city: L.city,
    badge: L.testPay,
    home: { name: teamName(ctx, m.home_team_id), color: home?.color ?? "#d71920" },
    away: { name: teamName(ctx, m.away_team_id), color: away?.color ?? "#3a3d44" },
    round: roundText(ctx, m),
    date: fmtDate({ date: d.date } as DemoMatch, ctx.lang).full ?? "",
    time: d.time,
    labels: { date: L.date, time: L.kickoff, gate: L.gate, sector: L.sector, row: L.row, seat: L.seat, holder: L.holder, price: L.price, ticket: L.ticketNo, order: L.order },
    gate: sec ? String(GATE[sec.stand]) : "—",
    sector: s.sectorId,
    row: String(s.row),
    seat: String(s.number),
    holder: tk.buyer.name,
    price: fmtMoney(tk.price),
    ticketCode: tk.ticketCode ?? `${tk.code}-${tk.seatId}`,
    orderCode: tk.code,
    qr: `KAISAR1:${tk.qr}`,
    note: L.gateNote,
    used: tk.status === "used" ? L.entered : undefined,
  };
}

function TicketList({ ctx, tickets, say }: { ctx: Ctx; tickets: api.RemoteTicket[] | null; say: Say }) {
  const [qr, setQr] = useState<string | null>(null);
  const groups = useMemo(() => {
    const by = new Map<string, { m: api.MatchRow; list: api.RemoteTicket[] }>();
    for (const tk of tickets ?? []) {
      const m = ctx.matches.get(tk.matchId);
      if (!m) continue;
      const g = by.get(m.id) ?? { m, list: [] };
      g.list.push(tk);
      by.set(m.id, g);
    }
    const all = [...by.values()].sort((a, b) => a.m.kickoff.localeCompare(b.m.kickoff));
    const cut = Date.now() - 3 * 3600 * 1000;
    return { next: all.filter((g) => new Date(g.m.kickoff).getTime() >= cut), past: all.filter((g) => new Date(g.m.kickoff).getTime() < cut).reverse() };
  }, [tickets, ctx.matches]);

  const pdf = async (m: api.MatchRow, list: api.RemoteTicket[]) => {
    say(ctx.t("pdfMaking"));
    try {
      const { downloadTicketsPdf } = await import("../tickets/pdf");
      await downloadTicketsPdf(list.map((tk) => ticketView(ctx, tk, m)), `KAISAR-${list[0].code}.pdf`);
    } catch {
      say(ctx.t("pdfError"), true);
    }
  };

  if (!tickets) return <p className="panel muted">{ctx.t("loading")}</p>;
  if (!groups.next.length && !groups.past.length)
    return (
      <section className="panel empty">
        <p>{ctx.t("noTickets")}</p>
        <a className="btn red" href="/#tickets">
          {ctx.t("buy")}
        </a>
      </section>
    );
  const block = (title: string, list: typeof groups.next, dim = false) =>
    list.length > 0 && (
      <section className={`tgroup ${dim ? "dim" : ""}`}>
        <h2>{title}</h2>
        {list.map(({ m, list: tks }) => (
          <article key={m.id} className="panel tcard">
            <div className="thead">
              <MatchLine ctx={ctx} m={m} />
              <button className="btn ghost sm" onClick={() => void pdf(m, tks)}>
                {ctx.t("pdf")}
              </button>
            </div>
            <ul>
              {tks.map((tk) => {
                const s = parseSeat(tk.seatId);
                const key = tk.qr;
                return (
                  <li key={key}>
                    <div className="seat">
                      <span>
                        {ctx.t("sector")} <b>{s.sectorId}</b>
                      </span>
                      <span>
                        {ctx.t("row")} <b>{s.row}</b>
                      </span>
                      <span>
                        {ctx.t("seat")} <b>{s.number}</b>
                      </span>
                      <span className={`st ${tk.status}`}>{ctx.t(tk.status === "used" ? "used" : "valid")}</span>
                    </div>
                    <small className="muted">
                      {tk.ticketCode ?? ""} · {ctx.t("order")} {tk.code}
                    </small>
                    {tk.status === "valid" && (
                      <button className="btn ghost sm" aria-expanded={qr === key} onClick={() => setQr(qr === key ? null : key)}>
                        {qr === key ? ctx.t("hideQr") : ctx.t("showQr")}
                      </button>
                    )}
                    {qr === key && (
                      <div className="qrbox">
                        <Qr text={`KAISAR1:${tk.qr}`} size={220} label={tk.ticketCode ?? "QR"} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </section>
    );
  return (
    <>
      {block(ctx.t("upcoming"), groups.next)}
      {block(ctx.t("past"), groups.past, true)}
    </>
  );
}

function ClaimForm({ t, say, done }: { t: T; say: Say; done: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <section className="panel claim">
      <h2>{t("claimTitle")}</h2>
      <p className="muted small">{t("claimLead")}</p>
      <form
        className="form row"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          setBusy(true);
          try {
            const r = await api.claimOrder(String(f.get("code") ?? ""), String(f.get("phone") ?? ""));
            const msg: Record<api.ClaimResult, FKey> = { ok: "claimOk", mine: "claimMine", not_found: "claimNotFound", owned: "claimOwned", rate_limited: "claimLimit" };
            say(t(msg[r.result], { n: r.tickets }), r.result !== "ok" && r.result !== "mine");
            if (r.result === "ok") {
              form.reset();
              done();
            }
          } catch {
            say(t("errNet"), true);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {t("code")}
          <input name="code" required placeholder="KA-XXXXXXXX" maxLength={20} autoCapitalize="characters" autoComplete="off" />
        </label>
        <label>
          {t("phone")}
          <input name="phone" required type="tel" placeholder="+7 7XX XXX XX XX" maxLength={20} autoComplete="tel" />
        </label>
        <button className="btn red" disabled={busy}>
          {t("claim")}
        </button>
      </form>
    </section>
  );
}

function History({ ctx, visits }: { ctx: Ctx; visits: api.Visit[] | null }) {
  if (!visits) return <p className="panel muted">{ctx.t("loading")}</p>;
  if (!visits.length) return <p className="panel muted">{ctx.t("noHistory")}</p>;
  return (
    <section className="tgroup">
      {visits.map((v) => {
        const e = local(v.entered_at);
        return (
          <article key={v.ticket_id} className="panel visit">
            <MatchLine ctx={ctx} m={{ id: v.match_id, kickoff: v.kickoff, home_team_id: v.home_team_id, away_team_id: v.away_team_id, competition: v.competition as "league", round: v.round, status: "" }} />
            <span className="st used">
              {ctx.t("entered")} {e.time} · {parseSeat(v.seat_id).sectorId}
            </span>
          </article>
        );
      })}
    </section>
  );
}

function ProfileCard({ t, say, email }: { t: T; say: Say; email: string }) {
  const [p, setP] = useState<api.Profile | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api.profile().then((x) => setP(x ?? { full_name: "", phone: "" }));
  }, []);
  if (!p) return <p className="panel muted">{t("loading")}</p>;
  return (
    <section className="panel">
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api.saveProfile(p);
            say(t("saved"));
          } catch {
            say(t("errNet"), true);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {t("email")}
          <input value={email} readOnly />
        </label>
        <label>
          {t("name")}
          <input value={p.full_name ?? ""} maxLength={120} autoComplete="name" onChange={(e) => setP({ ...p, full_name: e.target.value })} />
        </label>
        <label>
          {t("phone")}
          <input value={p.phone ?? ""} type="tel" maxLength={32} autoComplete="tel" onChange={(e) => setP({ ...p, phone: e.target.value })} />
        </label>
        <button className="btn red" disabled={busy}>
          {t("save")}
        </button>
      </form>
      <ChangePw t={t} say={say} />
      <p className="small muted">{t("privacy")}</p>
    </section>
  );
}

function ChangePw({ t, say }: { t: T; say: Say }): ReactNode {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button className="link" onClick={() => setOpen(true)}>
        {t("changePw")}
      </button>
    );
  return <NewPassword t={t} say={say} done={() => setOpen(false)} />;
}
