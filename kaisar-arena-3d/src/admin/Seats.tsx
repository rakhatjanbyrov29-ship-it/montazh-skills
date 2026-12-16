import { useCallback, useEffect, useMemo, useState } from "react";
import { STADIUM_CONFIG } from "../data/stadium.config";
import * as api from "./api";
import type { Match, SectorStat, SeatLock, Team, Ticket } from "./api";

type Say = (text: string, bad?: boolean) => void;
const SECTORS = STADIUM_CONFIG.sectors;
const STAND_NAME: Record<string, string> = {
  B: "Трибуна B — центральная, ложа прессы",
  C: "Трибуна C — фан-сектор «Кайсара»",
  D: "Трибуна D — гостевой сектор",
  A: "Трибуна A — напротив центральной",
};
const pad = (n: number) => String(n).padStart(2, "0");
const seatId = (sector: string, row: number, seat: number) => `${sector}-R${pad(row)}-S${pad(seat)}`;
const nf = (n: number) => n.toLocaleString("ru-RU");

interface Props {
  matches: Match[];
  teams: Team[];
  say: Say;
  onChanged: () => void;
}

/** Управление местами: статистика по матчу, закрытие и открытие мест, рядов, секторов и всего стадиона. */
export function Seats({ matches, teams, say, onChanged }: Props) {
  const usable = matches.filter((m) => m.status !== "cancelled");
  const [matchId, setMatchId] = useState(usable[0]?.id ?? "");
  const [allFuture, setAllFuture] = useState(false);
  const [stats, setStats] = useState<SectorStat[] | null>(null);
  const [sector, setSector] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"close" | "open" | null>(null);

  const loadStats = useCallback(async () => {
    if (!matchId) return;
    try {
      setStats(await api.seatStats(matchId));
    } catch (e) {
      say(api.errText(e), true);
    }
  }, [matchId, say]);
  useEffect(() => {
    setStats(null);
    void loadStats();
  }, [loadStats]);

  const team = (id: string) => teams.find((t) => t.id === id)?.name_ru ?? id;
  const label = (m: Match) => `${team(m.home_team_id)} — ${team(m.away_team_id)}, ${api.fmtKickoff(m.kickoff)}`;

  /** Закрыть/открыть и обновить статистику. */
  const apply = useCallback(
    async (o: { sector: string | null; rows?: number[] | null; seats?: number[] | null; close: boolean }, what: string) => {
      setBusy(true);
      try {
        const n = await api.closeSeats({ matchIds: allFuture ? null : [matchId], ...o });
        say(n === 0 ? `${what}: менять нечего.` : `${what}: ${o.close ? "закрыто" : "открыто"} мест — ${nf(n)}${allFuture ? " (по всем будущим матчам)" : ""}.`);
        await loadStats();
        onChanged();
        return true;
      } catch (e) {
        say(api.errText(e), true);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [allFuture, matchId, say, loadStats, onChanged],
  );

  const total = useMemo(() => {
    const t = { total: 0, press: 0, free: 0, held: 0, sold: 0, blocked: 0 };
    for (const s of stats ?? []) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += s[k];
    return t;
  }, [stats]);
  const byId = new Map((stats ?? []).map((s) => [s.sector_id, s]));

  if (!usable.length) return <p className="muted center">Нет матчей. Добавьте матч на вкладке «Матчи».</p>;
  const cur = SECTORS.find((s) => s.id === sector);

  return (
    <>
      <section className="card">
        <label>
          Матч
          <select value={matchId} onChange={(e) => { setMatchId(e.target.value); setSector(null); }}>
            {usable.map((m) => (
              <option key={m.id} value={m.id}>{label(m)}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={allFuture} onChange={(e) => setAllFuture(e.target.checked)} />
          Закрывать и открывать места сразу на всех будущих матчах
        </label>
        {stats && <Totals t={total} />}
      </section>

      {cur ? (
        <SectorGrid key={cur.id + matchId} sector={cur} matchId={matchId} stat={byId.get(cur.id)} busy={busy} apply={apply} back={() => setSector(null)} say={say} onChanged={() => { void loadStats(); onChanged(); }} />
      ) : (
        <section className="card">
          <h2>Секторы</h2>
          <p className="muted">Нажмите на сектор, чтобы открыть схему его мест.</p>
          {!stats ? (
            <p className="muted">Загрузка…</p>
          ) : (
            (["B", "C", "D", "A"] as const).map((stand) => (
              <div key={stand} className="stand">
                <h3>{STAND_NAME[stand]}</h3>
                <div className="sectors">
                  {SECTORS.filter((s) => s.stand === stand).map((s) => {
                    const st = byId.get(s.id);
                    return (
                      <button key={s.id} className="sector" onClick={() => setSector(s.id)}>
                        <b>{s.id}</b>
                        {st && <Bar s={st} />}
                        {st && (
                          <small>
                            свободно {nf(st.free)} из {nf(st.total - st.press)}
                          </small>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
          <h3>Весь стадион</h3>
          {confirm ? (
            <div className="row">
              <span>{confirm === "close" ? "Закрыть все свободные места стадиона" : "Открыть все закрытые места стадиона"}{allFuture ? " на всех будущих матчах" : " на этом матче"}?</span>
              <button className="btn red sm" disabled={busy} onClick={() => apply({ sector: null, close: confirm === "close" }, "Весь стадион").then(() => setConfirm(null))}>Да</button>
              <button className="btn ghost sm" onClick={() => setConfirm(null)}>Нет</button>
            </div>
          ) : (
            <div className="row">
              <button className="btn" disabled={busy} onClick={() => setConfirm("close")}>Закрыть весь стадион</button>
              <button className="btn" disabled={busy} onClick={() => setConfirm("open")}>Открыть весь стадион</button>
            </div>
          )}
          <p className="muted">Проданные и забронированные зрителями места не меняются. Ложа прессы не продаётся никогда.</p>
        </section>
      )}
    </>
  );
}

function Totals({ t }: { t: { total: number; press: number; free: number; held: number; sold: number; blocked: number } }) {
  const items = [
    { k: "free", name: "Свободно", v: t.free },
    { k: "held", name: "Забронировано", v: t.held },
    { k: "sold", name: "Продано", v: t.sold },
    { k: "blocked", name: "Закрыто", v: t.blocked },
    { k: "press", name: "Ложа прессы", v: t.press },
  ];
  return (
    <div className="totals">
      {items.map((i) => (
        <div key={i.k} className={"total " + i.k}>
          <b>{nf(i.v)}</b>
          <small>{i.name}</small>
        </div>
      ))}
      <p className="muted">Всего мест: {nf(t.total)}</p>
    </div>
  );
}

function Bar({ s }: { s: SectorStat }) {
  const pct = (v: number) => `${(v / s.total) * 100}%`;
  return (
    <span className="sbar" aria-hidden>
      <i className="sold" style={{ width: pct(s.sold) }} />
      <i className="held" style={{ width: pct(s.held) }} />
      <i className="blocked" style={{ width: pct(s.blocked) }} />
      <i className="press" style={{ width: pct(s.press) }} />
    </span>
  );
}

type Apply = (o: { sector: string | null; rows?: number[] | null; seats?: number[] | null; close: boolean }, what: string) => Promise<boolean>;

function SectorGrid({ sector, matchId, stat, busy, apply, back, say, onChanged }: {
  sector: (typeof SECTORS)[number];
  matchId: string;
  stat?: SectorStat;
  busy: boolean;
  apply: Apply;
  back: () => void;
  say: Say;
  onChanged: () => void;
}) {
  const [locks, setLocks] = useState<Map<string, SeatLock> | null>(null);
  const [pick, setPick] = useState<{ id: string; ticket?: Ticket | null } | null>(null);
  const load = useCallback(() => {
    api.sectorLocks(matchId, sector.id).then(setLocks).catch((e) => say(api.errText(e), true));
  }, [matchId, sector.id, say]);
  useEffect(load, [load]);

  const state = (row: number, n: number): "free" | "held" | "sold" | "blocked" | "press" => {
    if (sector.pressRows?.includes(row)) return "press";
    const l = locks?.get(seatId(sector.id, row, n));
    if (!l || (l.status === "held" && new Date(l.expires_at!).getTime() <= Date.now())) return "free";
    return l.status;
  };
  const run = async (o: Parameters<Apply>[0], what: string) => {
    if (await apply(o, what)) load();
  };
  const clickSeat = async (row: number, n: number) => {
    const s = state(row, n);
    const id = seatId(sector.id, row, n);
    if (s === "free" || s === "blocked") return run({ sector: sector.id, rows: [row], seats: [n], close: s === "free" }, `Место ${id}`);
    if (s === "sold") {
      setPick({ id });
      try {
        setPick({ id, ticket: await api.ticketForSeat(matchId, id) });
      } catch (e) {
        say(api.errText(e), true);
      }
      return;
    }
    if (s === "held") setPick({ id });
  };
  const clickRow = (row: number) => {
    if (sector.pressRows?.includes(row)) return;
    let free = 0;
    for (let n = 1; n <= sector.seatsPerRow; n++) if (state(row, n) === "free") free++;
    void run({ sector: sector.id, rows: [row], close: free > 0 }, `Ряд ${row}`);
  };
  const cancel = async (t: Ticket) => {
    try {
      await api.cancelTicket(t.id);
      say(`Билет на место ${t.seat_id} отменён, место снова в продаже.`);
      setPick(null);
      load();
      onChanged();
    } catch (e) {
      say(api.errText(e), true);
    }
  };

  const rows = Array.from({ length: sector.rows }, (_, i) => i + 1);
  const nums = Array.from({ length: sector.seatsPerRow }, (_, i) => i + 1);
  return (
    <section className="card">
      <div className="row between">
        <h2>Сектор {sector.id}</h2>
        <button className="btn ghost sm" onClick={back}>← Все секторы</button>
      </div>
      {stat && <Totals t={stat} />}
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => run({ sector: sector.id, close: true }, `Сектор ${sector.id}`)}>Закрыть сектор</button>
        <button className="btn" disabled={busy} onClick={() => run({ sector: sector.id, close: false }, `Сектор ${sector.id}`)}>Открыть сектор</button>
      </div>
      <p className="muted">Нажмите на место, чтобы закрыть или открыть его. Нажмите на номер ряда — закроется весь ряд (или откроется, если свободных мест в нём нет).</p>
      <div className="legend">
        {[["free", "свободно"], ["held", "бронь"], ["sold", "продано"], ["blocked", "закрыто"], ["press", "пресса"]].map(([k, n]) => (
          <span key={k}><i className={"seat " + k} /> {n}</span>
        ))}
      </div>
      {!locks ? (
        <p className="muted">Загрузка мест…</p>
      ) : (
        <div className="seatmap" style={{ ["--n" as string]: sector.seatsPerRow }}>
          <div className="srow head">
            <span />
            {nums.map((n) => <span key={n} className="num">{n % 5 === 0 || n === 1 ? n : ""}</span>)}
          </div>
          {rows.map((r) => (
            <div key={r} className="srow">
              <button className="rowlbl" disabled={busy} title={`Ряд ${r}`} onClick={() => clickRow(r)}>{r}</button>
              {nums.map((n) => {
                const s = state(r, n);
                return (
                  <button
                    key={n}
                    className={"seat " + s + (pick?.id === seatId(sector.id, r, n) ? " picked" : "")}
                    disabled={busy || s === "press"}
                    title={`Ряд ${r}, место ${n}`}
                    aria-label={`Ряд ${r}, место ${n}: ${s}`}
                    onClick={() => clickSeat(r, n)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      )}
      {pick && (
        <div className="pick">
          <b>Место {pick.id}</b>
          {state(+pick.id.slice(4, 6), +pick.id.slice(8, 10)) === "held" ? (
            <span>Забронировано зрителем. Бронь снимется сама через 10 минут, если не будет оплаты.</span>
          ) : pick.ticket === undefined ? (
            <span>Загрузка билета…</span>
          ) : pick.ticket === null ? (
            <span>Билет не найден.</span>
          ) : (
            <>
              <span>
                Продано: заказ {pick.ticket.orders.code}, {pick.ticket.orders.buyer_name}, {pick.ticket.orders.buyer_phone}, {pick.ticket.price.toLocaleString("ru-RU")} ₸
              </span>
              <button className="btn red sm" onClick={() => cancel(pick.ticket!)}>Отменить билет</button>
            </>
          )}
          <button className="btn ghost sm" onClick={() => setPick(null)}>Закрыть</button>
        </div>
      )}
    </section>
  );
}
