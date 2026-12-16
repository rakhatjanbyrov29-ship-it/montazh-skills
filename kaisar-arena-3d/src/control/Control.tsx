/**
 * Страница контролёра (/control): вход сотрудника, выбор матча, сканирование QR-кодов камерой телефона
 * или ввод номера билета вручную. Решение «пускать / не пускать» принимает только база
 * (функция scan_ticket): билет отмечается использованным атомарно, повторный проход невозможен.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import logo from "../assets/fc-kaysar-logo.jpg";
import { tr, type K, type Lang } from "./i18n";

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const sb: SupabaseClient | null =
  URL_ && KEY && !KEY.startsWith("sb_secret_")
    ? createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "kaisar-control-auth" } })
    : null;

type Result = "ok" | "already_used" | "not_found" | "wrong_match" | "cancelled" | "match_cancelled";
interface Scan {
  result: Result;
  ticket_code: string | null;
  seat_id: string | null;
  sector_id: string | null;
  row_no: number | null;
  seat_no: number | null;
  holder: string | null;
  match_id: string | null;
  used_at: string | null;
}
interface M {
  id: string;
  kickoff: string;
  status: string;
  home: string;
  away: string;
}

const LANGS: Lang[] = ["kk", "ru", "en"];
const initLang = (): Lang => {
  const s = localStorage.getItem("kaisar-control-lang") as Lang | null;
  if (s && LANGS.includes(s)) return s;
  const n = navigator.language.slice(0, 2);
  return n === "kk" ? "kk" : n === "en" ? "en" : "ru";
};
const isNet = (e: unknown) => /Failed to fetch|NetworkError|fetch failed/i.test(String((e as { message?: string })?.message ?? e));
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty" });
const dm = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", timeZone: "Asia/Almaty" });

export function Control() {
  const [lang, setLang] = useState<Lang>(initLang);
  const t = tr(lang);
  const [state, setState] = useState<"boot" | "login" | "norole" | "ready">("boot");
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("kaisar-control-lang", lang);
  }, [lang]);

  const check = useCallback(async () => {
    if (!sb) return setState("login");
    const { data } = await sb.auth.getSession();
    if (!data.session || data.session.user.is_anonymous) return setState("login");
    const r = await sb.rpc("my_role");
    setState(r.data === "controller" || r.data === "admin" ? "ready" : "norole");
  }, []);
  useEffect(() => {
    check();
  }, [check]);

  return (
    <div className="ctl">
      <header className="ctl-top">
        <img src={logo} alt="FC Kaysar" />
        <div>
          <b>KAISAR ARENA</b>
          <span>{t("title")}</span>
        </div>
        <nav className="langs" aria-label="Language">
          {LANGS.map((l) => (
            <button key={l} className={l === lang ? "on" : ""} onClick={() => setLang(l)} aria-pressed={l === lang}>
              {l.toUpperCase()}
            </button>
          ))}
        </nav>
      </header>
      {!sb && <p className="ctl-msg bad">{t("notConfigured")}</p>}
      {sb && state === "login" && <Login t={t} onDone={check} />}
      {sb && state === "norole" && (
        <div className="ctl-card">
          <p className="ctl-msg bad">{t("noRole")}</p>
          <button className="ctl-btn ghost" onClick={() => sb.auth.signOut().then(() => setState("login"))}>
            {t("logout")}
          </button>
        </div>
      )}
      {sb && state === "ready" && <Gate t={t} lang={lang} onOut={() => sb.auth.signOut().then(() => setState("login"))} />}
    </div>
  );
}

function Login({ t, onDone }: { t: (k: K) => string; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { error } = await sb!.auth.signInWithPassword({ email: email.trim(), password: pass });
    setBusy(false);
    if (error) return setErr(isNet(error) ? t("net") : t("wrongPass"));
    onDone();
  };
  return (
    <form className="ctl-card" onSubmit={submit}>
      <label>
        <span>{t("email")}</span>
        <input type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label>
        <span>{t("password")}</span>
        <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} required />
      </label>
      {err && (
        <p className="ctl-msg bad" role="alert">
          {err}
        </p>
      )}
      <button className="ctl-btn" disabled={busy}>
        {t("login")}
      </button>
    </form>
  );
}

// ── сканирование ──
type Detect = (v: HTMLVideoElement, c: HTMLCanvasElement) => Promise<string | null>;
async function makeDetector(): Promise<Detect> {
  const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
  if (BD) {
    try {
      const d = new BD({ formats: ["qr_code"] });
      return async (v) => (await d.detect(v))[0]?.rawValue ?? null;
    } catch {
      /* не поддерживается — берём jsQR */
    }
  }
  const jsQR = (await import("jsqr")).default;
  return async (v, c) => {
    const w = v.videoWidth;
    const h = v.videoHeight;
    if (!w || !h) return null;
    const s = Math.min(1, 640 / Math.max(w, h));
    c.width = Math.round(w * s);
    c.height = Math.round(h * s);
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

function Gate({ t, lang, onOut }: { t: (k: K) => string; lang: Lang; onOut: () => void }) {
  const [matches, setMatches] = useState<M[] | null>(null);
  const [matchId, setMatchId] = useState("");
  const [counts, setCounts] = useState<{ sold: number; entered: number } | null>(null);
  const [cam, setCam] = useState<"off" | "on" | "denied" | "none">("off");
  const [res, setRes] = useState<Scan | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const busy = useRef(false);
  const last = useRef({ text: "", at: 0 });
  const paused = useRef(false);

  // матчи: ближайшие (с начала вчерашнего дня), без черновиков
  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 36 * 3600e3).toISOString();
      const [m, tm] = await Promise.all([
        sb!.from("matches").select("id,kickoff,status,home_team_id,away_team_id").gte("kickoff", since).neq("status", "draft").order("kickoff"),
        sb!.from("teams").select("id,name_kk,name_ru,name_en"),
      ]);
      if (m.error || tm.error) return setErr(t("net"));
      const names = new Map((tm.data as Record<string, string>[]).map((x) => [x.id, x[`name_${lang}`] || x.name_ru]));
      const list = (m.data as { id: string; kickoff: string; status: string; home_team_id: string; away_team_id: string }[]).map((x) => ({
        id: x.id,
        kickoff: x.kickoff,
        status: x.status,
        home: names.get(x.home_team_id) ?? x.home_team_id,
        away: names.get(x.away_team_id) ?? x.away_team_id,
      }));
      setMatches(list);
      setMatchId((cur) => cur || (list.find((x) => x.status !== "cancelled") ?? list[0])?.id || "");
    })();
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshCounts = useCallback(async () => {
    if (!matchId) return;
    const r = await sb!.rpc("gate_counts", { p_match: matchId });
    if (!r.error && r.data?.[0]) setCounts(r.data[0]);
  }, [matchId]);
  useEffect(() => {
    setCounts(null);
    refreshCounts();
    const id = setInterval(refreshCounts, 20000);
    return () => clearInterval(id);
  }, [refreshCounts]);

  const scan = useCallback(
    async (text: string) => {
      if (busy.current || !matchId) return;
      busy.current = true;
      paused.current = true;
      setErr("");
      const r = await sb!.rpc("scan_ticket", { p_code: text, p_match: matchId });
      busy.current = false;
      if (r.error) {
        paused.current = false;
        return setErr(isNet(r.error) ? t("net") : r.error.message);
      }
      const s = (r.data as Scan[])[0];
      setRes(s);
      navigator.vibrate?.(s.result === "ok" ? 120 : [220, 90, 220]);
      refreshCounts();
    },
    [matchId, refreshCounts, t],
  );

  // результат закрывается сам: зелёный через 2,5 с, красный — по нажатию (или через 6 с)
  useEffect(() => {
    if (!res) return;
    const id = setTimeout(() => next(), res.result === "ok" ? 2500 : 6000);
    return () => clearTimeout(id);
  }, [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => {
    setRes(null);
    last.current.at = Date.now();
    paused.current = false;
  };

  const stopCam = () => {
    stream.current?.getTracks().forEach((x) => x.stop());
    stream.current = null;
    setCam("off");
  };
  const startCam = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      stream.current = s;
      setCam("on");
    } catch (e) {
      const n = (e as { name?: string })?.name;
      setCam(n === "NotFoundError" || n === "OverconstrainedError" || !navigator.mediaDevices ? "none" : "denied");
    }
  };
  useEffect(() => () => stopCam(), []);

  // цикл распознавания ~8 кадров в секунду
  useEffect(() => {
    if (cam !== "on") return;
    const v = video.current!;
    v.srcObject = stream.current;
    v.play().catch(() => {});
    let alive = true;
    let detect: Detect | null = null;
    makeDetector().then((d) => (detect = d));
    const tick = async () => {
      if (!alive) return;
      if (detect && !paused.current && v.readyState >= 2) {
        try {
          const text = await detect(v, canvas.current!);
          const now = Date.now();
          // тот же код сразу после результата не проверяем повторно (защита от «двойного» кадра)
          if (text && !(text === last.current.text && now - last.current.at < 3000)) {
            last.current = { text, at: now };
            scan(text);
          }
        } catch {
          /* кадр не распознан */
        }
      }
      setTimeout(tick, 120);
    };
    tick();
    return () => {
      alive = false;
    };
  }, [cam, scan]);

  const manual = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) scan(code.trim());
    setCode("");
  };

  const m = matches?.find((x) => x.id === matchId);
  return (
    <main className="gate">
      <div className="ctl-row">
        <label className="grow">
          <span>{t("match")}</span>
          <select value={matchId} onChange={(e) => setMatchId(e.target.value)} disabled={!matches?.length}>
            {matches?.map((x) => (
              <option key={x.id} value={x.id}>
                {dm(x.kickoff)} {hhmm(x.kickoff)} · {x.home} — {x.away}
                {x.status === "cancelled" ? " ✕" : ""}
              </option>
            ))}
          </select>
        </label>
        <button className="ctl-btn ghost sm" onClick={onOut}>
          {t("logout")}
        </button>
      </div>
      {matches && matches.length === 0 && <p className="ctl-msg">{t("noMatches")}</p>}
      {m && (
        <div className="counts" aria-live="polite">
          <div>
            <b>{counts?.entered ?? "—"}</b>
            <span>{t("entered")}</span>
          </div>
          <div>
            <b>{counts?.sold ?? "—"}</b>
            <span>{t("sold")}</span>
          </div>
          <div className="bar" aria-hidden>
            <i style={{ width: counts?.sold ? `${(100 * counts.entered) / counts.sold}%` : 0 }} />
          </div>
        </div>
      )}

      <div className={`viewer ${cam}`}>
        {cam === "on" ? (
          <>
            <video ref={video} playsInline muted />
            <div className="frame" aria-hidden />
            <p className="aim">{t("aim")}</p>
            <button className="close" onClick={stopCam} aria-label="×">
              ×
            </button>
          </>
        ) : (
          <div className="cam-off">
            <button className="ctl-btn big" onClick={startCam} disabled={!matchId}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M7 12h10" />
              </svg>
              {t("startCam")}
            </button>
            {cam === "denied" && <p className="ctl-msg bad">{t("camDenied")}</p>}
            {cam === "none" && <p className="ctl-msg bad">{t("camNone")}</p>}
          </div>
        )}
        <canvas ref={canvas} hidden />
      </div>

      <form className="ctl-row manual" onSubmit={manual}>
        <input
          aria-label={t("manual")}
          placeholder={t("manual")}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
        />
        <button className="ctl-btn" disabled={!matchId || !code.trim()}>
          {t("check")}
        </button>
      </form>
      {err && (
        <p className="ctl-msg bad" role="alert">
          {err}
        </p>
      )}
      <p className="ctl-hint">{t("hint")}</p>

      {res && <Verdict s={res} t={t} onNext={next} />}
    </main>
  );
}

function Verdict({ s, t, onNext }: { s: Scan; t: (k: K) => string; onNext: () => void }) {
  const good = s.result === "ok";
  return (
    <div className={`verdict ${good ? "good" : "bad"}`} role="alertdialog" aria-live="assertive" onClick={onNext}>
      <div className="mark" aria-hidden>
        {good ? (
          <svg viewBox="0 0 24 24" width="96" height="96" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="96" height="96" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        )}
      </div>
      <h2>{t(s.result)}</h2>
      {s.seat_id && (
        <dl>
          <div>
            <dt>{t("sector")}</dt>
            <dd>{s.sector_id}</dd>
          </div>
          <div>
            <dt>{t("row")}</dt>
            <dd>{s.row_no}</dd>
          </div>
          <div>
            <dt>{t("seat")}</dt>
            <dd>{s.seat_no}</dd>
          </div>
        </dl>
      )}
      {s.holder && (
        <p>
          {t("holder")}: <b>{s.holder}</b>
        </p>
      )}
      {s.ticket_code && <p className="mono">{s.ticket_code}</p>}
      {s.result === "already_used" && s.used_at && (
        <p>
          {t("usedAt")}: <b>{dm(s.used_at)} {hhmm(s.used_at)}</b>
        </p>
      )}
      <button className="ctl-btn next" onClick={onNext}>
        {t("next")}
      </button>
    </div>
  );
}
