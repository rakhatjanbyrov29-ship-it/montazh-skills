/** Админ-панель: история заказов, посещаемость матча (по сканированию на входе) и сотрудники-контролёры. */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import * as api from "./api";
import type { Match, OrderRow, ScanRow, StandRow, Team } from "./api";

type Say = (text: string, bad?: boolean) => void;
const money = (n: number) => n.toLocaleString("ru-RU") + " ₸";
const when = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty" });
const hm = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty" });
const teamName = (teams: Team[], id: string) => teams.find((t) => t.id === id)?.name_ru ?? id;
const matchName = (teams: Team[], m: Match) => `${teamName(teams, m.home_team_id)} — ${teamName(teams, m.away_team_id)}, ${api.fmtKickoff(m.kickoff)}`;

const ORDER_STATUS: Record<OrderRow["status"], string> = {
  pending: "ждёт оплаты",
  paid_test: "оплачен (тест)",
  paid: "оплачен",
  cancelled: "отменён",
  refunded: "возврат",
};
const TICKET_STATUS = { valid: "действует", used: "вход выполнен", cancelled: "аннулирован" } as const;
const SCAN: Record<string, string> = {
  ok: "вход разрешён",
  already_used: "повторно — отказ",
  not_found: "не найден — отказ",
  wrong_match: "другой матч — отказ",
  cancelled: "аннулирован — отказ",
  match_cancelled: "матч отменён — отказ",
};
const PROVIDER: Record<string, string> = { test: "тестовая оплата", kaspi: "Kaspi", halyk: "Halyk", cloudpayments: "CloudPayments", stripe: "Stripe" };

// ───────────── заказы ─────────────
export function Orders({ matches, teams, say }: { matches: Match[]; teams: Team[]; say: Say }) {
  const [q, setQ] = useState("");
  const [matchId, setMatchId] = useState("");
  const [status, setStatus] = useState("");
  const [list, setList] = useState<OrderRow[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .loadOrders({ q, matchId: matchId || undefined, status: status || undefined })
      .then(setList)
      .catch((e) => {
        setList([]);
        say(api.errText(e), true);
      });
  }, [q, matchId, status, say]);
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const byId = new Map(matches.map((m) => [m.id, m]));
  const sum = (list ?? []).filter((o) => o.status === "paid_test" || o.status === "paid").reduce((a, o) => a + o.total, 0);
  return (
    <>
      <section className="card">
        <div className="grid3">
          <label>
            Поиск
            <input value={q} placeholder="Номер заказа, билета (T-…), телефон или имя" onChange={(e) => setQ(e.target.value)} />
          </label>
          <label>
            Матч
            <select value={matchId} onChange={(e) => setMatchId(e.target.value)}>
              <option value="">Все матчи</option>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {matchName(teams, m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Статус
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Все</option>
              {Object.entries(ORDER_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="muted">
          Показаны последние 50 заказов{list ? ` · на сумму ${money(sum)}` : ""}. Все оплаты сейчас тестовые — деньги не списывались.
        </p>
      </section>
      {list === null ? (
        <p className="muted center">Загрузка…</p>
      ) : list.length === 0 ? (
        <p className="muted center">Заказов не найдено.</p>
      ) : (
        <ul className="tickets">
          {list.map((o) => {
            const used = o.tickets.filter((t) => t.status === "used").length;
            const isOpen = open === o.id;
            return (
              <li key={o.id} className={"card order-row " + o.status}>
                <button className="order-head" onClick={() => setOpen(isOpen ? null : o.id)} aria-expanded={isOpen}>
                  <div>
                    <b>{o.code}</b> · {money(o.total)}
                    <small>
                      {when(o.created_at)} · {o.buyer_name} · {o.buyer_phone}
                      {o.buyer_email ? ` · ${o.buyer_email}` : ""}
                    </small>
                  </div>
                  <div className="order-meta">
                    <span className={"pill " + (o.status === "cancelled" || o.status === "refunded" ? "cancelled" : o.status === "pending" ? "draft" : "on_sale")}>
                      {ORDER_STATUS[o.status]}
                    </span>
                    <small>
                      билетов {o.tickets.length}
                      {used ? `, прошли ${used}` : ""}
                    </small>
                  </div>
                </button>
                {isOpen && (
                  <div className="order-body">
                    <table className="otable">
                      <thead>
                        <tr>
                          <th>Билет</th>
                          <th>Матч</th>
                          <th>Место</th>
                          <th>Цена</th>
                          <th>Статус</th>
                        </tr>
                      </thead>
                      <tbody>
                        {o.tickets.map((t) => {
                          const m = byId.get(t.match_id);
                          return (
                            <tr key={t.code} className={t.status}>
                              <td className="mono">{t.code}</td>
                              <td>{m ? matchName(teams, m) : t.match_id}</td>
                              <td>{t.seat_id}</td>
                              <td>{money(t.price)}</td>
                              <td>
                                {TICKET_STATUS[t.status]}
                                {t.used_at ? ` · ${hm(t.used_at)}` : ""}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {o.payments.length > 0 && (
                      <p className="muted">
                        Оплата:{" "}
                        {o.payments.map((p, i) => (
                          <span key={i}>
                            {PROVIDER[p.provider] ?? p.provider}, {money(p.amount)}, {p.status === "paid" ? "проведена" : p.status}
                            {p.provider_ref ? ` (${p.provider_ref})` : ""}
                          </span>
                        ))}
                      </p>
                    )}
                    <p className="muted">Отменить отдельный билет можно во вкладке «Билеты».</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

// ───────────── посещаемость ─────────────
const STAND: Record<string, string> = { A: "Трибуна A", B: "Трибуна B (центральная)", C: "Трибуна C (фан-сектор)", D: "Трибуна D (гостевая)" };

export function Attendance({ matches, teams, say }: { matches: Match[]; teams: Team[]; say: Say }) {
  const pick = () => {
    const now = Date.now() - 12 * 3600e3;
    return (matches.find((m) => new Date(m.kickoff).getTime() > now && m.status !== "cancelled") ?? matches[0])?.id ?? "";
  };
  const [matchId, setMatchId] = useState(pick);
  const [rows, setRows] = useState<StandRow[] | null>(null);
  const [line, setLine] = useState<{ slot: string; ok: number; rejected: number }[]>([]);
  const [scans, setScans] = useState<ScanRow[]>([]);

  const load = useCallback(() => {
    if (!matchId) return;
    Promise.all([api.attendance(matchId), api.scanTimeline(matchId), api.recentScans(matchId)])
      .then(([a, b, c]) => {
        setRows(a);
        setLine(b);
        setScans(c);
      })
      .catch((e) => {
        setRows([]);
        say(api.errText(e), true);
      });
  }, [matchId, say]);
  useEffect(() => {
    setRows(null);
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [load]);

  const tot = (rows ?? []).reduce((a, r) => ({ sold: a.sold + r.sold, entered: a.entered + r.entered, revenue: a.revenue + r.revenue }), { sold: 0, entered: 0, revenue: 0 });
  const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
  const peak = Math.max(1, ...line.map((l) => l.ok + l.rejected));
  return (
    <>
      <section className="card">
        <div className="row between">
          <label className="grow">
            Матч
            <select value={matchId} onChange={(e) => setMatchId(e.target.value)}>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {matchName(teams, m)}
                </option>
              ))}
            </select>
          </label>
          <button className="btn ghost sm" onClick={load}>
            Обновить
          </button>
        </div>
        {rows && (
          <div className="totals">
            <div className="total sold">
              <b>{tot.sold}</b>
              <small>продано билетов</small>
            </div>
            <div className="total free">
              <b>{tot.entered}</b>
              <small>прошли на стадион · {pct(tot.entered, tot.sold)}%</small>
            </div>
            <div className="total held">
              <b>{tot.sold - tot.entered}</b>
              <small>ещё не пришли</small>
            </div>
            <div className="total press">
              <b>{money(tot.revenue)}</b>
              <small>выручка (тест)</small>
            </div>
          </div>
        )}
        <p className="muted">Обновляется каждые 30 секунд. Вход отмечают контролёры на странице /control.</p>
      </section>
      {rows === null ? (
        <p className="muted center">Загрузка…</p>
      ) : (
        <>
          <section className="card">
            <h3>По трибунам</h3>
            {rows.length === 0 ? (
              <p className="muted">На этот матч билетов ещё не продано.</p>
            ) : (
              <ul className="list att">
                {rows.map((r) => (
                  <li key={r.stand}>
                    <div>
                      <b>{STAND[r.stand] ?? r.stand}</b>
                      <small>
                        прошли {r.entered} из {r.sold} · {money(r.revenue)}
                      </small>
                    </div>
                    <div className="abar" role="img" aria-label={`${pct(r.entered, r.sold)}%`}>
                      <i style={{ width: `${pct(r.entered, r.sold)}%` }} />
                    </div>
                    <span className="apct">{pct(r.entered, r.sold)}%</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h3>Проходы по времени (каждые 15 минут)</h3>
            {line.length === 0 ? (
              <p className="muted">Сканирований пока не было.</p>
            ) : (
              <div className="tline">
                {line.map((l) => (
                  <div key={l.slot} className="tl-row">
                    <span>{hm(l.slot)}</span>
                    <div className="tl-bar">
                      <i className="ok" style={{ width: `${(100 * l.ok) / peak}%` }} />
                      <i className="no" style={{ width: `${(100 * l.rejected) / peak}%` }} />
                    </div>
                    <small>
                      {l.ok}
                      {l.rejected ? ` / отказ ${l.rejected}` : ""}
                    </small>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="card">
            <h3>Последние проверки</h3>
            {scans.length === 0 ? (
              <p className="muted">Пока пусто.</p>
            ) : (
              <ul className="list scans">
                {scans.map((s) => (
                  <li key={s.id} className={s.result === "ok" ? "ok" : "no"}>
                    <span>{hm(s.created_at)}</span>
                    <span className="mono">{s.tickets?.code ?? "—"}</span>
                    <span>{s.tickets?.seat_id ?? ""}</span>
                    <b>{SCAN[s.result] ?? s.result}</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Staff say={say} />
        </>
      )}
    </>
  );
}

// ───────────── сотрудники ─────────────
function Staff({ say }: { say: Say }) {
  const [list, setList] = useState<Awaited<ReturnType<typeof api.staff>> | null>(null);
  const [email, setEmail] = useState("");
  const load = useCallback(() => {
    api
      .staff()
      .then(setList)
      .catch((e) => say(api.errText(e), true));
  }, [say]);
  useEffect(load, [load]);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const m = email.trim().toLowerCase();
    if (!m) return;
    try {
      const done = await api.setRoleByEmail(m, "controller");
      if (!done) return say("Пользователь с такой почтой не найден. Сначала создайте его в Supabase: Authentication → Users → Add user.", true);
      setEmail("");
      say(`${m} теперь контролёр.`);
      load();
    } catch (err) {
      say(api.errText(err), true);
    }
  };
  const remove = async (m: string) => {
    try {
      await api.setRoleByEmail(m, "fan");
      say(`${m} больше не контролёр.`);
      load();
    } catch (err) {
      say(api.errText(err), true);
    }
  };
  return (
    <section className="card staff">
      <h3>Контролёры на входе</h3>
      <p className="muted">
        Контролёр может только проверять билеты на странице /control — цены, заказы и персональные данные ему недоступны. Аккаунт сначала
        создаётся в Supabase (Authentication → Users → Add user, с паролем), затем здесь ему назначается роль.
      </p>
      <form className="row" onSubmit={add}>
        <input type="email" placeholder="Почта сотрудника" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Почта сотрудника" />
        <button className="btn red sm" disabled={!email.trim()}>
          Сделать контролёром
        </button>
      </form>
      {list && (
        <ul className="list">
          {list.map((s) => (
            <li key={s.user_id}>
              <span>
                {s.email} · <b>{s.role === "admin" ? "администратор" : s.role === "editor" ? "спортивный редактор" : "контролёр"}</b>
              </span>
              {s.role === "controller" && (
                <button className="btn ghost sm" onClick={() => remove(s.email)}>
                  Снять роль
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
