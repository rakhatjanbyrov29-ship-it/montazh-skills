import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import * as api from "./api";
import * as sp from "./sportsApi";
import type { Fixture } from "../sports/types";

type Say = (text: string, bad?: boolean) => void;
const err = (say: Say) => (e: unknown) => say(api.errText(e), true);
const link = (slug: string) => `${location.origin}/vote/${slug}`;

interface Ctx {
  teams: sp.TeamLite[];
  fixtures: Fixture[];
  players: sp.SquadPlayer[];
}
const teamName = (ctx: Ctx, id: string) => ctx.teams.find((t) => t.id === id)?.name_ru ?? id;
const fxName = (ctx: Ctx, id: string | null) => {
  const f = ctx.fixtures.find((x) => x.id === id);
  return f ? `${teamName(ctx, f.home_team_id)} — ${teamName(ctx, f.away_team_id)}, ${api.fmtKickoff(f.kickoff)}` : "без матча";
};
const isOpen = (p: sp.PollRow) => p.status === "open" && (!p.closes_at || new Date(p.closes_at).getTime() > Date.now());
const statusText = (p: sp.PollRow) => (p.status === "draft" ? "черновик" : isOpen(p) ? "идёт" : "завершено");
const playerName = (p: sp.SquadPlayer) => `${p.shirt_number ?? "—"} · ${p.first_ru || p.first_kk || ""} ${p.last_ru || p.last_kk || p.full_name}`.trim();

/** «2026-12-20T21:30» (время Кызылорды, UTC+5) ⇄ ISO. */
const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5 * 3600 * 1000).toISOString().slice(0, 16) : "");
const fromLocalInput = (v: string) => (v ? new Date(`${v}:00+05:00`).toISOString() : null);

async function copy(text: string, say: Say) {
  try {
    await navigator.clipboard.writeText(text);
    say("Ссылка скопирована: " + text);
  } catch {
    window.prompt("Скопируйте ссылку:", text);
  }
}

export function PollsAdmin({ say }: { say: Say }) {
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [list, setList] = useState<sp.PollRow[] | null>(null);
  const [edit, setEdit] = useState<sp.PollRow | "new" | null>(null);
  const [stats, setStats] = useState<sp.PollRow | null>(null);
  const load = useCallback(async () => {
    try {
      const home = await sp.homeClub();
      const [teams, fixtures, players, polls] = await Promise.all([sp.loadTeams(), sp.loadFixtures(), home ? sp.loadSquad(home) : Promise.resolve([]), sp.loadPolls()]);
      setCtx({ teams, fixtures, players: players.filter((p) => p.active && p.id) });
      setList(polls);
    } catch (e) {
      err(say)(e);
    }
  }, [say]);
  useEffect(() => void load(), [load]);

  if (!ctx || !list) return <p className="muted center">Загрузка…</p>;
  if (edit) return <PollForm ctx={ctx} poll={edit === "new" ? null : edit} say={say} done={() => (setEdit(null), void load())} />;
  if (stats) return <PollStatsView ctx={ctx} poll={stats} say={say} back={() => (setStats(null), void load())} />;

  const set = async (p: sp.PollRow, patch: Partial<sp.PollRow>, text: string) => {
    try {
      await sp.savePoll({ id: p.id, ...patch });
      say(text);
      void load();
    } catch (e) {
      err(say)(e);
    }
  };
  return (
    <>
      <div className="row between">
        <p className="muted">
          Голосование «Лучший игрок матча». У каждого — постоянная ссылка для Instagram Stories (стикер «Ссылка»). Голосовать можно без регистрации: один голос с
          устройства, лимит голосов с одного интернет-адреса.
        </p>
        <button className="btn red" onClick={() => setEdit("new")}>Создать голосование</button>
      </div>
      <section className="card">
        {!list.length ? (
          <p className="muted">Голосований пока нет.</p>
        ) : (
          <ul className="list polls">
            {list.map((p) => (
              <li key={p.id} className={p.status === "draft" ? "off" : ""}>
                <div className="grow">
                  <b>{p.title_ru || "Лучший игрок матча"}</b>
                  <small className="muted">
                    {fxName(ctx, p.fixture_id)} · <span className={`pill ${isOpen(p) ? "on" : ""}`}>{statusText(p)}</span>
                    {p.closes_at && <> · до {api.fmtKickoff(p.closes_at)}</>}
                    {p.hide_results && !p.results_published && " · итоги скрыты"}
                    {p.results_published && " · итоги опубликованы"}
                  </small>
                  <small className="mono">{link(p.slug)}</small>
                </div>
                <div className="row">
                  <button className="btn sm" onClick={() => void copy(link(p.slug), say)}>Скопировать ссылку</button>
                  <a className="btn ghost sm" href={`/vote/${p.slug}`} target="_blank" rel="noreferrer">Открыть</a>
                  <button className="btn ghost sm" onClick={() => setStats(p)}>Статистика</button>
                  <button className="btn ghost sm" onClick={() => setEdit(p)}>Изменить</button>
                  {p.status === "draft" && <button className="btn red sm" onClick={() => void set(p, { status: "open" }, "Голосование открыто.")}>Открыть голосование</button>}
                  {isOpen(p) && <button className="btn ghost sm" onClick={() => void set(p, { status: "closed" }, "Голосование закрыто.")}>Закрыть сейчас</button>}
                  {p.status !== "draft" && !isOpen(p) && !p.results_published && (
                    <button className="btn red sm" onClick={() => void set(p, { results_published: true }, "Итоги опубликованы.")}>Опубликовать итоги</button>
                  )}
                  {p.results_published && <button className="btn ghost sm" onClick={() => void set(p, { results_published: false }, "Итоги скрыты.")}>Скрыть итоги</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function PollForm({ ctx, poll, say, done }: { ctx: Ctx; poll: sp.PollRow | null; say: Say; done: () => void }) {
  const [p, setP] = useState<Partial<sp.PollRow>>(
    poll ?? { fixture_id: ctx.fixtures.find((f) => f.status !== "finished")?.id ?? ctx.fixtures[0]?.id ?? null, title_kk: "", title_ru: "", title_en: "", hide_results: true, ip_limit: 30, closes_at: null },
  );
  const [chosen, setChosen] = useState<string[] | null>(poll ? null : ctx.players.map((x) => x.id!));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (poll) void sp.loadPollOptions(poll.id).then(setChosen, err(say));
  }, [poll, say]);
  const locked = !!poll && poll.status !== "draft";
  const fixtures = useMemo(() => [...ctx.fixtures].sort((a, b) => b.kickoff.localeCompare(a.kickoff)), [ctx.fixtures]);
  const set = (x: Partial<sp.PollRow>) => setP((o) => ({ ...o, ...x }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!chosen?.length) return say("Выберите хотя бы двух игроков.", true);
    if (chosen.length < 2) return say("Выберите хотя бы двух игроков.", true);
    setBusy(true);
    try {
      const saved = await sp.savePoll({
        id: poll?.id,
        fixture_id: p.fixture_id || null,
        title_kk: p.title_kk?.trim() || null,
        title_ru: p.title_ru?.trim() || null,
        title_en: p.title_en?.trim() || null,
        closes_at: p.closes_at ?? null,
        hide_results: !!p.hide_results,
        ip_limit: Math.max(1, Math.min(100000, Number(p.ip_limit) || 30)),
      });
      if (!locked) await sp.setPollOptions(saved.id, chosen);
      say(poll ? "Голосование сохранено." : "Голосование создано (черновик). Проверьте страницу и нажмите «Открыть голосование».");
      done();
    } catch (x) {
      err(say)(x);
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!poll || !window.confirm("Удалить голосование вместе со всеми голосами?")) return;
    try {
      await sp.deletePoll(poll.id);
      say("Голосование удалено.");
      done();
    } catch (x) {
      err(say)(x);
    }
  };
  return (
    <form className="card" onSubmit={submit}>
      <h3>{poll ? "Голосование" : "Новое голосование"}</h3>
      <label>
        Матч (из матч-центра)
        <select value={p.fixture_id ?? ""} onChange={(e) => set({ fixture_id: e.target.value || null })}>
          <option value="">— без матча —</option>
          {fixtures.map((f) => <option key={f.id} value={f.id}>{fxName(ctx, f.id)}</option>)}
        </select>
      </label>
      <div className="grid3">
        <label>
          Заголовок (қазақша)
          <input maxLength={120} value={p.title_kk ?? ""} placeholder="Матчтың үздік ойыншысы" onChange={(e) => set({ title_kk: e.target.value })} />
        </label>
        <label>
          Заголовок (по-русски)
          <input maxLength={120} value={p.title_ru ?? ""} placeholder="Лучший игрок матча" onChange={(e) => set({ title_ru: e.target.value })} />
        </label>
        <label>
          Заголовок (English)
          <input maxLength={120} value={p.title_en ?? ""} placeholder="Player of the Match" onChange={(e) => set({ title_en: e.target.value })} />
        </label>
      </div>
      <div className="grid3">
        <label>
          Окончание (время Кызылорды)
          <input type="datetime-local" value={toLocalInput(p.closes_at ?? null)} onChange={(e) => set({ closes_at: fromLocalInput(e.target.value) })} />
        </label>
        <label>
          Голосов с одного интернет-адреса, не больше
          <input type="number" min={1} max={100000} value={p.ip_limit ?? 30} onChange={(e) => set({ ip_limit: Number(e.target.value) })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={!!p.hide_results} onChange={(e) => set({ hide_results: e.target.checked })} />
          Скрывать итоги до окончания
        </label>
      </div>
      <p className="muted small">
        Пусто в «Окончании» — голосование идёт, пока его не закроют вручную. Мобильные операторы дают один адрес многим людям, поэтому лимит не делайте слишком
        маленьким (по умолчанию 30).
      </p>
      <h3>Игроки ({chosen?.length ?? 0})</h3>
      {locked && <p className="muted small">Голосование уже открыто: состав участников менять нельзя, чтобы не потерять голоса.</p>}
      {!chosen ? (
        <p className="muted">Загрузка…</p>
      ) : (
        <>
          {!locked && (
            <div className="row" style={{ marginBottom: 10 }}>
              <button type="button" className="btn ghost sm" onClick={() => setChosen(ctx.players.map((x) => x.id!))}>Все</button>
              <button type="button" className="btn ghost sm" onClick={() => setChosen([])}>Никого</button>
            </div>
          )}
          <div className="chips pick">
            {ctx.players.map((x) => {
              const on = chosen.includes(x.id!);
              return (
                <button
                  key={x.id}
                  type="button"
                  className={`chip ${on ? "on" : ""}`}
                  aria-pressed={on}
                  disabled={locked}
                  onClick={() => setChosen(on ? chosen.filter((c) => c !== x.id) : [...chosen, x.id!])}
                >
                  {playerName(x)}
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="row">
        <button className="btn red" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить"}</button>
        <button type="button" className="btn ghost" onClick={done}>Отмена</button>
        {poll && <button type="button" className="btn ghost" onClick={() => void remove()}>Удалить</button>}
      </div>
    </form>
  );
}

function PollStatsView({ ctx, poll, say, back }: { ctx: Ctx; poll: sp.PollRow; say: Say; back: () => void }) {
  const [s, setS] = useState<sp.PollStats | null>(null);
  const [opts, setOpts] = useState<string[]>([]);
  const load = useCallback(() => {
    void Promise.all([sp.pollStats(poll.id), sp.loadPollOptions(poll.id)]).then(([a, b]) => (setS(a), setOpts(b)), err(say));
  }, [poll.id, say]);
  useEffect(load, [load]);
  if (!s) return <p className="muted center">Загрузка…</p>;
  const rows = opts
    .map((id) => ({ id, p: ctx.players.find((x) => x.id === id), n: s.by_player[id] ?? 0 }))
    .sort((a, b) => b.n - a.n);
  const pct = (n: number) => (s.total ? Math.round((n / s.total) * 100) : 0);
  return (
    <section className="card">
      <div className="row between">
        <h3>Статистика: {poll.title_ru || "Лучший игрок матча"}</h3>
        <div className="row">
          <button className="btn ghost sm" onClick={load}>Обновить</button>
          <button className="btn ghost sm" onClick={back}>← Все голосования</button>
        </div>
      </div>
      <p>
        Голосов: <b>{s.total}</b> · разных интернет-адресов: <b>{s.ips}</b>
        {s.void > 0 && <> · аннулировано: <b>{s.void}</b></>}
      </p>
      <ul className="list">
        {rows.map((r) => (
          <li key={r.id}>
            <div className="grow">
              <b>{r.p ? playerName(r.p) : "игрок удалён"}</b>
              <div className="pollbar"><i style={{ width: `${pct(r.n)}%` }} /></div>
            </div>
            <span>{r.n} · {pct(r.n)}%</span>
          </li>
        ))}
      </ul>
      <h3>Больше всего голосов с одного адреса</h3>
      <p className="muted small">Адреса обезличены (хранится только отпечаток). Если с одного адреса явная накрутка — аннулируйте его голоса; это можно отменить.</p>
      {!s.top_ips.length ? (
        <p className="muted">Нет данных.</p>
      ) : (
        <ul className="list">
          {s.top_ips.map((x) => (
            <li key={x.ip} className={x.void ? "off" : ""}>
              <span className="mono">{x.ip.slice(0, 10)}…</span>
              <b>{x.n}</b>
              <button
                className="btn ghost sm"
                onClick={() => void sp.pollVoidIp(poll.id, x.ip, !x.void).then((n) => (say(x.void ? `Возвращено голосов: ${n}` : `Аннулировано голосов: ${n}`), load()), err(say))}
              >
                {x.void ? "Вернуть" : "Аннулировать"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {s.by_hour.length > 0 && (
        <>
          <h3>Голоса по часам</h3>
          <ul className="list">
            {s.by_hour.map(([h, n]) => (
              <li key={h}>
                <span className="muted">{api.fmtKickoff(h)}</span>
                <b>{n}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
