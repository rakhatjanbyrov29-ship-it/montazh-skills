/**
 * Спортивные вкладки админ-панели: «Состав», «Матч-центр», «Таблица», а также назначение редакторов.
 * Доступны администратору и спортивному редактору. Всё сохраняется в Supabase сразу.
 */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import * as api from "./api";
import * as sp from "./sportsApi";
import { Crest, ImagePick } from "./Teams";
import { NAT_CODES, POS_CODES, natName, posName } from "../squad/players";
import { computeStandings } from "../sports/standings";
import { DEFAULT_RULES, STAT_KEYS, liveMinute, type EventKind, type Fixture, type FixtureStatus, type LineupRow, type MatchEvent, type Period, type Rules, type Side, type Stat, type Tiebreak, type Tournament } from "../sports/types";

type Say = (text: string, bad?: boolean) => void;
const err = (say: Say) => (e: unknown) => say(api.errText(e), true);

// ═════════════════════════ СОСТАВ ═════════════════════════

const LINES: { id: sp.SquadPlayer["position"]; name: string }[] = [
  { id: "GK", name: "Вратарь" },
  { id: "DF", name: "Защитник" },
  { id: "MF", name: "Полузащитник" },
  { id: "FW", name: "Нападающий" },
];
const blankPlayer = (team: string): sp.SquadPlayer => ({
  team_id: team, full_name: "", shirt_number: null, position: "MF", photo_url: null, active: true,
  first_kk: "", first_ru: "", first_en: "", last_kk: "", last_ru: "", last_en: "", nat: "kz", born: null, pos_code: "cm", other_pos: [],
});

export function SquadAdmin({ say, isAdmin }: { say: Say; isAdmin: boolean }) {
  const [team, setTeam] = useState<string | null>(null);
  const [teams, setTeams] = useState<sp.TeamLite[]>([]);
  const [list, setList] = useState<sp.SquadPlayer[] | null>(null);
  const [edit, setEdit] = useState<sp.SquadPlayer | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    sp.loadTeams().then(setTeams).catch(err(say));
  }, [say]);
  const load = useCallback(async () => {
    try {
      const t = team ?? (await sp.homeClub());
      if (!t) return say("Не найден домашний клуб (команда с отметкой «наш клуб»).", true);
      setTeam(t);
      setList(await sp.loadSquad(t));
    } catch (e) {
      err(say)(e);
    }
  }, [team, say]);
  useEffect(() => void load(), [load]);
  const isHome = !!teams.find((t) => t.id === team)?.is_home_club;
  const shown = (list ?? []).filter((p) => {
    const w = q.trim().toLowerCase();
    return !w || `${p.shirt_number ?? ""} ${p.first_ru} ${p.last_ru} ${p.full_name}`.toLowerCase().includes(w);
  });

  if (edit) return <PlayerForm p={edit} home={isHome} say={say} done={(changed) => (setEdit(null), changed && void load())} />;
  return (
    <>
      <div className="row between">
        <p className="muted">
          Футболисты всех клубов. Наш клуб — на странице <a href="/squad" target="_blank" rel="noreferrer">/squad</a>, все клубы —{" "}
          <a href="/clubs" target="_blank" rel="noreferrer">/clubs</a>. Скрытые игроки со статистикой сезона попадают в архив клуба.
        </p>
        {team && <button className="btn red" onClick={() => setEdit(blankPlayer(team))}>Добавить футболиста</button>}
      </div>
      <div className="row">
        <label>
          Клуб
          <select value={team ?? ""} onChange={(e) => (setList(null), setTeam(e.target.value))}>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name_ru}{t.is_home_club ? " (наш клуб)" : ""}</option>)}
          </select>
        </label>
        <label className="grow">
          Поиск
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Фамилия или номер" />
        </label>
      </div>
      {!list ? (
        <p className="muted center">Загрузка…</p>
      ) : (
        <section className="card">
          <p className="muted">{list.filter((p) => p.active).length} в заявке · {list.filter((p) => !p.active).length} скрыто</p>
          <ul className="list players">
            {shown.map((p) => (
              <li key={p.id} className={p.active ? "" : "off"}>
                {p.photo_url ? <img className="crest" src={p.photo_url} alt="" width={44} height={44} /> : <span className="crest mono">{p.shirt_number ?? "—"}</span>}
                <div className="grow">
                  <b>{p.shirt_number ?? "—"} · {p.first_ru} {p.last_ru || p.full_name}</b>
                  <small>
                    {p.pos_code ? posName(p.pos_code).ru : LINES.find((l) => l.id === p.position)?.name}
                    {!p.active && " · скрыт"}
                    {isHome && !p.first_en && " · нет данных для страницы состава"}
                    {p.ext_id && " · данные лиги"}
                  </small>
                </div>
                {p.id && <a className="btn ghost sm" href={`/player/${p.id}`} target="_blank" rel="noreferrer">На сайте</a>}
                <button className="btn ghost sm" onClick={() => setEdit({ ...blankPlayer(p.team_id), ...p, other_pos: p.other_pos ?? [] })}>Изменить</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {isAdmin && <Editors say={say} />}
    </>
  );
}

function PlayerForm({ p: init, home, say, done }: { p: sp.SquadPlayer; home: boolean; say: Say; done: (changed: boolean) => void }) {
  const [p, setP] = useState(init);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<sp.SquadPlayer>) => setP((x) => ({ ...x, ...patch }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const clean = { ...p, full_name: `${p.first_ru || p.first_kk} ${p.last_ru || p.last_kk}`.trim() };
      for (const k of ["first_en", "last_en", "nat_note", "source_url"] as const) if (k in clean && !clean[k]) (clean as Record<string, unknown>)[k] = null;
      await sp.saveSquadPlayer(clean);
      say("Сохранено. Страницы сайта обновятся при следующем открытии.");
      done(true);
    } catch (x) {
      err(say)(x);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!p.id || !confirm("Удалить футболиста навсегда? Обычно достаточно снять отметку «Показывать на сайте».")) return;
    try {
      await sp.deleteSquadPlayer(p.id);
      say("Футболист удалён.");
      done(true);
    } catch (x) {
      err(say)(x);
    }
  };
  const txt = (k: keyof sp.SquadPlayer, label: string, req = false) => (
    <label>
      {label}
      <input value={(p[k] as string) ?? ""} required={req} maxLength={60} onChange={(e) => set({ [k]: e.target.value } as Partial<sp.SquadPlayer>)} />
    </label>
  );
  const numIn = (k: "height_cm" | "weight_kg", label: string, min: number, max: number) => (
    <label>
      {label}
      <input type="number" min={min} max={max} value={p[k] ?? ""} onChange={(e) => set({ [k]: e.target.value ? +e.target.value : null } as Partial<sp.SquadPlayer>)} />
    </label>
  );
  const hasNew = "height_cm" in init || "ext_id" in init;
  return (
    <>
      <form className="card" onSubmit={submit}>
        <h2>{p.id ? "Футболист" : "Новый футболист"}</h2>
        <div className="grid3">
          <label>
            Номер
            <input type="number" min={1} max={99} required={home} value={p.shirt_number ?? ""} onChange={(e) => set({ shirt_number: e.target.value ? +e.target.value : null })} />
          </label>
          <label>
            Линия
            <select value={p.position} onChange={(e) => set({ position: e.target.value as sp.SquadPlayer["position"] })}>
              {LINES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
          <label>
            Основная позиция
            <select value={p.pos_code ?? ""} onChange={(e) => set({ pos_code: e.target.value || null })}>
              <option value="">— по линии —</option>
              {POS_CODES.map((c) => <option key={c} value={c}>{posName(c).ru}</option>)}
            </select>
          </label>
        </div>
        <h3>Имя и фамилия на трёх языках</h3>
        <div className="grid3">
          {txt("first_kk", "Аты (қаз.)", true)}
          {txt("first_ru", "Имя (рус.)", true)}
          {txt("first_en", home ? "First name (eng.)" : "First name (eng.) — пусто: латиница автоматически", home)}
          {txt("last_kk", "Тегі (қаз.)", true)}
          {txt("last_ru", "Фамилия (рус.)", true)}
          {txt("last_en", home ? "Last name (eng.)" : "Last name (eng.) — пусто: латиница автоматически", home)}
        </div>
        <div className="grid3">
          <label>
            Гражданство
            <select value={p.nat ?? ""} onChange={(e) => set({ nat: e.target.value || null })}>
              <option value="">— не указано —</option>
              {p.nat && !NAT_CODES.includes(p.nat) && <option value={p.nat}>{p.nat.toUpperCase()}</option>}
              {NAT_CODES.map((c) => <option key={c} value={c}>{natName(c).ru}</option>)}
            </select>
          </label>
          <label>
            Дата рождения
            <input type="date" min="1950-01-01" max="2020-12-31" value={p.born ?? ""} onChange={(e) => set({ born: e.target.value || null })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={p.active} onChange={(e) => set({ active: e.target.checked })} /> Показывать на сайте (в заявке)
          </label>
        </div>
        {hasNew && (
          <>
            <h3>Данные лиги</h3>
            <div className="grid3">
              {numIn("height_cm", "Рост, см", 140, 220)}
              {numIn("weight_kg", "Вес, кг", 40, 130)}
              <label>
                Другое гражданство (примечание)
                <input value={p.nat_note ?? ""} maxLength={120} onChange={(e) => set({ nat_note: e.target.value })} />
              </label>
              <label>
                Источник (ссылка https://…)
                <input type="url" value={p.source_url ?? ""} maxLength={300} pattern="https://.+" onChange={(e) => set({ source_url: e.target.value })} />
              </label>
              <label>
                Дата проверки
                <input type="date" value={p.checked_at ?? ""} onChange={(e) => set({ checked_at: e.target.value || null })} />
              </label>
              <label>
                Код игрока в базе лиги
                <input value={p.ext_id ?? ""} readOnly disabled title="Заполняется импортом, по нему не дублируются игроки" />
              </label>
            </div>
          </>
        )}
        <h3>Другие позиции (до 4)</h3>
        <div className="chips pick">
          {POS_CODES.filter((c) => c !== p.pos_code).map((c) => {
            const on = p.other_pos.includes(c);
            return (
              <button
                type="button"
                key={c}
                className={`chip ${on ? "on" : ""}`}
                aria-pressed={on}
                onClick={() => set({ other_pos: on ? p.other_pos.filter((x) => x !== c) : [...p.other_pos, c].slice(0, 4) })}
              >
                {posName(c).ru}
              </button>
            );
          })}
        </div>
        <ImagePick label="Фото (только с разрешения правообладателя; лучше портрет на прозрачном фоне, PNG или WebP; уменьшится до 640 px)" value={p.photo_url} max={640} onChange={(v) => set({ photo_url: v })} say={say} />
        <div className="row">
          <button className="btn red" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить"}</button>
          <button type="button" className="btn ghost" onClick={() => done(false)}>Отмена</button>
          {p.id && <button type="button" className="btn ghost danger" onClick={remove}>Удалить</button>}
        </div>
      </form>
      {p.id && hasNew && <SeasonStatsEditor playerId={p.id} say={say} />}
    </>
  );
}

const STAT_LABEL: Record<(typeof sp.STAT_FIELDS)[number], string> = { games: "Матчи", starts: "В старте", minutes: "Минуты", goals: "Голы", assists: "Передачи", yellow: "Жёлтые", red: "Красные" };
const today = () => new Date().toISOString().slice(0, 10);

/** Статистика сезона игрока: по одной строке на турнир. Пустая строка — статистики нет (на сайте так и пишем). */
function SeasonStatsEditor({ playerId, say }: { playerId: string; say: Say }) {
  const [rows, setRows] = useState<sp.SeasonStat[] | null>(null);
  const [tours, setTours] = useState<Tournament[]>([]);
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    try {
      const [r, t] = await Promise.all([sp.loadSeasonStats(playerId), sp.loadTournaments()]);
      setRows(r);
      setTours(t);
    } catch (e) {
      err(say)(e);
      setRows([]);
    }
  }, [playerId, say]);
  useEffect(() => void load(), [load]);
  if (!rows) return <p className="muted center">Загрузка статистики…</p>;
  const free = tours.filter((t) => !rows.some((r) => r.tournament_id === t.id));
  const patch = (tid: string, x: Partial<sp.SeasonStat>) => setRows((rs) => rs!.map((r) => (r.tournament_id === tid ? { ...r, ...x } : r)));
  const save = async (r: sp.SeasonStat) => {
    if (r.starts > r.games) return say("«В старте» не может быть больше, чем матчей.", true);
    setBusy(r.tournament_id);
    try {
      await sp.saveSeasonStat({ ...r, source: r.source.trim() || "админ-панель", checked_at: r.checked_at || today() });
      say("Статистика сохранена.");
      await load();
    } catch (e) {
      err(say)(e);
    } finally {
      setBusy("");
    }
  };
  const remove = async (tid: string) => {
    if (!confirm("Удалить статистику за этот турнир? На сайте будет написано, что статистики нет.")) return;
    try {
      await sp.deleteSeasonStat(playerId, tid);
      say("Статистика удалена.");
      await load();
    } catch (e) {
      err(say)(e);
    }
  };
  return (
    <section className="card">
      <h2>Статистика сезона</h2>
      <p className="muted">Только официальные данные. Источник и дата проверки показываются на странице игрока.</p>
      {!rows.length && <p className="muted">Статистики пока нет.</p>}
      {rows.map((r) => (
        <div key={r.tournament_id} className="stat-row">
          <h3>{tours.find((t) => t.id === r.tournament_id)?.name_ru ?? r.tournament_id} {tours.find((t) => t.id === r.tournament_id)?.season}</h3>
          <div className="grid4">
            {sp.STAT_FIELDS.map((k) => (
              <label key={k}>
                {STAT_LABEL[k]}
                <input type="number" min={0} max={k === "minutes" ? 9999 : 99} value={r[k]} onChange={(e) => patch(r.tournament_id, { [k]: Math.max(0, +e.target.value || 0) })} />
              </label>
            ))}
            <label>
              Источник
              <input value={r.source} maxLength={80} onChange={(e) => patch(r.tournament_id, { source: e.target.value })} />
            </label>
            <label>
              Дата проверки
              <input type="date" value={r.checked_at} onChange={(e) => patch(r.tournament_id, { checked_at: e.target.value })} />
            </label>
          </div>
          <div className="row">
            <button className="btn red sm" disabled={busy === r.tournament_id} onClick={() => save(r)}>{busy === r.tournament_id ? "Сохраняем…" : "Сохранить"}</button>
            <button className="btn ghost sm danger" onClick={() => remove(r.tournament_id)}>Удалить</button>
          </div>
        </div>
      ))}
      {free.length > 0 && (
        <div className="row">
          <select id="add-tour" defaultValue={free[0].id} aria-label="Турнир">
            {free.map((t) => <option key={t.id} value={t.id}>{t.name_ru} {t.season}</option>)}
          </select>
          <button
            className="btn ghost sm"
            onClick={() => {
              const tid = (document.getElementById("add-tour") as HTMLSelectElement).value;
              setRows((rs) => [...rs!, { player_id: playerId, tournament_id: tid, games: 0, starts: 0, minutes: 0, goals: 0, assists: 0, yellow: 0, red: 0, source: "", checked_at: today() }]);
            }}
          >
            Добавить статистику турнира
          </button>
        </div>
      )}
    </section>
  );
}

/** Назначение спортивных редакторов (только администратор). */
function Editors({ say }: { say: Say }) {
  const [list, setList] = useState<{ user_id: string; email: string; role: string }[] | null>(null);
  const [email, setEmail] = useState("");
  const load = useCallback(() => void api.staff().then((l) => setList(l.filter((s) => s.role === "editor"))).catch(err(say)), [say]);
  useEffect(load, [load]);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const m = email.trim().toLowerCase();
    try {
      if (!(await api.setRoleByEmail(m, "editor"))) return say("Пользователь с такой почтой не найден. Сначала создайте его в Supabase: Authentication → Users → Add user.", true);
      setEmail("");
      say(`${m} теперь спортивный редактор.`);
      load();
    } catch (x) {
      err(say)(x);
    }
  };
  return (
    <section className="card staff">
      <h3>Спортивные редакторы</h3>
      <p className="muted">
        Редактор ведёт состав, матчи, LIVE и таблицу. Цены, места, билеты, заказы, платежи и данные покупателей ему недоступны — это проверяет сама база.
      </p>
      <form className="row" onSubmit={add}>
        <input type="email" placeholder="Почта редактора" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Почта редактора" />
        <button className="btn red sm" disabled={!email.trim()}>Сделать редактором</button>
      </form>
      {list && (
        <ul className="list">
          {list.map((s) => (
            <li key={s.user_id}>
              <span>{s.email}</span>
              <button className="btn ghost sm" onClick={() => api.setRoleByEmail(s.email, "fan").then(() => (say(`${s.email} больше не редактор.`), load()), err(say))}>
                Снять роль
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ═════════════════════════ МАТЧ-ЦЕНТР ═════════════════════════

const STATUS: Record<FixtureStatus, string> = {
  scheduled: "По расписанию",
  live: "Идёт",
  ht: "Перерыв",
  finished: "Завершён",
  postponed: "Перенесён",
  cancelled: "Отменён",
};
const EVENTS: { id: EventKind; name: string }[] = [
  { id: "goal", name: "Гол" },
  { id: "pen_goal", name: "Гол с пенальти" },
  { id: "own_goal", name: "Автогол (игрок этой команды)" },
  { id: "pen_miss", name: "Незабитый пенальти" },
  { id: "yellow", name: "Жёлтая карточка" },
  { id: "second_yellow", name: "Вторая жёлтая" },
  { id: "red", name: "Красная карточка" },
  { id: "sub", name: "Замена" },
  { id: "var", name: "VAR" },
];
const STAT_RU: Record<(typeof STAT_KEYS)[number], string> = {
  possession: "Владение, %", shots: "Удары", shots_on: "В створ", corners: "Угловые", offsides: "Офсайды", fouls: "Нарушения",
};

interface Ctx { teams: sp.TeamLite[]; tours: Tournament[]; tmatches: Awaited<ReturnType<typeof sp.loadTicketMatches>> }
const tname = (ctx: Ctx, id: string) => ctx.teams.find((t) => t.id === id)?.name_ru ?? id;

export function LiveAdmin({ say }: { say: Say }) {
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [list, setList] = useState<Fixture[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [tf, setTf] = useState("");
  const load = useCallback(async () => {
    try {
      const [teams, tours, tmatches, fx] = await Promise.all([sp.loadTeams(), sp.loadTournaments(), sp.loadTicketMatches(), sp.loadFixtures()]);
      setCtx({ teams, tours, tmatches });
      setList(fx);
    } catch (e) {
      err(say)(e);
    }
  }, [say]);
  useEffect(() => void load(), [load]);

  if (!ctx || !list) return <p className="muted center">Загрузка…</p>;
  if (open) return <FixtureControl id={open} ctx={ctx} say={say} back={() => (setOpen(null), void load())} />;
  const shown = list.filter((f) => !tf || f.tournament_id === tf);
  return (
    <>
      <div className="row between">
        <p className="muted">
          Матчи для страницы <a href="/match" target="_blank" rel="noreferrer">/match</a>. Вводите только официальные данные. В таблицу попадают лишь завершённые матчи с отметкой «Результат подтверждён».
        </p>
        <button className="btn red" onClick={() => setCreating(true)}>Добавить матч</button>
      </div>
      {creating && <FixtureForm ctx={ctx} say={say} done={(f) => (setCreating(false), f && (setOpen(f.id), void load()))} />}
      {!ctx.tours.length && <p className="err">Сначала создайте турнир на вкладке «Таблица».</p>}
      <div className="row" style={{ marginBottom: 10 }}>
        <select value={tf} onChange={(e) => setTf(e.target.value)} aria-label="Турнир">
          <option value="">Все турниры</option>
          {ctx.tours.map((t) => <option key={t.id} value={t.id}>{t.name_ru} {t.season}</option>)}
        </select>
      </div>
      <section className="card">
        {!shown.length ? (
          <p className="muted">Матчей пока нет.</p>
        ) : (
          <ul className="list fxlist">
            {shown.map((f) => (
              <li key={f.id}>
                <span className={`pill st-${f.status}`}>{STATUS[f.status]}</span>
                <div className="grow">
                  <b>{tname(ctx, f.home_team_id)} {f.home_score ?? "–"} : {f.away_score ?? "–"} {tname(ctx, f.away_team_id)}</b>
                  <small>{api.fmtKickoff(f.kickoff)}{f.round && ` · тур ${f.round}`}{f.status === "finished" && (f.confirmed ? " · подтверждён" : " · НЕ подтверждён")}</small>
                </div>
                <button className="btn sm" onClick={() => setOpen(f.id)}>Открыть</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function FixtureForm({ ctx, say, done, init }: { ctx: Ctx; say: Say; done: (f: Fixture | null) => void; init?: Fixture }) {
  const main = ctx.tours.find((t) => t.is_main) ?? ctx.tours[0];
  const home = ctx.teams.find((t) => t.is_home_club);
  const [f, setF] = useState<sp.NewFixture>(
    init
      ? { tournament_id: init.tournament_id, round: init.round, home_team_id: init.home_team_id, away_team_id: init.away_team_id, kickoff: init.kickoff, venue: init.venue, ticket_match_id: init.ticket_match_id }
      : { tournament_id: main?.id ?? null, round: "", home_team_id: home?.id ?? "", away_team_id: "", kickoff: "", venue: "", ticket_match_id: null },
  );
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<sp.NewFixture>) => setF((x) => ({ ...x, ...p }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.home_team_id === f.away_team_id) return say("Хозяева и гости должны быть разными командами.", true);
    setBusy(true);
    try {
      const saved = init ? await sp.updateFixture(init.id, f) : await sp.createFixture(f);
      say("Матч сохранён.");
      done(saved);
    } catch (x) {
      err(say)(x);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>{init ? "Данные матча" : "Новый матч"}</h2>
      <div className="grid3">
        <label>
          Турнир
          <select value={f.tournament_id ?? ""} onChange={(e) => set({ tournament_id: e.target.value || null })}>
            <option value="">Товарищеский / без турнира</option>
            {ctx.tours.map((t) => <option key={t.id} value={t.id}>{t.name_ru} {t.season}</option>)}
          </select>
        </label>
        <label>
          Тур / стадия
          <input value={f.round} maxLength={30} placeholder="например, 5" onChange={(e) => set({ round: e.target.value })} />
        </label>
        <label>
          Начало (время Кызылорды)
          <input type="datetime-local" required value={f.kickoff ? api.toLocalInput(f.kickoff) : ""} onChange={(e) => set({ kickoff: e.target.value ? api.fromLocalInput(e.target.value) : "" })} />
        </label>
        <label>
          Хозяева
          <select required value={f.home_team_id} onChange={(e) => set({ home_team_id: e.target.value })}>
            <option value="">—</option>
            {ctx.teams.map((t) => <option key={t.id} value={t.id}>{t.name_ru}</option>)}
          </select>
        </label>
        <label>
          Гости
          <select required value={f.away_team_id} onChange={(e) => set({ away_team_id: e.target.value })}>
            <option value="">—</option>
            {ctx.teams.map((t) => <option key={t.id} value={t.id}>{t.name_ru}</option>)}
          </select>
        </label>
        <label>
          Стадион
          <input value={f.venue} maxLength={80} onChange={(e) => set({ venue: e.target.value })} />
        </label>
        <label>
          Продажа билетов (кнопка «Купить билет»)
          <select value={f.ticket_match_id ?? ""} onChange={(e) => set({ ticket_match_id: e.target.value || null })}>
            <option value="">— не связан —</option>
            {ctx.tmatches.map((m) => <option key={m.id} value={m.id}>{tname(ctx, m.home_team_id)} — {tname(ctx, m.away_team_id)}, {api.fmtKickoff(m.kickoff)}</option>)}
          </select>
        </label>
      </div>
      <div className="row">
        <button className="btn red" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить"}</button>
        <button type="button" className="btn ghost" onClick={() => done(null)}>Отмена</button>
      </div>
    </form>
  );
}

function FixtureControl({ id, ctx, say, back }: { id: string; ctx: Ctx; say: Say; back: () => void }) {
  const [f, setF] = useState<Fixture | null>(null);
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [stats, setStats] = useState<Stat[]>([]);
  const [lineups, setLineups] = useState<LineupRow[]>([]);
  const [editInfo, setEditInfo] = useState(false);
  const [, tick] = useState(0);
  const reload = useCallback(async () => {
    try {
      const [fx, ev, st, lu] = await Promise.all([sp.getFixture(id), sp.loadEvents(id), sp.loadStats(id), sp.loadLineups(id)]);
      setF(fx), setEvents(ev), setStats(st), setLineups(lu);
    } catch (e) {
      err(say)(e);
    }
  }, [id, say]);
  useEffect(() => void reload(), [reload]);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, []);
  if (!f) return <p className="muted center">Загрузка…</p>;

  const patch = async (p: Partial<Fixture>, msg?: string) => {
    try {
      setF(await sp.updateFixture(f.id, p));
      if (msg) say(msg);
    } catch (e) {
      err(say)(e);
    }
  };
  const now = () => new Date().toISOString();
  const phase = (status: FixtureStatus, period: Period | null, clock: boolean, msg: string) =>
    patch({ status, period, clock_start: clock ? now() : null, minute: null, ...(status !== "finished" ? { confirmed: false } : {}) }, msg);
  const m = liveMinute(f);
  const home = tname(ctx, f.home_team_id);
  const away = tname(ctx, f.away_team_id);
  const sideName = (s: Side) => (s === "home" ? home : away);

  return (
    <>
      <div className="row between">
        <button className="btn ghost sm" onClick={back}>← Все матчи</button>
        <a className="btn ghost sm" href={`/match?m=${f.id}`} target="_blank" rel="noreferrer">Открыть на сайте</a>
      </div>
      <section className="card live-head">
        <div className="lh-teams">
          <Crest t={ctx.teams.find((t) => t.id === f.home_team_id) ?? { short: "?", color: "#333", ink: "#fff", logo_url: null }} />
          <b className="lh-score">{f.home_score ?? "–"} : {f.away_score ?? "–"}</b>
          <Crest t={ctx.teams.find((t) => t.id === f.away_team_id) ?? { short: "?", color: "#333", ink: "#fff", logo_url: null }} />
        </div>
        <p className="center-t"><b>{home}</b> — <b>{away}</b> · {api.fmtKickoff(f.kickoff)}</p>
        <p className="center-t">
          <span className={`pill st-${f.status}`}>{STATUS[f.status]}{f.period && f.status === "live" && ` · ${{ "1h": "1-й тайм", "2h": "2-й тайм", et1: "доп. время 1", et2: "доп. время 2", pen: "пенальти" }[f.period]}`}</span>
          {m && <b className="lh-min"> {m.extra ? `${m.min}+${m.extra}'` : `${m.min}'`}</b>}
          <small className="muted"> · версия {f.version}</small>
        </p>
        <div className="phase">
          <button className="btn sm" onClick={() => phase("live", "1h", true, "1-й тайм начался")}>▶ 1-й тайм</button>
          <button className="btn sm" onClick={() => phase("ht", null, false, "Перерыв")}>Перерыв</button>
          <button className="btn sm" onClick={() => phase("live", "2h", true, "2-й тайм начался")}>▶ 2-й тайм</button>
          <button className="btn sm" onClick={() => phase("live", "et1", true, "Дополнительное время")}>Доп. 1</button>
          <button className="btn sm" onClick={() => phase("live", "et2", true, "Дополнительное время, 2-я часть")}>Доп. 2</button>
          <button className="btn sm" onClick={() => phase("live", "pen", false, "Серия пенальти")}>Пенальти</button>
          <button className="btn red sm" onClick={() => phase("finished", null, false, "Матч завершён. Проверьте счёт и подтвердите результат.")}>■ Завершить</button>
        </div>
        <div className="phase">
          <button className="btn ghost sm" onClick={() => phase("scheduled", null, false, "Матч снова по расписанию")}>По расписанию</button>
          <button className="btn ghost sm" onClick={() => phase("postponed", null, false, "Матч перенесён")}>Перенесён</button>
          <button className="btn ghost sm" onClick={() => phase("cancelled", null, false, "Матч отменён")}>Отменён</button>
          <label className="inline">
            Минута вручную
            <input type="number" min={0} max={150} defaultValue={f.minute ?? ""} key={f.version} onBlur={(e) => e.target.value !== String(f.minute ?? "") && patch({ minute: e.target.value ? +e.target.value : null, clock_start: null }, "Минута сохранена (часы остановлены)")} />
          </label>
        </div>
      </section>

      <section className="card">
        <h3>Счёт</h3>
        <label className="check">
          <input type="checkbox" checked={f.auto_score} onChange={(e) => patch({ auto_score: e.target.checked }, e.target.checked ? "Счёт считается по голам из хронологии" : "Счёт вводится вручную")} />
          Считать счёт автоматически по голам в хронологии
        </label>
        <div className="grid2">
          {(["home", "away"] as const).map((s) => {
            const k = s === "home" ? "home_score" : "away_score";
            const pk = s === "home" ? "home_pen" : "away_pen";
            return (
              <div key={s} className="scorebox">
                <b>{sideName(s)}</b>
                <div className="row">
                  <button className="btn sm" disabled={f.auto_score || !f[k]} onClick={() => patch({ [k]: Math.max(0, (f[k] ?? 0) - 1) })}>−</button>
                  <span className="big">{f[k] ?? "–"}</span>
                  <button className="btn sm" disabled={f.auto_score} onClick={() => patch({ [k]: (f[k] ?? 0) + 1 })}>+</button>
                  <label className="inline">
                    Пенальти (серия)
                    <input type="number" min={0} max={99} defaultValue={f[pk] ?? ""} key={`${f.version}${pk}`} onBlur={(e) => e.target.value !== String(f[pk] ?? "") && patch({ [pk]: e.target.value === "" ? null : +e.target.value })} />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
        {f.status === "finished" && (
          <label className="check confirm">
            <input type="checkbox" checked={f.confirmed} onChange={(e) => patch({ confirmed: e.target.checked }, e.target.checked ? "Результат подтверждён — он учтён в таблице" : "Подтверждение снято — матч убран из таблицы")} />
            Результат подтверждён (официальный протокол) — учитывать в турнирной таблице
          </label>
        )}
      </section>

      <EventsEditor f={f} events={events} lineups={lineups} sideName={sideName} say={say} changed={reload} />
      <StatsEditor f={f} stats={stats} sideName={sideName} say={say} changed={reload} />
      <LineupsEditor f={f} lineups={lineups} sideName={sideName} ctx={ctx} say={say} changed={reload} patch={patch} />

      {editInfo ? (
        <FixtureForm ctx={ctx} say={say} init={f} done={(x) => (setEditInfo(false), x && setF(x))} />
      ) : (
        <div className="row">
          <button className="btn ghost" onClick={() => setEditInfo(true)}>Изменить дату, команды, турнир</button>
          <button
            className="btn ghost danger"
            onClick={() => confirm("Удалить матч со всеми событиями, статистикой и составами?") && sp.deleteFixture(f.id).then(() => (say("Матч удалён."), back()), err(say))}
          >
            Удалить матч
          </button>
        </div>
      )}
    </>
  );
}

function EventsEditor({ f, events, lineups, sideName, say, changed }: { f: Fixture; events: MatchEvent[]; lineups: LineupRow[]; sideName: (s: Side) => string; say: Say; changed: () => void }) {
  const m = liveMinute(f);
  const [e, setE] = useState({ kind: "goal" as EventKind, side: "home" as Side, minute: "", extra: "", player: "", player2: "", note: "" });
  const set = (p: Partial<typeof e>) => setE((x) => ({ ...x, ...p }));
  const names = lineups.filter((l) => l.side === e.side).map((l) => (l.number ? `${l.name}` : l.name));
  const add = async (ev: FormEvent) => {
    ev.preventDefault();
    const minute = e.minute !== "" ? +e.minute : m?.min;
    if (minute === undefined) return say("Укажите минуту.", true);
    try {
      await sp.addEvent(f.id, { kind: e.kind, side: e.side, minute, extra: e.extra ? +e.extra : m && !e.minute && m.extra ? m.extra : null, player: e.player.trim(), player2: e.player2.trim(), note: e.note.trim() });
      set({ minute: "", extra: "", player: "", player2: "", note: "" });
      say("Событие добавлено.");
      changed();
    } catch (x) {
      err(say)(x);
    }
  };
  return (
    <section className="card">
      <h3>Хронология: голы, карточки, замены</h3>
      <form className="evform" onSubmit={add}>
        <select value={e.kind} onChange={(x) => set({ kind: x.target.value as EventKind })} aria-label="Событие">
          {EVENTS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
        </select>
        <select value={e.side} onChange={(x) => set({ side: x.target.value as Side })} aria-label="Команда">
          <option value="home">{sideName("home")}</option>
          <option value="away">{sideName("away")}</option>
        </select>
        <input type="number" min={0} max={130} placeholder={m ? `${m.min}` : "мин."} value={e.minute} onChange={(x) => set({ minute: x.target.value })} aria-label="Минута" />
        <input type="number" min={1} max={30} placeholder="+доб." value={e.extra} onChange={(x) => set({ extra: x.target.value })} aria-label="Добавленное время" />
        <input list={`pl-${e.side}`} placeholder={e.kind === "sub" ? "Вышел (кто вошёл)" : "Игрок"} value={e.player} maxLength={80} onChange={(x) => set({ player: x.target.value })} aria-label="Игрок" />
        {(e.kind === "goal" || e.kind === "sub") && (
          <input list={`pl-${e.side}`} placeholder={e.kind === "sub" ? "Ушёл (кого заменили)" : "Ассистент"} value={e.player2} maxLength={80} onChange={(x) => set({ player2: x.target.value })} aria-label="Второй игрок" />
        )}
        <input placeholder="Комментарий" value={e.note} maxLength={120} onChange={(x) => set({ note: x.target.value })} aria-label="Комментарий" />
        <button className="btn red">Добавить</button>
        <datalist id={`pl-${e.side}`}>{names.map((n) => <option key={n} value={n} />)}</datalist>
      </form>
      <p className="muted small">Пустая минута = текущая минута матча. Автогол записывайте за команду игрока, забившего в свои ворота — очко получит соперник.</p>
      {!events.length ? (
        <p className="muted">Событий нет.</p>
      ) : (
        <ul className="list evlist">
          {events.map((x) => (
            <li key={x.id}>
              <b className="em">{x.minute}{x.extra ? `+${x.extra}` : ""}'</b>
              <div className="grow">
                <b>{EVENTS.find((k) => k.id === x.kind)?.name} · {sideName(x.side)}</b>
                <small>{x.player}{x.player2 && (x.kind === "sub" ? ` ↔ ${x.player2}` : ` (пас: ${x.player2})`)}{x.note && ` · ${x.note}`}</small>
              </div>
              <button className="btn ghost sm" onClick={() => sp.deleteEvent(x.id).then(() => (say("Событие удалено."), changed()), err(say))}>Удалить</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StatsEditor({ f, stats, sideName, say, changed }: { f: Fixture; stats: Stat[]; sideName: (s: Side) => string; say: Say; changed: () => void }) {
  const init = () => {
    const blank = (side: Side): Stat => ({ side, possession: null, shots: null, shots_on: null, corners: null, offsides: null, fouls: null });
    return { home: stats.find((s) => s.side === "home") ?? blank("home"), away: stats.find((s) => s.side === "away") ?? blank("away") };
  };
  const [v, setV] = useState(init);
  useEffect(() => setV(init()), [stats]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const hp = v.home.possession;
    const ap = v.away.possession;
    if (hp !== null && ap !== null && hp + ap !== 100) return say("Владение мячом в сумме должно быть 100%.", true);
    try {
      await sp.saveStats(f.id, [v.home, v.away]);
      say("Статистика сохранена.");
      changed();
    } catch (x) {
      err(say)(x);
    }
  };
  const num = (side: Side, k: (typeof STAT_KEYS)[number]) => (
    <input
      type="number"
      min={0}
      max={k === "possession" ? 100 : 99}
      value={v[side][k] ?? ""}
      aria-label={`${STAT_RU[k]} — ${sideName(side)}`}
      onChange={(e) => {
        const val = e.target.value === "" ? null : +e.target.value;
        setV((x) => {
          const next = { ...x, [side]: { ...x[side], [k]: val } };
          // владение: второе значение дополняем до 100
          if (k === "possession" && val !== null && val <= 100) next[side === "home" ? "away" : "home"] = { ...next[side === "home" ? "away" : "home"], possession: 100 - val };
          return next;
        });
      }}
    />
  );
  return (
    <form className="card" onSubmit={save}>
      <h3>Статистика</h3>
      <table className="sttable">
        <thead>
          <tr><th>{sideName("home")}</th><th /><th>{sideName("away")}</th></tr>
        </thead>
        <tbody>
          {STAT_KEYS.map((k) => (
            <tr key={k}><td>{num("home", k)}</td><th>{STAT_RU[k]}</th><td>{num("away", k)}</td></tr>
          ))}
        </tbody>
      </table>
      <button className="btn red">Сохранить статистику</button>
    </form>
  );
}

const parseLines = (text: string, starter: boolean) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(\d{1,2})[\s.,)-]+(.+)$/);
      return { starter, number: m ? +m[1] : null, name: (m ? m[2] : l).trim().slice(0, 80) };
    });
const toLines = (rows: LineupRow[]) => rows.map((r) => (r.number ? `${r.number} ${r.name}` : r.name)).join("\n");

function LineupsEditor({ f, lineups, sideName, ctx, say, changed, patch }: { f: Fixture; lineups: LineupRow[]; sideName: (s: Side) => string; ctx: Ctx; say: Say; changed: () => void; patch: (p: Partial<Fixture>, msg?: string) => Promise<void> }) {
  return (
    <section className="card">
      <h3>Составы и тактические схемы</h3>
      <p className="muted small">
        Стартовый состав — по одному игроку в строке «номер имя», по порядку: вратарь, затем линии от защиты к нападению, в каждой линии слева направо.
        Если число игроков совпадает со схемой (например, 4-3-3 = 1 + 10), на сайте появится расстановка на поле.
      </p>
      <div className="grid2">
        {(["home", "away"] as const).map((s) => (
          <SideLineup key={s} side={s} f={f} rows={lineups.filter((l) => l.side === s)} name={sideName(s)} ctx={ctx} say={say} changed={changed} patch={patch} />
        ))}
      </div>
    </section>
  );
}

function SideLineup({ side, f, rows, name, ctx, say, changed, patch }: { side: Side; f: Fixture; rows: LineupRow[]; name: string; ctx: Ctx; say: Say; changed: () => void; patch: (p: Partial<Fixture>, msg?: string) => Promise<void> }) {
  const [st, setSt] = useState(() => toLines(rows.filter((r) => r.starter)));
  const [bn, setBn] = useState(() => toLines(rows.filter((r) => !r.starter)));
  const fk = side === "home" ? "home_formation" : "away_formation";
  const [fm, setFm] = useState(f[fk] ?? "");
  const teamId = side === "home" ? f.home_team_id : f.away_team_id;
  const isClub = ctx.teams.find((t) => t.id === teamId)?.is_home_club;
  const starters = parseLines(st, true);
  const need = fm && /^[1-6](-[1-6]){1,4}$/.test(fm) ? 1 + fm.split("-").reduce((a, n) => a + +n, 0) : null;
  const fromSquad = async () => {
    try {
      const list = (await sp.loadSquad(teamId)).filter((p) => p.active);
      const order = { GK: 0, DF: 1, MF: 2, FW: 3 };
      list.sort((a, b) => order[a.position] - order[b.position] || (a.shirt_number ?? 99) - (b.shirt_number ?? 99));
      setBn(list.map((p) => `${p.shirt_number ?? ""} ${p.first_ru ? `${p.first_ru} ${p.last_ru}` : p.full_name}`.trim()).join("\n"));
      say("Состав клуба добавлен в «Запасные» — перенесите 11 игроков в стартовый состав.");
    } catch (e) {
      err(say)(e);
    }
  };
  const save = async () => {
    if (fm && !/^[1-6](-[1-6]){1,4}$/.test(fm)) return say("Схема записывается так: 4-4-2, 4-2-3-1, 3-5-2.", true);
    try {
      if ((fm || null) !== f[fk]) await patch({ [fk]: fm || null });
      await sp.saveLineup(f.id, side, [...starters, ...parseLines(bn, false)]);
      say(`Состав «${name}» сохранён.`);
      changed();
    } catch (e) {
      err(say)(e);
    }
  };
  return (
    <div className="lineup-ed">
      <h4>{name}</h4>
      <label>
        Схема
        <input value={fm} placeholder="4-3-3" maxLength={11} onChange={(e) => setFm(e.target.value.trim())} />
      </label>
      <label>
        Стартовый состав {need && <small className={starters.length === need ? "ok" : "warn"}>({starters.length} из {need})</small>}
        <textarea rows={11} value={st} onChange={(e) => setSt(e.target.value)} placeholder={"1 Вратарь\n5 Защитник\n…"} />
      </label>
      <label>
        Запасные
        <textarea rows={6} value={bn} onChange={(e) => setBn(e.target.value)} />
      </label>
      <div className="row">
        <button type="button" className="btn red sm" onClick={save}>Сохранить состав</button>
        {isClub && <button type="button" className="btn ghost sm" onClick={fromSquad}>Взять из состава клуба</button>}
      </div>
    </div>
  );
}

// ═════════════════════════ ТАБЛИЦА ═════════════════════════

const TB: { id: Tiebreak; name: string }[] = [
  { id: "h2h_points", name: "Очки в личных встречах" },
  { id: "h2h_gd", name: "Разница мячей в личных встречах" },
  { id: "h2h_gf", name: "Забитые в личных встречах" },
  { id: "gd", name: "Общая разница мячей" },
  { id: "gf", name: "Всего забито" },
  { id: "wins", name: "Число побед" },
  { id: "away_gf", name: "Забито на выезде" },
];
const zonesText = (z: Rules["zones"]) => (z ?? []).map((x) => `${x.from}-${x.to} ${x.kind}${x.label ? ` ${x.label}` : ""}`).join("\n");
const parseZones = (t: string): NonNullable<Rules["zones"]> =>
  t
    .split("\n")
    .map((l) => l.trim().match(/^(\d+)\s*-\s*(\d+)\s+(top|euro|playoff|down)\s*(.*)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ from: +m[1], to: +m[2], kind: m[3] as "top", label: m[4] || undefined }));

export function TableAdmin({ say }: { say: Say }) {
  const [tours, setTours] = useState<Tournament[] | null>(null);
  const [teams, setTeams] = useState<sp.TeamLite[]>([]);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [tid, setTid] = useState<string>("");
  const [members, setMembers] = useState<string[]>([]);
  const [adj, setAdj] = useState<sp.AdjRow[]>([]);
  const [editT, setEditT] = useState<{ t: Tournament; isNew: boolean } | null>(null);
  const load = useCallback(async () => {
    try {
      const [t, tm, fx] = await Promise.all([sp.loadTournaments(), sp.loadTeams(), sp.loadFixtures()]);
      setTours(t), setTeams(tm), setFixtures(fx);
      setTid((cur) => cur || t[0]?.id || "");
    } catch (e) {
      err(say)(e);
    }
  }, [say]);
  useEffect(() => void load(), [load]);
  const loadT = useCallback(async () => {
    if (!tid) return;
    try {
      const [m, a] = await Promise.all([sp.loadTournamentTeams(tid), sp.loadAdjustments(tid)]);
      setMembers(m), setAdj(a);
    } catch (e) {
      err(say)(e);
    }
  }, [tid, say]);
  useEffect(() => void loadT(), [loadT]);

  const tour = tours?.find((t) => t.id === tid);
  const rows = useMemo(
    () => (tour ? computeStandings({ tournament: tour.id, teams: members, fixtures, adjust: adj.map((a) => ({ t: a.tournament_id, team: a.team_id, points: a.points, reason: a.reason })), rules: tour.rules }) : []),
    [tour, members, fixtures, adj],
  );
  const pending = fixtures.filter((f) => f.tournament_id === tid && f.status === "finished" && !f.confirmed).length;
  const name = (id: string) => teams.find((t) => t.id === id)?.name_ru ?? id;

  if (!tours) return <p className="muted center">Загрузка…</p>;
  if (editT) return <TournamentForm init={editT.t} isNew={editT.isNew} say={say} done={(ok) => (setEditT(null), ok && void load())} />;
  return (
    <>
      <div className="row between">
        <p className="muted">
          Таблица на сайте пересчитывается сама по подтверждённым результатам матчей, правилам турнира и поправкам ниже. Порядок при равенстве очков сверьте с регламентом КПЛ.
        </p>
        <button
          className="btn red"
          onClick={() => setEditT({ t: { id: "", name_kk: "", name_ru: "", name_en: "", season: String(new Date().getFullYear()), kind: "league", rules: DEFAULT_RULES, is_main: !tours.length, sort: 0 }, isNew: true })}
        >
          Новый турнир
        </button>
      </div>
      {!tours.length ? (
        <p className="muted">Турниров пока нет.</p>
      ) : (
        <>
          <div className="row" style={{ marginBottom: 12 }}>
            <select value={tid} onChange={(e) => setTid(e.target.value)} aria-label="Турнир">
              {tours.map((t) => <option key={t.id} value={t.id}>{t.name_ru} {t.season}{t.is_main ? " (главный)" : ""}</option>)}
            </select>
            {tour && <button className="btn ghost sm" onClick={() => setEditT({ t: tour, isNew: false })}>Правила и название</button>}
          </div>
          {pending > 0 && <p className="err">Завершённых, но не подтверждённых матчей: {pending}. Они не учитываются в таблице — подтвердите их на вкладке «Матч-центр».</p>}
          <section className="card">
            <h3>Таблица (как на сайте)</h3>
            <div className="tscroll">
              <table className="standings">
                <thead><tr><th>#</th><th className="l">Команда</th><th>И</th><th>В</th><th>Н</th><th>П</th><th>Мячи</th><th>РМ</th><th>О</th><th>Форма</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.team} className={teams.find((t) => t.id === r.team)?.is_home_club ? "club" : ""}>
                      <td>{r.pos}</td><td className="l">{name(r.team)}{r.adj ? ` (${r.adj > 0 ? "+" : ""}${r.adj})` : ""}</td><td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td>
                      <td>{r.gf}:{r.ga}</td><td>{r.gd}</td><td><b>{r.pts}</b></td><td className="form">{r.form.map((x) => ({ W: "В", D: "Н", L: "П" })[x.r]).join(" ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card">
            <h3>Участники турнира</h3>
            <p className="muted small">Новую команду сначала добавьте на вкладке «Команды».</p>
            <div className="chips pick">
              {teams.map((t) => {
                const on = members.includes(t.id);
                return (
                  <button key={t.id} type="button" className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => sp.setTournamentTeam(tid, t.id, !on).then(loadT, err(say))}>
                    {t.name_ru}
                  </button>
                );
              })}
            </div>
          </section>
          <AdjustForm tid={tid} teams={teams.filter((t) => members.includes(t.id))} list={adj} say={say} changed={loadT} name={name} />
        </>
      )}
    </>
  );
}

function AdjustForm({ tid, teams, list, say, changed, name }: { tid: string; teams: sp.TeamLite[]; list: sp.AdjRow[]; say: Say; changed: () => void; name: (id: string) => string }) {
  const [team, setTeam] = useState("");
  const [pts, setPts] = useState("");
  const [reason, setReason] = useState("");
  const add = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await sp.addAdjustment({ tournament_id: tid, team_id: team, points: +pts, reason: reason.trim() });
      setPts(""), setReason("");
      say("Поправка добавлена.");
      changed();
    } catch (x) {
      err(say)(x);
    }
  };
  return (
    <section className="card">
      <h3>Поправки очков (решения КДК и т. п.)</h3>
      <form className="row" onSubmit={add}>
        <select required value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Команда">
          <option value="">Команда…</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name_ru}</option>)}
        </select>
        <input type="number" required min={-99} max={99} placeholder="−3" value={pts} onChange={(e) => setPts(e.target.value)} style={{ width: 100 }} aria-label="Очки" />
        <input required maxLength={200} placeholder="Причина (видна на сайте)" value={reason} onChange={(e) => setReason(e.target.value)} style={{ flex: "1 1 220px", width: "auto" }} aria-label="Причина" />
        <button className="btn red sm">Добавить</button>
      </form>
      <ul className="list">
        {list.map((a) => (
          <li key={a.id}>
            <span>{name(a.team_id)}: {a.points > 0 ? `+${a.points}` : a.points} — {a.reason}</span>
            <button className="btn ghost sm" onClick={() => sp.deleteAdjustment(a.id).then(changed, err(say))}>Удалить</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TournamentForm({ init, isNew, say, done }: { init: Tournament; isNew: boolean; say: Say; done: (ok: boolean) => void }) {
  const [t, setT] = useState(init);
  const [zones, setZones] = useState(zonesText(init.rules.zones));
  const rules = { ...DEFAULT_RULES, ...t.rules };
  const setR = (p: Partial<Rules>) => setT((x) => ({ ...x, rules: { ...rules, ...p } }));
  const move = (i: number, d: number) => {
    const tb = [...rules.tiebreak];
    const j = i + d;
    if (j < 0 || j >= tb.length) return;
    [tb[i], tb[j]] = [tb[j], tb[i]];
    setR({ tiebreak: tb });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await sp.saveTournament({ ...t, rules: { ...rules, zones: parseZones(zones) } }, isNew);
      say("Турнир сохранён.");
      done(true);
    } catch (x) {
      err(say)(x);
    }
  };
  const txt = (k: "name_kk" | "name_ru" | "name_en" | "season", label: string) => (
    <label>
      {label}
      <input required value={t[k]} maxLength={80} onChange={(e) => setT({ ...t, [k]: e.target.value })} />
    </label>
  );
  return (
    <form className="card" onSubmit={submit}>
      <h2>{isNew ? "Новый турнир" : "Турнир"}</h2>
      <div className="grid3">
        <label>
          Код (латиница)
          <input required disabled={!isNew} pattern="[a-z0-9-]{2,40}" value={t.id} placeholder="kpl-2027" onChange={(e) => setT({ ...t, id: e.target.value.toLowerCase() })} />
        </label>
        {txt("season", "Сезон")}
        <label>
          Тип
          <select value={t.kind} onChange={(e) => setT({ ...t, kind: e.target.value as Tournament["kind"] })}>
            <option value="league">Чемпионат (таблица)</option>
            <option value="cup">Кубок</option>
            <option value="friendly">Товарищеские</option>
          </select>
        </label>
        {txt("name_kk", "Атауы (қаз.)")}
        {txt("name_ru", "Название (рус.)")}
        {txt("name_en", "Name (eng.)")}
        <label className="check">
          <input type="checkbox" checked={t.is_main} onChange={(e) => setT({ ...t, is_main: e.target.checked })} /> Главный турнир (показывается первым)
        </label>
      </div>
      <h3>Очки</h3>
      <div className="grid3">
        {(["win", "draw", "loss"] as const).map((k) => (
          <label key={k}>
            {{ win: "За победу", draw: "За ничью", loss: "За поражение" }[k]}
            <input type="number" min={0} max={5} value={rules[k]} onChange={(e) => setR({ [k]: +e.target.value })} />
          </label>
        ))}
      </div>
      <h3>При равенстве очков — по порядку</h3>
      <ol className="tblist">
        {rules.tiebreak.map((c, i) => (
          <li key={c}>
            <span>{TB.find((x) => x.id === c)?.name}</span>
            <button type="button" className="btn ghost sm" onClick={() => move(i, -1)} aria-label="Выше">↑</button>
            <button type="button" className="btn ghost sm" onClick={() => move(i, 1)} aria-label="Ниже">↓</button>
            <button type="button" className="btn ghost sm" onClick={() => setR({ tiebreak: rules.tiebreak.filter((x) => x !== c) })}>Убрать</button>
          </li>
        ))}
      </ol>
      <div className="chips pick">
        {TB.filter((x) => !rules.tiebreak.includes(x.id)).map((x) => (
          <button key={x.id} type="button" className="chip" onClick={() => setR({ tiebreak: [...rules.tiebreak, x.id] })}>+ {x.name}</button>
        ))}
      </div>
      <label>
        Зоны таблицы (необязательно): строка «места тип подпись», типы: top, euro, playoff, down. Например: «15-16 down Вылет»
        <textarea rows={3} value={zones} onChange={(e) => setZones(e.target.value)} />
      </label>
      <div className="row">
        <button className="btn red">Сохранить</button>
        <button type="button" className="btn ghost" onClick={() => done(false)}>Отмена</button>
        {!isNew && (
          <button type="button" className="btn ghost danger" onClick={() => confirm("Удалить турнир? Матчи останутся, но без турнира.") && sp.deleteTournament(t.id).then(() => done(true), err(say))}>
            Удалить турнир
          </button>
        )}
      </div>
    </form>
  );
}
