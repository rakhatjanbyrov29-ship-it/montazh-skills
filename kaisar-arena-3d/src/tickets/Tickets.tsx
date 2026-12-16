import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { actions, store, useStore } from "../lib/store";
import { useT, type TKey } from "../i18n";
import type { Seat, SeatStatus } from "../data/types";
import type { SectorLayout } from "../scene/layout";
import { LAYOUT } from "../scene/StadiumScene";
import logo from "../assets/fc-kaysar-logo.jpg";
import { clubLogo } from "../sports/clubs";
import { GATE, MATCHES, fmtDate, fmtInt, fmtMoney, matchById, matchMinPrice, sectorById, sectorPriceRange, type DemoMatch, type Team } from "./data";
import { MAX_PER_MATCH, REMOTE, cartActions, freeCount, isMine, priceOf, qrPayload, seatStatus, tickets, toast, useTickets, type CartItem, type Order } from "./store";
import { STATUS_COLOR } from "./colors";
import { Qr } from "./Qr";

// ---------- значки (единый штрих 1.8, как в остальном интерфейсе) ----------
const P = {
  ticket: <path d="M3.5 8.5V6h17v2.5a2.5 2.5 0 0 0 0 5V18h-17v-4.5a2.5 2.5 0 0 0 0-5zM14 6v2M14 11v2M14 16v2" />,
  cart: <path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1M9.5 20h.01M17 20h.01" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" />,
  eye: <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z" />,
  print: <path d="M7 9V3.5h10V9M7 17H4.5v-6.5a1.5 1.5 0 0 1 1.5-1.5h12a1.5 1.5 0 0 1 1.5 1.5V17H17M7 14h10v6.5H7z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  squad: <path d="M8.5 4 5 5.5 3 10l3 1.2V20h12v-8.8l3-1.2-2-4.5L15.5 4a3.5 3.5 0 0 1-7 0z" />,
  live: <path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8l3.3 2.4-1.3 3.9H10l-1.3-3.9zM12 8V3.6M15.3 10.4l4-1.3M14 14.3l2.5 3.6M10 14.3l-2.5 3.6M8.7 10.4l-4-1.3" />,
  clock: <path d="M12 7v5l3 2M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z" />,
  user: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5" />,
  exit: <path d="M14 4.5h4.5v15H14M10 8l-4 4 4 4M6 12h10" />,
  download: <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />,
};
export const I = ({ d, s = 20 }: { d: keyof typeof P; s?: number }) => (
  <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {P[d]}
  </svg>
);

const useLang = () => useStore((s) => s.lang);

function TeamMark({ team, size = 34 }: { team: Team; size?: number }) {
  if (team.id === "kaisar") return <img className="tmark" src={logo} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  const src = clubLogo(team.id, team.logo);
  if (src) return <img className="tmark club" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} loading="lazy" decoding="async" />;
  return (
    <span className="tmark mono-mark" style={{ width: size, height: size, background: team.color, color: team.ink, fontSize: size * 0.3 }} aria-hidden>
      {team.short}
    </span>
  );
}

function roundLabel(m: DemoMatch, t: ReturnType<typeof useT>) {
  return m.competition === "cup" ? `${t("cup")} · ${t("qf")}` : `${t("league")} · ${t("roundN", { n: m.round })}`;
}

function Sheet({ kind, title, onClose, children, lead }: { kind: "page" | "drawer"; title: string; onClose: () => void; children: ReactNode; lead?: ReactNode }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} className={`sheet ${kind} glass`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="sheet-head">
          {lead}
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} aria-label={t("close")}>
            <I d="close" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

// ---------- страница матчей ----------
export function MatchesPage() {
  const t = useT();
  const lang = useLang();
  const open = useStore((s) => s.overlay === "matches");
  const current = useStore((s) => s.matchId);
  const rev = useTickets((s) => s.rev);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stats = useMemo(() => new Map(MATCHES.map((m) => [m.id, { min: matchMinPrice(m), free: freeCount(m) }])), [rev]);
  if (!open) return null;
  return (
    <Sheet kind="page" title={t("upcoming")} onClose={actions.close}>
      <p className="muted sub">{t("upcomingSub")}</p>
      <ol className="mlist">
        {MATCHES.map((m, i) => {
          const d = fmtDate(m, lang, true);
          const st = stats.get(m.id)!;
          return (
            <li key={m.id} className={`mcard ${current === m.id ? "on" : ""}`} style={{ animationDelay: `${i * 60}ms` }}>
              <div className="mdate">
                <b>{d.day}</b>
                <span>{d.mon}</span>
                <small>{m.time}</small>
              </div>
              <div className="mmain">
                <div className="mteams">
                  <span className="team">
                    <TeamMark team={m.home} />
                    {m.home.name[lang]}
                  </span>
                  <span className="vs">—</span>
                  <span className="team">
                    <TeamMark team={m.away} />
                    {m.away.name[lang]}
                  </span>
                </div>
                <p className="mmeta">
                  {roundLabel(m, t)} · {d.wd}
                  {m.big && <span className="tag">{t("bigMatch")}</span>}
                </p>
              </div>
              <div className="mbuy">
                <div>
                  <b>{t("priceFrom", { p: fmtMoney(st.min) })}</b>
                  <small>{t("seatsLeft", { n: fmtInt(st.free) })}</small>
                </div>
                <button className="primary" onClick={() => actions.chooseMatch(m.id)}>
                  {t("chooseSeats")}
                  <I d="next" s={18} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="demo">{t("testData")}</p>
    </Sheet>
  );
}

// ---------- плашка выбранного матча ----------
export function MatchBar() {
  const t = useT();
  const lang = useLang();
  const matchId = useStore((s) => s.matchId);
  const m = matchId ? matchById.get(matchId) : null;
  if (!m) return null;
  const d = fmtDate(m, lang, true);
  return (
    <div className="matchbar glass" aria-live="polite">
      <TeamMark team={m.home} size={26} />
      <TeamMark team={m.away} size={26} />
      <div className="mb-text">
        <b>
          {m.home.name[lang]} — {m.away.name[lang]}
        </b>
        <span>
          {d.day} {d.mon} · {m.time}
        </span>
      </div>
      <button className="mb-btn" onClick={() => actions.open("matches")}>
        {t("changeMatch")}
      </button>
      <button className="icon sm" onClick={() => store.set({ matchId: null })} aria-label={t("exitSale")} title={t("exitSale")}>
        <I d="exit" s={18} />
      </button>
    </div>
  );
}

// ---------- кнопки в верхней панели ----------
export function TicketButtons() {
  const t = useT();
  const count = useTickets((s) => s.cart.length);
  const orders = useTickets((s) => s.orders.length);
  return (
    <div className="tk-buttons glass">
      <a href="/squad" className="tb" aria-label={t("squad")} title={t("squad")}>
        <I d="squad" />
        <span className="wide">{t("squad")}</span>
      </a>
      <a href="/match" className="tb" aria-label={t("matchCenter")} title={t("matchCenter")}>
        <I d="live" />
        <span className="wide">{t("matchCenter")}</span>
      </a>
      {REMOTE && (
        <a href="/fan" className="tb" aria-label={t("fanCenter")} title={t("fanCenter")}>
          <I d="user" />
          <span className="wide">{t("fanCenter")}</span>
        </a>
      )}
      <button onClick={() => actions.open("matches")} className="tb">
        <I d="ticket" />
        <span>{t("tickets")}</span>
      </button>
      {orders > 0 && (
        <button onClick={() => actions.open("tickets")} className="tb" aria-label={t("myTickets")} title={t("myTickets")}>
          <I d="check" />
          <span className="wide">{t("myTickets")}</span>
        </button>
      )}
      <button onClick={() => actions.open("cart")} className={`tb cartbtn ${count ? "has" : ""}`} aria-label={`${t("cart")}: ${count}`} title={t("cart")}>
        <I d="cart" />
        {count > 0 && (
          <span className="count" key={count}>
            {count}
          </span>
        )}
      </button>
    </div>
  );
}

// ---------- статусы ----------
const STATUS_KEY: Record<SeatStatus, TKey> = { free: "free", selected: "selected", reserved: "reserved", sold: "sold", blocked: "blocked" };

export function Legend() {
  const t = useT();
  return (
    <ul className="legend" aria-label="Legend">
      <li>
        <i className="sw free" />
        {t("free")}
      </li>
      {(["selected", "reserved", "sold"] as const).map((k) => (
        <li key={k}>
          <i className="sw" style={{ background: STATUS_COLOR[k] }} />
          {t(STATUS_KEY[k])}
        </li>
      ))}
    </ul>
  );
}

// ---------- выбор ряда и места в секторе ----------
export function RowPicker({ s }: { s: SectorLayout }) {
  const t = useT();
  const matchId = useStore((st) => st.matchId)!;
  const pickRow = useStore((st) => st.pickRow);
  const seatId = useStore((st) => st.seatId);
  const rev = useTickets((x) => x.rev);
  const cfg = s.config;
  const n = cfg.seatsPerRow;
  const statuses = useMemo(() => s.seats.map((seat) => seatStatus(matchId, seat)), [s, matchId, rev]);
  const m = matchById.get(matchId)!;
  const [lo, hi] = sectorPriceRange(m, cfg);
  const free = statuses.filter((x) => x === "free").length;
  const bestRow = useMemo(() => {
    let best = 1, score = -1;
    for (let r = 1; r <= cfg.rows; r++) {
      let f = 0;
      for (let k = 0; k < n; k++) if (statuses[(r - 1) * n + k] === "free") f++;
      const sc = f - Math.abs(r / cfg.rows - 0.4) * n * 0.6;
      if (f > 0 && sc > score) (score = sc), (best = r);
    }
    return best;
  }, [statuses, cfg.rows, n]);
  const row = pickRow ?? bestRow;
  const setRow = (r: number) => store.set({ pickRow: Math.min(cfg.rows, Math.max(1, r)) });
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // ряд в центре полосы, чтобы на телефоне было видно середину
    const el = strip.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [row, cfg.id]);
  const rowSeats = s.seats.slice((row - 1) * n, row * n);
  const rowFree = rowSeats.filter((_, k) => statuses[(row - 1) * n + k] === "free").length;
  const mapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    setRow(cfg.rows - Math.floor(((e.clientY - b.top) / b.height) * cfg.rows));
  };
  return (
    <div className="picker">
      <div className="pk-meta">
        <span>{t("freeOf", { n: fmtInt(free), m: fmtInt(s.seats.length) })}</span>
        <b>{lo === hi ? fmtMoney(lo) : `${fmtMoney(lo)} – ${fmtMoney(hi)}`}</b>
      </div>
      <svg className="pk-map" viewBox={`0 0 ${n} ${cfg.rows}`} preserveAspectRatio="none" onClick={mapClick} role="img" aria-label={`${t("sector")} ${cfg.id}`}>
        <rect className="pk-band" x={0} y={cfg.rows - row} width={n} height={1} />
        {statuses.map((st, i) => {
          const r = Math.floor(i / n) + 1;
          const k = i % n;
          const fill = st === "free" ? s.seats[i].color : STATUS_COLOR[st];
          return <rect key={i} x={k + 0.12} y={cfg.rows - r + 0.14} width={0.76} height={0.72} rx={0.18} fill={fill} opacity={st === "free" ? 0.95 : 1} />;
        })}
      </svg>
      <div className="pk-pitch">{t("pitchSide")}</div>
      <div className="pk-row">
        <button className="icon sm" onClick={() => setRow(row - 1)} disabled={row <= 1} aria-label={t("prevRow")}>
          <I d="back" s={18} />
        </button>
        <div>
          <b>{t("rowN", { n: row })}</b>
          <span>
            {fmtMoney(priceOf(matchId, rowSeats[0]))} · {t("freeOf", { n: rowFree, m: n })}
          </span>
        </div>
        <button className="icon sm" onClick={() => setRow(row + 1)} disabled={row >= cfg.rows} aria-label={t("nextRow")}>
          <I d="next" s={18} />
        </button>
      </div>
      <div className="pk-seats" ref={strip} role="group" aria-label={t("rowN", { n: row })}>
        {rowSeats.map((seat, k) => {
          const st = statuses[(row - 1) * n + k];
          return (
            <button
              key={seat.id}
              className={`seatbtn st-${st} ${seat.id === seatId ? "cur" : ""}`}
              style={st === "free" ? { ["--c" as string]: seat.color } : undefined}
              onClick={() => actions.selectSeat(seat.id, cfg.id)}
              aria-label={`${t("seat")} ${seat.number}: ${t(STATUS_KEY[st])}`}
              title={`${t("seat")} ${seat.number} · ${t(STATUS_KEY[st])}`}
            >
              {seat.number}
            </button>
          );
        })}
      </div>
      <Legend />
      <p className="muted small">{t("pickSeatHint")}</p>
    </div>
  );
}

// ---------- карточка выбранного места: цена и покупка ----------
export function SeatSale({ seat }: { seat: Seat }) {
  const t = useT();
  const matchId = useStore((st) => st.matchId)!;
  useTickets((x) => x.rev);
  const st = seatStatus(matchId, seat);
  const mine = isMine(matchId, seat.id);
  const price = priceOf(matchId, seat);
  const s = LAYOUT.byId.get(seat.sectorId)!;
  const step = (d: number) => {
    const next = s.seats[seat.index + d];
    if (next && next.row === seat.row) actions.selectSeat(next.id, seat.sectorId);
  };
  const [adding, setAdding] = useState(false);
  const add = () => {
    if (adding) return;
    setAdding(true);
    void Promise.resolve(cartActions.add(matchId, seat)).then((err) => {
      setAdding(false);
      const msg = { taken: t("seatTaken"), limit: t("limit"), busy: t("tooFast"), closed: t("salesClosed"), auth: t("authError"), network: t("netError") };
      toast(err ? msg[err] : t("added"), err ? "warn" : "ok");
    });
  };
  return (
    <>
      <dl>
        <div>
          <dt>{t("row")}</dt>
          <dd>{seat.row}</dd>
        </div>
        <div>
          <dt>{t("seat")}</dt>
          <dd className="seatnum">
            <button className="nudge" onClick={() => step(-1)} aria-label="−1" disabled={seat.number <= 1}>
              <I d="back" s={14} />
            </button>
            {seat.number}
            <button className="nudge" onClick={() => step(1)} aria-label="+1" disabled={seat.number >= s.config.seatsPerRow}>
              <I d="next" s={14} />
            </button>
          </dd>
        </div>
        <div>
          <dt>{t("status")}</dt>
          <dd className={`status st-${st}`}>{mine ? t("mine") : t(STATUS_KEY[st])}</dd>
        </div>
      </dl>
      <div className="price-line">
        <span>{t("price")}</span>
        <b>{fmtMoney(price)}</b>
      </div>
      <p className="mono">
        {t("seatId")}: <b>{seat.id}</b> · {t("gate")} {GATE[seat.stand]}
      </p>
      <div className="actions col">
        {st === "free" && (
          <button className="primary wide" onClick={add}>
            <I d="cart" s={18} /> {t("addToCart")} · {fmtMoney(price)}
          </button>
        )}
        {st === "selected" && (
          <>
            <button className="primary wide" onClick={() => actions.open("cart")}>
              <I d="cart" s={18} /> {t("checkout")}
            </button>
            <button className="ghost wide" onClick={() => cartActions.remove(matchId, seat.id)}>
              {t("removeFromCart")}
            </button>
          </>
        )}
        {mine && (
          <button className="ghost wide" onClick={() => actions.open("tickets")}>
            <I d="ticket" s={18} /> {t("myTickets")}
          </button>
        )}
      </div>
    </>
  );
}

// ---------- бронь: таймер ----------
function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Снимает бронь, когда истекло время. */
export function HoldWatcher() {
  const t = useT();
  const hold = useTickets((s) => s.holdUntil);
  const now = useNow(!!hold);
  useEffect(() => {
    if (hold && now > hold) {
      cartActions.clear();
      toast(t("holdExpired"), "warn");
      if (store.get().overlay === "checkout") store.set({ overlay: "cart" });
    }
  }, [hold, now, t]);
  return null;
}

function HoldLine() {
  const t = useT();
  const hold = useTickets((s) => s.holdUntil);
  const now = useNow(!!hold);
  if (!hold) return null;
  const left = hold - now;
  return (
    <p className={`hold ${left < 60000 ? "low" : ""}`}>
      <I d="clock" s={16} /> {t("holdFor", { t: mmss(left) })}
    </p>
  );
}

function groupByMatch(items: CartItem[]) {
  const g = new Map<string, CartItem[]>();
  for (const i of items) g.set(i.matchId, [...(g.get(i.matchId) ?? []), i]);
  return [...g.entries()].map(([id, list]) => ({ m: matchById.get(id)!, list }));
}

function showSeat(i: CartItem) {
  store.set({ matchId: i.matchId, overlay: null });
  actions.selectSeat(i.seatId, i.sectorId);
}

// ---------- корзина и оформление ----------
export function CartSheet() {
  const t = useT();
  const lang = useLang();
  const overlay = useStore((s) => s.overlay);
  const cart = useTickets((s) => s.cart);
  const total = cart.reduce((a, i) => a + i.price, 0);
  if (overlay !== "cart" && overlay !== "checkout") return null;
  const checkout = overlay === "checkout" && cart.length > 0;
  return (
    <Sheet
      kind="drawer"
      title={checkout ? t("checkout") : t("cart")}
      onClose={actions.close}
      lead={
        checkout ? (
          <button className="icon" onClick={() => store.set({ overlay: "cart" })} aria-label={t("back")}>
            <I d="back" />
          </button>
        ) : undefined
      }
    >
      {cart.length === 0 ? (
        <div className="empty">
          <I d="cart" s={40} />
          <h3>{t("cartEmpty")}</h3>
          <p className="muted">{t("cartEmptyHint")}</p>
          <button className="primary" onClick={() => actions.open("matches")}>
            {t("upcoming")}
          </button>
        </div>
      ) : (
        <>
          <HoldLine />
          {groupByMatch(cart).map(({ m, list }) => {
            const d = fmtDate(m, lang, true);
            return (
              <section key={m.id} className="cgroup">
                <h3>
                  <TeamMark team={m.away} size={22} />
                  {m.home.name[lang]} — {m.away.name[lang]}
                  <small>
                    {d.day} {d.mon} · {m.time}
                  </small>
                </h3>
                {!checkout && (
                  <ul className="citems">
                    {list.map((i) => (
                      <li key={i.seatId}>
                        <span className="cseat">
                          <b>{i.sectorId}</b>
                          {t("rowN", { n: i.row })} · {t("seat")} {i.number}
                        </span>
                        <b className="cprice">{fmtMoney(i.price)}</b>
                        <button className="icon sm" onClick={() => showSeat(i)} aria-label={t("showSeat")} title={t("showSeat")}>
                          <I d="eye" s={18} />
                        </button>
                        <button className="icon sm" onClick={() => cartActions.remove(i.matchId, i.seatId)} aria-label={t("remove")} title={t("remove")}>
                          <I d="trash" s={18} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {checkout && (
                  <ul className="csum">
                    {list.map((i) => (
                      <li key={i.seatId}>
                        <span>{t("seatLine", { s: i.sectorId, r: i.row, n: i.number })}</span>
                        <b>{fmtMoney(i.price)}</b>
                      </li>
                    ))}
                  </ul>
                )}
                {!checkout && list.length >= MAX_PER_MATCH && <p className="muted small">{t("limit")}</p>}
              </section>
            );
          })}
          {checkout ? (
            <CheckoutForm total={total} />
          ) : (
            <div className="cfoot">
              <div className="ctotal">
                <span>
                  {t("total")} · {t("ticketsN", { n: cart.length })}
                </span>
                <b>{fmtMoney(total)}</b>
              </div>
              <button className="primary wide" onClick={() => store.set({ overlay: "checkout" })}>
                {t("checkout")}
                <I d="next" s={18} />
              </button>
              <button className="ghost wide" onClick={actions.close}>
                {t("continueShopping")}
              </button>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}

let lastOrderId: string | null = null;
const dmy = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

function CheckoutForm({ total }: { total: number }) {
  const t = useT();
  const [f, setF] = useState({ name: "", phone: "+7 ", email: "", agree: false });
  const [err, setErr] = useState<Partial<Record<"name" | "phone" | "email" | "agree", TKey>>>({});
  const [busy, setBusy] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const digits = f.phone.replace(/\D/g, "");
    const e2: typeof err = {};
    if (f.name.trim().length < 3) e2.name = "errName";
    if (!/^[78]7\d{9}$/.test(digits)) e2.phone = "errPhone";
    if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e2.email = "errEmail";
    if (!f.agree) e2.agree = "errAgree";
    setErr(e2);
    if (Object.keys(e2).length) return;
    setBusy(true);
    setTimeout(() => {
      Promise.resolve(cartActions.checkout({ name: f.name.trim(), phone: "+7 " + digits.slice(1), email: f.email.trim() })).then(
        (o) => {
          lastOrderId = o.id;
          setBusy(false);
          store.set({ overlay: "tickets" });
        },
        (e: unknown) => {
          setBusy(false);
          if (/email_required/.test(String((e as { message?: string })?.message ?? e))) return setErr({ email: "errEmail" });
          const expired = /hold_expired/.test(String((e as { message?: string })?.message ?? e));
          toast(expired ? t("holdExpired") : t("netError"), "warn");
          if (expired) {
            cartActions.clear();
            store.set({ overlay: "cart" });
          }
        },
      );
    }, 1100);
  };
  const field = (k: "name" | "phone" | "email", type: string, auto: string, mode?: "tel" | "email") => (
    <label className={`field ${err[k] ? "bad" : ""}`}>
      <span>{t(k === "email" ? "emailOpt" : k)}</span>
      <input
        type={type}
        autoComplete={auto}
        inputMode={mode}
        value={f[k]}
        onChange={(e) => {
          setF({ ...f, [k]: e.target.value });
          if (err[k]) setErr({ ...err, [k]: undefined });
        }}
        aria-invalid={!!err[k]}
        aria-describedby={err[k] ? `err-${k}` : undefined}
      />
      {err[k] && (
        <em id={`err-${k}`} role="alert">
          {t(err[k]!)}
        </em>
      )}
    </label>
  );
  return (
    <form className="checkout" onSubmit={submit} noValidate>
      <h3>{t("buyer")}</h3>
      {field("name", "text", "name")}
      {field("phone", "tel", "tel", "tel")}
      {field("email", "email", "email", "email")}
      <label className={`agree ${err.agree ? "bad" : ""}`}>
        <input
          type="checkbox"
          checked={f.agree}
          onChange={(e) => {
            setF({ ...f, agree: e.target.checked });
            setErr({ ...err, agree: undefined });
          }}
        />
        <span>{t("agree")}</span>
      </label>
      {err.agree && <em className="err">{t(err.agree)}</em>}
      <p className="note">{t("demoPayNote")}</p>
      <div className="ctotal">
        <span>{t("total")}</span>
        <b>{fmtMoney(total)}</b>
      </div>
      <button className="primary wide" type="submit" disabled={busy} aria-busy={busy}>
        {busy ? (
          <>
            <span className="spin" /> {t("paying")}
          </>
        ) : (
          t("payDemo", { p: fmtMoney(total) })
        )}
      </button>
    </form>
  );
}

// ---------- PDF ----------
type Tfn = ReturnType<typeof useT>;
type Lang = "kk" | "ru" | "en";
const ticketNo = (o: Order, i: CartItem) => i.code ?? `${o.id}-${i.seatId}`;
function ticketView(o: Order, i: CartItem, t: Tfn, lang: Lang) {
  const m = matchById.get(i.matchId)!;
  const sector = sectorById(i.sectorId);
  return {
    title: "KAISAR ARENA",
    city: t("city"),
    badge: t("testPay"),
    home: { name: m.home.name[lang], color: m.home.color },
    away: { name: m.away.name[lang], color: m.away.color },
    round: roundLabel(m, t),
    date: fmtDate(m, lang).full ?? "",
    time: m.time,
    labels: { date: t("date"), time: t("kickoff"), gate: t("gate"), sector: t("sector"), row: t("row"), seat: t("seat"), holder: t("holder"), price: t("price"), ticket: t("ticketNo"), order: t("order") },
    gate: String(GATE[sector.stand]),
    sector: i.sectorId,
    row: String(i.row),
    seat: String(i.number),
    holder: o.buyer.name,
    price: fmtMoney(i.price),
    ticketCode: ticketNo(o, i),
    orderCode: o.id,
    qr: qrPayload(o, i),
    note: t("gateNote"),
    used: i.used ? t("entered") : undefined,
  };
}
async function savePdf(o: Order, items: CartItem[], t: Tfn, lang: Lang, name: string) {
  toast(t("pdfMaking"));
  try {
    const { downloadTicketsPdf } = await import("./pdf");
    await downloadTicketsPdf(items.map((i) => ticketView(o, i, t, lang)), name);
  } catch (e) {
    console.error(e);
    toast(t("pdfError"), "warn");
  }
}

// ---------- электронные билеты ----------
export function TicketsPage() {
  const t = useT();
  const lang = useLang();
  const open = useStore((s) => s.overlay === "tickets");
  const orders = useTickets((s) => s.orders);
  if (!open) return null;
  const fresh = lastOrderId;
  return (
    <Sheet
      kind="page"
      title={t("myTickets")}
      onClose={() => {
        lastOrderId = null;
        actions.close();
      }}
      lead={
        orders.length > 0 ? (
          <button className="icon" onClick={() => window.print()} aria-label={t("print")} title={t("print")}>
            <I d="print" />
          </button>
        ) : undefined
      }
    >
      {fresh && (
        <div className="success" role="status">
          <span className="ok">
            <I d="check" s={22} />
          </span>
          <div>
            <b>{t("paid")}</b>
            <p className="muted">{t("paidSub")}</p>
          </div>
        </div>
      )}
      {orders.length === 0 && (
        <div className="empty">
          <I d="ticket" s={40} />
          <h3>{t("noTickets")}</h3>
          <button className="primary" onClick={() => actions.open("matches")}>
            {t("upcoming")}
          </button>
        </div>
      )}
      {REMOTE && orders.length > 0 && (
        <p className="muted">
          <a className="fanlink" href="/fan">{t("keepInCabinet")}</a>
        </p>
      )}
      {orders.map((o) => (
        <section key={o.id} className="order">
          <h3>
            {t("order")} {o.id}
            <small>{t("orderLine", { d: dmy(o.createdAt), n: o.items.length, p: fmtMoney(o.total) })}</small>
          </h3>
          {o.items.length > 1 && (
            <button className="ghost sm pdfall" onClick={() => savePdf(o, o.items, t, lang, `kaisar-arena-${o.id}.pdf`)}>
              <I d="download" s={16} /> {t("pdfAll")}
            </button>
          )}
          <div className="tgrid">
            {o.items.map((i, k) => (
              <TicketCard key={i.seatId + i.matchId} o={o} i={i} fresh={o.id === fresh} delay={k * 90} />
            ))}
          </div>
        </section>
      ))}
      <p className="demo">{t("testData")}</p>
    </Sheet>
  );
}

function TicketCard({ o, i, fresh, delay }: { o: Order; i: CartItem; fresh: boolean; delay: number }) {
  const t = useT();
  const lang = useLang();
  const m = matchById.get(i.matchId)!;
  const d = fmtDate(m, lang);
  const sector = sectorById(i.sectorId);
  return (
    <article className={`eticket ${fresh ? "fresh" : ""} ${i.used ? "used" : ""}`} style={{ animationDelay: `${delay}ms` }}>
      <header>
        <img src={logo} alt="FC Kaysar" />
        <div>
          <b>KAISAR ARENA</b>
          <span>{t("city")}</span>
        </div>
        <span className="test">{i.qr ? t("testPay") : t("testTicket")}</span>
      </header>
      <div className="et-match">
        <h4>
          {m.home.name[lang]} — {m.away.name[lang]}
        </h4>
        <p>{roundLabel(m, t)}</p>
      </div>
      <div className="et-when">
        <div>
          <span>{t("date")}</span>
          <b>{d.full}</b>
        </div>
        <div>
          <span>{t("kickoff")}</span>
          <b>{m.time}</b>
        </div>
      </div>
      <dl className="et-seat">
        <div>
          <dt>{t("gate")}</dt>
          <dd>{GATE[sector.stand]}</dd>
        </div>
        <div>
          <dt>{t("sector")}</dt>
          <dd>{i.sectorId}</dd>
        </div>
        <div>
          <dt>{t("row")}</dt>
          <dd>{i.row}</dd>
        </div>
        <div>
          <dt>{t("seat")}</dt>
          <dd>{i.number}</dd>
        </div>
      </dl>
      <div className="et-perf" aria-hidden />
      <div className="et-foot">
        <Qr text={qrPayload(o, i)} size={112} label={`QR ${o.id} ${i.seatId}`} />
        <div className="et-info">
          <span>{t("holder")}</span>
          <b>{o.buyer.name}</b>
          <span>{t("price")}</span>
          <b>{fmtMoney(i.price)}</b>
          <span>{t("ticketNo")}</span>
          <b className="mono tcode">{ticketNo(o, i)}</b>
          {i.used && <span className="entered">{t("entered")}</span>}
          <span className="mono">
            {o.id} · {i.seatId}
          </span>
          <div className="et-act">
            <button className="ghost sm" onClick={() => showSeat(i)}>
              <I d="eye" s={16} /> {t("showSeat")}
            </button>
            <button className="ghost sm" onClick={() => savePdf(o, [i], t, lang, `kaisar-arena-${ticketNo(o, i)}.pdf`)}>
              <I d="download" s={16} /> {t("pdf")}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

// ---------- всплывающие сообщения ----------
export function Toast() {
  const tt = useTickets((s) => s.toast);
  const [shown, setShown] = useState<typeof tt>(null);
  useEffect(() => {
    if (!tt) return;
    setShown(tt);
    const id = setTimeout(() => setShown(null), 2600);
    return () => clearTimeout(id);
  }, [tt]);
  if (!shown) return null;
  return (
    <div key={shown.id} className={`toast ${shown.kind}`} role="status">
      <I d={shown.kind === "ok" ? "check" : "close"} s={18} />
      {shown.text}
    </div>
  );
}

/** Подсказка для подсказки над сектором: цена и свободные места. */
export function sectorSaleLine(sectorId: string, t: ReturnType<typeof useT>) {
  const matchId = store.get().matchId;
  if (!matchId) return null;
  const m = matchById.get(matchId)!;
  const sector = sectorById(sectorId);
  const s = LAYOUT.byId.get(sectorId)!;
  const free = s.seats.filter((seat) => seatStatus(matchId, seat) === "free").length;
  return `${t("priceFrom", { p: fmtMoney(sectorPriceRange(m, sector)[0]) })} · ${t("freeOf", { n: fmtInt(free), m: fmtInt(s.seats.length) })}`;
}

export { tickets };
