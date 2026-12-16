import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import logo from "../assets/fc-kaysar-logo.jpg";
import * as api from "./api";
import type { Match, MatchStatus, Team, Ticket } from "./api";
import { Seats } from "./Seats";
import { Teams } from "./Teams";
import { Attendance, Orders } from "./Orders";
import { LiveAdmin, SquadAdmin, TableAdmin } from "./Sports";
import { PollsAdmin } from "./Polls";
import { myRole } from "./sportsApi";

// Медиа-центр грузится только при открытии вкладки (шрифты и генератор постеров не утяжеляют остальную админку)
const MediaCenter = lazy(() => import("../media/Media"));

type Data = Awaited<ReturnType<typeof api.loadAll>>;
type Tab = "prices" | "matches" | "seats" | "teams" | "tickets" | "orders" | "attendance" | "squad" | "live" | "table" | "polls" | "media";
type StaffRole = "admin" | "editor";
const SPORTS: Tab[] = ["squad", "live", "table", "polls", "media"];
const SECTORS = ["A", "B", "C", "D"].flatMap((s) => [1, 2, 3, 4, 5].map((i) => `${s}${i}`));
const money = (n: number) => n.toLocaleString("ru-RU") + " ₸";

/** Короткое сообщение внизу экрана. */
function useNote() {
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.bad ? 7000 : 3000);
    return () => clearTimeout(t);
  }, [note]);
  const say = useCallback((text: string, bad = false) => setNote({ text, bad }), []);
  return [note, say] as const;
}

export function Admin() {
  const [state, setState] = useState<"boot" | "login" | "denied" | "in">("boot");
  const [email, setEmail] = useState<string | null>(null);
  const [role, setRole] = useState<StaffRole>("admin");

  const check = useCallback(async () => {
    const e = await api.currentEmail();
    setEmail(e);
    if (!e) return setState("login");
    // администратор — всё; спортивный редактор — только состав, матчи и таблица
    const r = await myRole().catch(() => null);
    if (r === "admin" || r === "editor") {
      setRole(r);
      return setState("in");
    }
    if (r === null && (await api.isAdmin().catch(() => false))) return setRole("admin"), setState("in");
    setState("denied");
  }, []);
  useEffect(() => {
    if (api.configured) void check();
  }, [check]);

  if (!api.configured)
    return (
      <Shell>
        <section className="card narrow">
          <h2>База не подключена</h2>
          <p>Сайт собран без адреса Supabase и публичного ключа. Админ-панель работает только с подключённой базой.</p>
        </section>
      </Shell>
    );
  if (state === "boot") return <Shell><p className="muted center">Загрузка…</p></Shell>;
  if (state === "login") return <Shell><Login onDone={check} /></Shell>;
  if (state === "denied")
    return (
      <Shell>
        <section className="card narrow">
          <h2>Нет доступа</h2>
          <p>Аккаунт {email} вошёл, но ему не назначена роль администратора или спортивного редактора.</p>
          <button className="btn" onClick={() => api.signOut().then(check)}>Выйти</button>
        </section>
      </Shell>
    );
  return <Panel email={email!} role={role} onOut={() => api.signOut().then(check)} />;
}

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="admin">
      <header className="bar">
        <a className="brand" href="./">
          <img src={logo} alt="FC Kaysar" />
          <span>
            <b>KAISAR ARENA</b>
            <small>Админ-панель · тестовый режим</small>
          </span>
        </a>
        {right}
      </header>
      <main>{children}</main>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setErr("");
    try {
      await api.signIn(String(f.get("email")).trim(), String(f.get("password")));
      onDone();
    } catch (x) {
      setErr(api.errText(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card narrow" onSubmit={submit}>
      <h2>Вход администратора</h2>
      <label>
        Почта
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        Пароль
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {err && <p className="err">{err}</p>}
      <button className="btn red" disabled={busy}>{busy ? "Входим…" : "Войти"}</button>
    </form>
  );
}

function Panel({ email, role, onOut }: { email: string; role: StaffRole; onOut: () => void }) {
  const admin = role === "admin";
  const [tab, setTab] = useState<Tab>(admin ? "prices" : "live");
  const [data, setData] = useState<Data | null>(null);
  const [note, say] = useNote();
  // продажа билетов нужна только администратору: редактор эти данные не загружает
  const reload = useCallback(() => (admin ? api.loadAll().then(setData).catch((e) => say(api.errText(e), true)) : Promise.resolve()), [say, admin]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const all: { id: Tab; name: string }[] = [
    { id: "prices", name: "Цены" },
    { id: "matches", name: "Матчи" },
    { id: "seats", name: "Места" },
    { id: "teams", name: "Команды" },
    { id: "tickets", name: "Билеты" },
    { id: "orders", name: "Заказы" },
    { id: "attendance", name: "Посещаемость" },
    { id: "squad", name: "Состав" },
    { id: "live", name: "Матч-центр" },
    { id: "table", name: "Таблица" },
    { id: "polls", name: "Голосования" },
    { id: "media", name: "Медиа-центр" },
  ];
  const tabs = admin ? all : all.filter((t) => t.id === "teams" || SPORTS.includes(t.id));
  return (
    <Shell
      right={
        <div className="who">
          <span>{email}{!admin && " · спортивный редактор"}</span>
          <button className="btn ghost" onClick={onOut}>Выйти</button>
        </div>
      }
    >
      <nav className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            {t.name}
          </button>
        ))}
      </nav>
      {tab === "squad" ? (
        <SquadAdmin say={say} isAdmin={admin} />
      ) : tab === "live" ? (
        <LiveAdmin say={say} />
      ) : tab === "table" ? (
        <TableAdmin say={say} />
      ) : tab === "polls" ? (
        <PollsAdmin say={say} />
      ) : tab === "media" ? (
        <Suspense fallback={<p className="muted center">Загрузка медиа-центра…</p>}>
          <MediaCenter say={say} />
        </Suspense>
      ) : tab === "teams" ? (
        <Teams say={say} onChanged={() => void reload()} />
      ) : !data ? (
        <p className="muted center">Загрузка данных…</p>
      ) : tab === "prices" ? (
        <Prices data={data} reload={reload} say={say} />
      ) : tab === "matches" ? (
        <Matches data={data} reload={reload} say={say} />
      ) : tab === "seats" ? (
        <Seats matches={data.matches} teams={data.teams} say={say} onChanged={() => void reload()} />
      ) : tab === "orders" ? (
        <Orders matches={data.matches} teams={data.teams} say={say} />
      ) : tab === "attendance" ? (
        <Attendance matches={data.matches} teams={data.teams} say={say} />
      ) : (
        <Tickets data={data} say={say} reload={reload} />
      )}
      {note && <div className={"note" + (note.bad ? " bad" : "")} role="status">{note.text}</div>}
    </Shell>
  );
}

type Say = (text: string, bad?: boolean) => void;
const teamName = (teams: Team[], id: string) => teams.find((t) => t.id === id)?.name_ru ?? id;
const matchName = (d: Data, m: Match) => `${teamName(d.teams, m.home_team_id)} — ${teamName(d.teams, m.away_team_id)}, ${api.fmtKickoff(m.kickoff)}`;

// ───────────── цены ─────────────

function Prices({ data, reload, say }: { data: Data; reload: () => Promise<void>; say: Say }) {
  const [zones, setZones] = useState(data.zones);
  const [busy, setBusy] = useState(false);
  useEffect(() => setZones(data.zones), [data.zones]);
  const dirty = api.ZONES.some((z) => zones[z.id] !== data.zones[z.id]);

  const save = async () => {
    setBusy(true);
    try {
      await api.saveZonePrices(zones);
      await reload();
      say("Цены сохранены. Зрители увидят их после обновления страницы.");
    } catch (e) {
      say(api.errText(e), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="card">
        <h2>Базовые цены зон</h2>
        <p className="muted">
          Итоговая цена места = базовая цена × коэффициент матча, плюс наценка за центр трибуны и средние ряды. Округляется до 500 ₸, не меньше 1 000 ₸.
        </p>
        <div className="grid2">
          {api.ZONES.map((z) => (
            <label key={z.id}>
              {z.name}
              <span className="money">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={zones[z.id]}
                  onChange={(e) => setZones({ ...zones, [z.id]: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                />
                <i>₸</i>
              </span>
            </label>
          ))}
        </div>
        <div className="row">
          <button className="btn red" disabled={!dirty || busy} onClick={save}>{busy ? "Сохраняем…" : "Сохранить цены"}</button>
          {dirty && <button className="btn ghost" onClick={() => setZones(data.zones)}>Отменить</button>}
        </div>
      </section>
      <SectorPrices data={data} say={say} />
      <Overrides data={data} say={say} />
    </>
  );
}

/** Постоянные цены секторов: заменяют цену зоны для сектора на всех матчах. */
function SectorPrices({ data, say }: { data: Data; say: Say }) {
  const [saved, setSaved] = useState<Record<string, number> | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const p = await api.loadSectorPrices();
      setSaved(p);
      setDraft(Object.fromEntries(SECTORS.map((s) => [s, p[s] != null ? String(p[s]) : ""])));
    } catch (e) {
      say(api.errText(e), true);
    }
  }, [say]);
  useEffect(() => {
    void load();
  }, [load]);
  if (!saved) return null;
  const changed = SECTORS.filter((s) => (draft[s] ?? "") !== (saved[s] != null ? String(saved[s]) : ""));
  const zoneOf = (s: string) => ({ A: "general", B: "main", C: "home-fans", D: "away-fans" } as const)[s[0] as "A"];
  const save = async () => {
    setBusy(true);
    try {
      for (const s of changed) await api.setSectorPrice(s, draft[s] === "" ? null : Math.max(0, Math.round(Number(draft[s]) || 0)));
      await load();
      say("Цены секторов сохранены. Зрители увидят их после обновления страницы.");
    } catch (e) {
      say(api.errText(e), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <h2>Постоянные цены секторов</h2>
      <p className="muted">
        Базовая цена сектора на всех матчах вместо цены зоны. Дальше как обычно: × коэффициент матча, ряды 1–4 дешевле на 10 %, ряды 5–14 дороже на 10 %. Пустое поле — цена зоны.
      </p>
      <div className="sgrid">
        {SECTORS.map((s) => (
          <label key={s}>
            {s}
            <span className="money">
              <input type="number" inputMode="numeric" min={0} step={1} placeholder={String(data.zones[zoneOf(s)])} value={draft[s] ?? ""} onChange={(e) => setDraft({ ...draft, [s]: e.target.value })} />
              <i>₸</i>
            </span>
          </label>
        ))}
      </div>
      <div className="row">
        <button className="btn red" disabled={!changed.length || busy} onClick={save}>{busy ? "Сохраняем…" : `Сохранить${changed.length ? ` (${changed.length})` : ""}`}</button>
        {changed.length > 0 && <button className="btn ghost" onClick={() => void load()}>Отменить</button>}
      </div>
    </section>
  );
}

/** Цена сектора на конкретный матч + проверка итоговых цен так, как их считает сервер. */
function Overrides({ data, say }: { data: Data; say: Say }) {
  const [matchId, setMatchId] = useState(data.matches[0]?.id ?? "");
  const [list, setList] = useState<{ sector_id: string; price: number }[]>([]);
  const [sample, setSample] = useState<Record<string, number | null>>({});
  const [sector, setSector] = useState("B3");
  const [price, setPrice] = useState(5000);

  const load = useCallback(async () => {
    if (!matchId) return;
    try {
      const seats = ["B3-R10-S19", "A3-R10-S19", "C3-R10-S10", "D3-R10-S10"];
      const [ov, ...prices] = await Promise.all([api.loadOverrides(matchId), ...seats.map((s) => api.seatPrice(matchId, s))]);
      setList(ov);
      setSample(Object.fromEntries(seats.map((s, i) => [s, prices[i]])));
    } catch (e) {
      say(api.errText(e), true);
    }
  }, [matchId, say]);
  useEffect(() => {
    void load();
  }, [load, data]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.setOverride(matchId, sector, price);
      await load();
      say(`Сектор ${sector}: цена ${money(price)} сохранена.`);
    } catch (x) {
      say(api.errText(x), true);
    }
  };
  const del = async (s: string) => {
    try {
      await api.removeOverride(matchId, s);
      await load();
      say(`Сектор ${s}: снова обычная цена.`);
    } catch (x) {
      say(api.errText(x), true);
    }
  };

  if (!data.matches.length) return null;
  return (
    <section className="card">
      <h2>Цены на матч</h2>
      <label>
        Матч
        <select value={matchId} onChange={(e) => setMatchId(e.target.value)}>
          {data.matches.map((m) => (
            <option key={m.id} value={m.id}>{matchName(data, m)}</option>
          ))}
        </select>
      </label>
      <h3>Цена места по расчёту сервера (ряд 10, центр сектора)</h3>
      <div className="chips">
        {Object.entries(sample).map(([s, p]) => (
          <span key={s} className="chip">
            <small>{s.slice(0, 2)}</small> {p == null ? "—" : money(p)}
          </span>
        ))}
      </div>
      <h3>Особая цена сектора</h3>
      <p className="muted">Заменяет расчёт для всех мест сектора на этом матче.</p>
      {list.length > 0 && (
        <ul className="list">
          {list.map((o) => (
            <li key={o.sector_id}>
              <b>Сектор {o.sector_id}</b>
              <span>{money(o.price)}</span>
              <button className="btn ghost sm" onClick={() => del(o.sector_id)}>Убрать</button>
            </li>
          ))}
        </ul>
      )}
      <form className="row" onSubmit={add}>
        <select aria-label="Сектор" value={sector} onChange={(e) => setSector(e.target.value)}>
          {SECTORS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span className="money">
          <input aria-label="Цена" type="number" inputMode="numeric" min={0} step={1} value={price} onChange={(e) => setPrice(Math.max(0, Math.round(Number(e.target.value) || 0)))} />
          <i>₸</i>
        </span>
        <button className="btn">Задать цену</button>
      </form>
    </section>
  );
}

// ───────────── матчи ─────────────

function Matches({ data, reload, say }: { data: Data; reload: () => Promise<void>; say: Say }) {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className="row between">
        <p className="muted">Время — по Кызылорде. Зрители видят матчи «В продаже» и «Продажа закрыта», если они ещё не прошли.</p>
        <button className="btn red" onClick={() => setAdding((a) => !a)}>{adding ? "Скрыть форму" : "Добавить матч"}</button>
      </div>
      {adding && <NewMatch data={data} say={say} done={() => reload().then(() => setAdding(false))} />}
      {data.matches.map((m) => (
        <MatchCard key={m.id + m.kickoff + m.status + m.price_factor + m.big + m.round + m.competition} m={m} data={data} reload={reload} say={say} />
      ))}
    </>
  );
}

function MatchCard({ m, data, reload, say }: { m: Match; data: Data; reload: () => Promise<void>; say: Say }) {
  const [f, setF] = useState({ kickoff: api.toLocalInput(m.kickoff), status: m.status, price_factor: m.price_factor, big: m.big, competition: m.competition, round: m.round });
  const [busy, setBusy] = useState(false);
  const dirty =
    f.kickoff !== api.toLocalInput(m.kickoff) || f.status !== m.status || f.price_factor !== m.price_factor || f.big !== m.big || f.competition !== m.competition || f.round !== m.round;
  const save = async () => {
    setBusy(true);
    try {
      await api.saveMatch(m.id, { ...f, kickoff: api.fromLocalInput(f.kickoff) });
      await reload();
      say("Матч сохранён.");
    } catch (e) {
      say(api.errText(e), true);
      setBusy(false);
    }
  };
  const past = new Date(m.kickoff).getTime() < Date.now();
  return (
    <section className="card match">
      <div className="mhead">
        <h2>
          {teamName(data.teams, m.home_team_id)} — {teamName(data.teams, m.away_team_id)}
        </h2>
        <span className={"pill " + m.status}>{api.STATUS[m.status].split(" —")[0]}</span>
        {m.is_demo && <span className="pill demo">тестовый</span>}
        {past && <span className="pill">прошёл</span>}
      </div>
      <p className="muted">Занято мест: {data.taken.get(m.id) ?? 0} из 11 000</p>
      <div className="grid3">
        <label>
          Начало
          <input type="datetime-local" value={f.kickoff} onChange={(e) => setF({ ...f, kickoff: e.target.value })} />
        </label>
        <label>
          Статус
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as MatchStatus })}>
            {(Object.keys(api.STATUS) as MatchStatus[]).map((s) => (
              <option key={s} value={s}>{api.STATUS[s]}</option>
            ))}
          </select>
        </label>
        <label>
          Коэффициент цены
          <input type="number" inputMode="decimal" min={0.1} max={10} step={0.01} value={f.price_factor} onChange={(e) => setF({ ...f, price_factor: Number(e.target.value) })} />
        </label>
        <label>
          Турнир
          <select value={f.competition} onChange={(e) => setF({ ...f, competition: e.target.value as Match["competition"] })}>
            <option value="league">Чемпионат</option>
            <option value="cup">Кубок</option>
          </select>
        </label>
        <label>
          Тур / стадия
          <input value={f.round} maxLength={10} onChange={(e) => setF({ ...f, round: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={f.big} onChange={(e) => setF({ ...f, big: e.target.checked })} />
          Главный матч
        </label>
      </div>
      {dirty && (
        <div className="row">
          <button className="btn red" disabled={busy || !f.kickoff || !(f.price_factor >= 0.1 && f.price_factor <= 10)} onClick={save}>{busy ? "Сохраняем…" : "Сохранить"}</button>
          <button className="btn ghost" onClick={() => setF({ kickoff: api.toLocalInput(m.kickoff), status: m.status, price_factor: m.price_factor, big: m.big, competition: m.competition, round: m.round })}>Отменить</button>
        </div>
      )}
    </section>
  );
}

function NewMatch({ data, say, done }: { data: Data; say: Say; done: () => void }) {
  const home = data.teams[0]?.id ?? "";
  const [f, setF] = useState({ home_team_id: home, away_team_id: data.teams.find((t) => t.id !== home)?.id ?? "", kickoff: "", competition: "league" as Match["competition"], round: "1", price_factor: 1, big: false, status: "draft" as MatchStatus });
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.home_team_id === f.away_team_id) return say("Хозяева и гости должны быть разными командами.", true);
    setBusy(true);
    try {
      await api.createMatch({ ...f, kickoff: api.fromLocalInput(f.kickoff) });
      say("Матч добавлен.");
      done();
    } catch (x) {
      say(api.errText(x), true);
      setBusy(false);
    }
  };
  const teamSelect = (key: "home_team_id" | "away_team_id", label: string) => (
    <label>
      {label}
      <select value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
        {data.teams.map((t) => (
          <option key={t.id} value={t.id}>{t.name_ru}</option>
        ))}
      </select>
    </label>
  );
  return (
    <form className="card" onSubmit={submit}>
      <h2>Новый матч</h2>
      <div className="grid3">
        {teamSelect("home_team_id", "Хозяева")}
        {teamSelect("away_team_id", "Гости")}
        <label>
          Начало
          <input type="datetime-local" required value={f.kickoff} onChange={(e) => setF({ ...f, kickoff: e.target.value })} />
        </label>
        <label>
          Турнир
          <select value={f.competition} onChange={(e) => setF({ ...f, competition: e.target.value as Match["competition"] })}>
            <option value="league">Чемпионат</option>
            <option value="cup">Кубок</option>
          </select>
        </label>
        <label>
          Тур / стадия
          <input value={f.round} maxLength={10} onChange={(e) => setF({ ...f, round: e.target.value })} />
        </label>
        <label>
          Коэффициент цены
          <input type="number" inputMode="decimal" min={0.1} max={10} step={0.01} value={f.price_factor} onChange={(e) => setF({ ...f, price_factor: Number(e.target.value) })} />
        </label>
        <label>
          Статус
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as MatchStatus })}>
            {(Object.keys(api.STATUS) as MatchStatus[]).map((s) => (
              <option key={s} value={s}>{api.STATUS[s]}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={f.big} onChange={(e) => setF({ ...f, big: e.target.checked })} />
          Главный матч
        </label>
      </div>
      <button className="btn red" disabled={busy}>{busy ? "Добавляем…" : "Добавить матч"}</button>
    </form>
  );
}

// ───────────── билеты ─────────────

function Tickets({ data, say, reload }: { data: Data; say: Say; reload: () => Promise<void> }) {
  const [matchId, setMatchId] = useState("");
  const [code, setCode] = useState("");
  const [list, setList] = useState<Ticket[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .loadTickets({ matchId: matchId || undefined, code: code.trim() || undefined })
      .then(setList)
      .catch((e) => say(api.errText(e), true));
  }, [matchId, code, say]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const cancel = async (t: Ticket) => {
    try {
      await api.cancelTicket(t.id);
      setConfirm(null);
      load();
      void reload();
      say(`Билет на место ${t.seat_id} отменён, место снова в продаже.`);
    } catch (e) {
      say(api.errText(e), true);
    }
  };
  const matchById = new Map(data.matches.map((m) => [m.id, m]));
  return (
    <>
      <section className="card">
        <div className="grid2">
          <label>
            Матч
            <select value={matchId} onChange={(e) => setMatchId(e.target.value)}>
              <option value="">Все матчи</option>
              {data.matches.map((m) => (
                <option key={m.id} value={m.id}>{matchName(data, m)}</option>
              ))}
            </select>
          </label>
          <label>
            Номер заказа
            <input value={code} placeholder="Например, KA-…" onChange={(e) => setCode(e.target.value)} />
          </label>
        </div>
        <p className="muted">Все заказы — тестовые, деньги не списывались. Показаны последние 100 билетов.</p>
      </section>
      {list === null ? (
        <p className="muted center">Загрузка…</p>
      ) : list.length === 0 ? (
        <p className="muted center">Билетов пока нет.</p>
      ) : (
        <ul className="tickets">
          {list.map((t) => {
            const m = matchById.get(t.match_id);
            return (
              <li key={t.id} className={"card ticket " + t.status}>
                <div>
                  <b>{t.seat_id}</b> · {money(t.price)}
                  <small>{m ? matchName(data, m) : t.match_id}</small>
                  <small>
                    Заказ {t.orders.code} · {t.orders.buyer_name} · {t.orders.buyer_phone}
                  </small>
                </div>
                {t.status === "valid" ? (
                  confirm === t.id ? (
                    <div className="row">
                      <button className="btn red sm" onClick={() => cancel(t)}>Да, отменить</button>
                      <button className="btn ghost sm" onClick={() => setConfirm(null)}>Нет</button>
                    </div>
                  ) : (
                    <button className="btn ghost sm" onClick={() => setConfirm(t.id)}>Отменить билет</button>
                  )
                ) : (
                  <span className="pill">{t.status === "cancelled" ? "отменён" : "использован"}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
