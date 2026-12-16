import { useEffect, useRef } from "react";
import { StadiumScene, LAYOUT } from "../scene/StadiumScene";
import { SceneGuard } from "../scene/SceneGuard";
import { actions, store, useStore, type Lang, type Lighting, GUESS } from "../lib/store";
import { useT, type TKey } from "../i18n";
import { STADIUM_CONFIG } from "../data/stadium.config";
import type { StandId } from "../data/types";
import logo from "../assets/fc-kaysar-logo.jpg";
import { cartActions, priceOf, seatStatus, tickets } from "../tickets/store";
import { MATCHES } from "../tickets/data";
import { CartSheet, HoldWatcher, MatchBar, MatchesPage, RowPicker, SeatSale, TicketButtons, TicketsPage, Toast, sectorSaleLine } from "../tickets/Tickets";

const Icon = {
  home: <path d="M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10" />,
  grid: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  roof: <path d="M2.5 13 12 6l9.5 7M5 12.5V19h14v-6.5" />,
  sun: <path d="M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />,
  sunset: <path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6v3M4.5 10.5l2 1.6M19.5 10.5l-2 1.6M8 21h8" />,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
};
const Svg = ({ d }: { d: keyof typeof Icon }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {Icon[d]}
  </svg>
);

function TopBar() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  return (
    <header className="top">
      <div className="brand glass">
        <img src={logo} alt="FC Kaysar" className="logo" />
        <div>
          <h1>KAISAR ARENA</h1>
          <p>
            {t("city")} · {t("capacity")}
          </p>
        </div>
      </div>
      <div className="top-right">
        <TicketButtons />
        <div className="langs glass" role="group" aria-label="Language">
          {(["kk", "ru", "en"] as Lang[]).map((l) => (
            <button
              key={l}
              className={lang === l ? "on" : ""}
              onClick={() => {
                // на телефоне виден только текущий язык: нажатие переключает на следующий
                const cycle = l === lang && window.matchMedia("(max-width: 680px)").matches;
                store.set({ lang: cycle ? (lang === "kk" ? "ru" : lang === "ru" ? "en" : "kk") : l });
              }}
            >
              {l === "kk" ? "ҚАЗ" : l === "ru" ? "РУС" : "ENG"}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

function Toolbar() {
  const t = useT();
  const lighting = useStore((s) => s.lighting);
  const roof = useStore((s) => s.roofVisible);
  const mode = useStore((s) => s.mode);
  const panel = useStore((s) => s.sectorPanelOpen);
  const modes: { id: Lighting; icon: keyof typeof Icon; label: TKey }[] = [
    { id: "day", icon: "sun", label: "day" },
    { id: "sunset", icon: "sunset", label: "sunset" },
    { id: "night", icon: "moon", label: "night" },
  ];
  return (
    <nav className="toolbar glass" aria-label="Controls">
      <button className={mode === "overview" ? "on" : ""} onClick={actions.overview} title={t("overview")}>
        <Svg d="home" />
        <span>{t("overview")}</span>
      </button>
      <button className={panel ? "on" : ""} onClick={() => store.set({ sectorPanelOpen: !panel })} title={t("sectors")}>
        <Svg d="grid" />
        <span>{t("sectors")}</span>
      </button>
      <button className={!roof ? "on" : ""} onClick={() => store.set({ roofVisible: !roof })} title={roof ? t("roofHide") : t("roofShow")} aria-pressed={!roof}>
        <Svg d="roof" />
        <span>{roof ? t("roofHide") : t("roofShow")}</span>
      </button>
      <div className="seg" role="group" aria-label={t("lighting")}>
        {modes.map((m) => (
          <button key={m.id} className={lighting === m.id ? "on" : ""} onClick={() => store.set({ lighting: m.id })} title={t(m.label)}>
            <Svg d={m.icon} />
            <span>{t(m.label)}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

const STAND_LABEL: Record<StandId, TKey> = { A: "standA", B: "standB", C: "standC", D: "standD" };

function SectorPanel() {
  const t = useT();
  const open = useStore((s) => s.sectorPanelOpen);
  const current = useStore((s) => s.sectorId);
  const hovered = useStore((s) => s.hoveredSector);
  if (!open) return null;
  return (
    <aside className="sectors glass">
      <div className="head">
        <h2>{t("sectors")}</h2>
        <button className="icon" onClick={() => store.set({ sectorPanelOpen: false })} aria-label={t("close")}>
          <Svg d="close" />
        </button>
      </div>
      {(["A", "B", "C", "D"] as StandId[]).map((st) => (
        <section key={st}>
          <h3 className={`stand stand-${st}`}>{t(STAND_LABEL[st])}</h3>
          <div className="chips">
            {STADIUM_CONFIG.sectors
              .filter((s) => s.stand === st)
              .map((s) => (
                <button
                  key={s.id}
                  className={`chip ${current === s.id ? "on" : ""} ${hovered === s.id ? "hover" : ""}`}
                  onMouseEnter={() => store.set({ hoveredSector: s.id })}
                  onMouseLeave={() => store.get().hoveredSector === s.id && store.set({ hoveredSector: null })}
                  onClick={() => actions.selectSector(s.id)}
                >
                  {s.id}
                </button>
              ))}
          </div>
        </section>
      ))}
      <p className="demo">{t("demo")}</p>
    </aside>
  );
}

function Info() {
  const t = useT();
  const mode = useStore((s) => s.mode);
  const sectorId = useStore((s) => s.sectorId);
  const seatId = useStore((s) => s.seatId);
  const hoveredSeat = useStore((s) => s.hoveredSeat);
  const matchId = useStore((s) => s.matchId);
  if (mode === "overview" || !sectorId) return null;
  const s = LAYOUT.byId.get(sectorId)!;
  const seat = seatId && mode === "seat" ? LAYOUT.seatById.get(seatId) : null;
  const hs = mode === "sector" && hoveredSeat ? LAYOUT.seatById.get(hoveredSeat) : null;
  return (
    <aside className={`info glass ${matchId ? "sale" : ""}`} aria-live="polite">
      <div className="head">
        <span className="badge">{s.config.id}</span>
        <div>
          <h2>
            {t("sector")} {s.config.id}
          </h2>
          <p className="muted">{t(STAND_LABEL[s.config.stand])}</p>
        </div>
      </div>
      {seat && matchId ? (
        <>
          <SeatSale seat={seat} />
          {seat.isPress && <p className="press">{t("press")}</p>}
          <div className="actions">
            <button className="ghost" onClick={actions.backToSector}>
              <Svg d="back" /> {t("backToSector")}
            </button>
          </div>
        </>
      ) : seat ? (
        <>
          <dl>
            <div>
              <dt>{t("row")}</dt>
              <dd>{seat.row}</dd>
            </div>
            <div>
              <dt>{t("seat")}</dt>
              <dd>{seat.number}</dd>
            </div>
            <div>
              <dt>{t("status")}</dt>
              <dd className="free">{t("free")}</dd>
            </div>
          </dl>
          <p className="mono">
            {t("seatId")}: <b>{seat.id}</b>
          </p>
          {seat.isPress && <p className="press">{t("press")}</p>}
          <p className="muted small">{t("seatHint")}</p>
          <div className="actions col">
            <button className="primary wide" onClick={() => actions.open("matches")}>
              {t("buyTickets")}
            </button>
            <button className="ghost" onClick={actions.backToSector}>
              <Svg d="back" /> {t("backToSector")}
            </button>
          </div>
        </>
      ) : matchId ? (
        <>
          <RowPicker s={s} />
          <div className="actions">
            <button className="ghost" onClick={actions.overview}>
              <Svg d="back" /> {t("overview")}
            </button>
          </div>
        </>
      ) : (
        <>
          <dl>
            <div>
              <dt>{t("rows")}</dt>
              <dd>{s.config.rows}</dd>
            </div>
            <div>
              <dt>{t("seats")}</dt>
              <dd>{s.seats.length}</dd>
            </div>
          </dl>
          <p className="hint-strong">{hs ? `${t("row")} ${hs.row} · ${t("seat")} ${hs.number}` : t("chooseSeat")}</p>
          <div className="actions">
            <button className="ghost" onClick={actions.overview}>
              <Svg d="back" /> {t("overview")}
            </button>
          </div>
        </>
      )}
      <p className="demo">{t("demo")}</p>
    </aside>
  );
}

function Tooltip() {
  const hovered = useStore((s) => s.hoveredSector);
  const mode = useStore((s) => s.mode);
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (ref.current) ref.current.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);
  const s = hovered ? LAYOUT.byId.get(hovered) : null;
  return (
    <div ref={ref} className={`tip ${s && mode !== "seat" ? "show" : ""}`} aria-hidden>
      {s && (
        <>
          <b>{s.config.id}</b> · {sectorSaleLine(s.config.id, t) ?? `${s.seats.length} ${t("seats")}`}
        </>
      )}
    </div>
  );
}

function Loader() {
  const ready = useStore((s) => s.ready);
  const t = useT();
  return (
    <div className={`loader ${ready ? "done" : ""}`}>
      <img src={logo} alt="" />
      <p>{t("loading")}…</p>
    </div>
  );
}

function Hint() {
  const t = useT();
  const mode = useStore((s) => s.mode);
  const sale = useStore((s) => !!s.matchId);
  return <p className="hint">{mode === "seat" ? t("seatHint") : sale && mode === "overview" ? t("pickSector") : t("hint")}</p>;
}

export function App() {
  const overlay = useStore((s) => s.overlay);
  const sale = useStore((s) => !!s.matchId);
  useEffect(() => {
    document.documentElement.lang = store.get().lang;
    const off = store.subscribe(() => (document.documentElement.lang = store.get().lang));
    const dbg = import.meta.env.DEV || location.search.includes("debug");
    if (dbg) (window as unknown as Record<string, unknown>).__kaisar = { store, actions, layout: LAYOUT, tickets, cartActions, status: seatStatus, priceOf, matches: () => MATCHES, guess: GUESS };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const st = store.get();
      if (st.overlay) return actions.close();
      if (st.mode === "seat") actions.backToSector();
      else actions.overview();
    };
    window.addEventListener("keydown", key);
    // переход со страницы состава по кнопке «Билеты»: сразу открываем список матчей
    if (location.hash === "#tickets") {
      actions.open("matches");
      history.replaceState(null, "", location.pathname + location.search);
    }
    return () => {
      off();
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <div className={`app ${overlay ? "has-overlay" : ""} ${sale ? "sale" : ""}`}>
      <div className="stage">
        <SceneGuard>
          <StadiumScene />
        </SceneGuard>
      </div>
      <TopBar />
      <MatchBar />
      <SectorPanel />
      <Info />
      <Hint />
      <Toolbar />
      <Tooltip />
      <MatchesPage />
      <CartSheet />
      <TicketsPage />
      <Toast />
      <HoldWatcher />
      <Loader />
    </div>
  );
}
