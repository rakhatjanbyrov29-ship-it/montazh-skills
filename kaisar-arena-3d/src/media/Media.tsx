// Медиа-центр: генератор постеров клуба с редактором. Всё рисуется в браузере (canvas), без платных сервисов.
import "@fontsource/oswald/300.css";
import "@fontsource/oswald/400.css";
import "@fontsource/oswald/500.css";
import "@fontsource/oswald/700.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/cormorant/600.css";
import "@fontsource/cormorant/700.css";
import "@fontsource/cormorant/600-italic.css";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from "react";
import { errText } from "../admin/api";
import { buildData, defaultSource, detail, fixtureChoices, loadDB, mainLeague, playerName, type DB, type Data } from "./data";
import { KIND_NAME, STYLE_NAME, dateShort, minuteText } from "./i18n";
import { loadFonts, preload, render, sponsorEls, type Report } from "./render";
import { build } from "./templates";
import * as mapi from "./api";
import { DEFAULT_PAL, FORMATS, FORMAT_IDS, KINDS, STYLES, type Built, type Design, type El, type Kind, type Lang, type Ov } from "./types";

type Say = (text: string, bad?: boolean) => void;
const LANGS: [Lang, string][] = [["kk", "ҚАЗ"], ["ru", "РУС"], ["en", "ENG"]];
const fresh = (kind: Kind, db: DB): Design => ({
  kind, style: "dynamic", format: "post", lang: "kk", src: defaultSource(db, kind), pal: { ...DEFAULT_PAL }, bg: { dim: 0.55 }, sponsors: [], ov: {},
});
const srcsOf = (els: El[], d: Design) => [
  ...els.map((e) => (e.t === "image" ? (d.ov[e.id]?.src ?? (e.layer ? d.ov[e.layer]?.src : undefined) ?? e.src) : null)),
  d.bg.image,
];
const allEls = (built: Built, d: Design): El[] => {
  if (!built.slots.sponsor || !d.sponsors.length) return built.els;
  // логотипы спонсоров — под зерном и виньеткой, но над остальным
  const fx = built.els.findIndex((e, i) => i > 0 && e.t === "fx" && (e.fx === "grain" || e.fx === "vignette"));
  const at = fx < 0 ? built.els.length : fx;
  return [...built.els.slice(0, at), ...sponsorEls(built.slots.sponsor, d.sponsors), ...built.els.slice(at)];
};

async function copy(text: string, say: Say) {
  try {
    await navigator.clipboard.writeText(text);
    say("Ссылка скопирована: " + text);
  } catch {
    window.prompt("Скопируйте ссылку:", text);
  }
}

export default function MediaCenter({ say }: { say: Say }) {
  const [db, setDb] = useState<DB | null>(null);
  const [err, setErr] = useState("");
  const [d, setD] = useState<Design | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [goals, setGoals] = useState<{ id: string; label: string }[]>([]);
  const [fontsOk, setFontsOk] = useState(false);
  const [templates, setTemplates] = useState<mapi.TemplateRow[] | null>(null);
  const [assets, setAssets] = useState<mapi.AssetRow[] | null>(null);
  const [noSql, setNoSql] = useState(false);

  useEffect(() => {
    loadDB().then(
      (x) => {
        setDb(x);
        setD(fresh("matchday", x));
      },
      (e) => setErr(errText(e)),
    );
    void loadFonts().then(() => setFontsOk(true));
    Promise.all([mapi.loadTemplates(), mapi.loadAssets()]).then(
      ([t, a]) => (setTemplates(t), setAssets(a)),
      () => (setNoSql(true), setTemplates([]), setAssets([])),
    );
  }, []);

  // данные выбранного постера (из базы)
  const srcKey = d ? JSON.stringify([d.kind, d.src, d.lang]) : "";
  useEffect(() => {
    if (!db || !d) return;
    let live = true;
    buildData(db, d.kind, d.src, d.lang, location.origin).then(
      (x) => live && setData(x),
      (e) => live && setData({ kind: d.kind, lang: d.lang, missing: [], blocked: errText(e) }),
    );
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, srcKey]);

  // список голов матча — для постера GOAL
  useEffect(() => {
    if (!d || d.kind !== "goal" || !d.src.fixture) return setGoals([]);
    let live = true;
    detail(d.src.fixture).then((x) => {
      if (!live) return;
      const kinds = new Set(["goal", "own_goal", "pen_goal"]);
      setGoals((x?.events ?? []).filter((e) => kinds.has(e.kind)).sort((a, b) => a.minute - b.minute).map((e) => ({ id: e.id, label: `${minuteText(e.minute, e.extra)} ${e.player || "—"}` })));
    }, () => live && setGoals([]));
    return () => void (live = false);
  }, [d?.kind, d?.src.fixture]); // eslint-disable-line react-hooks/exhaustive-deps

  const brand = db?.home?.logo ?? null;
  const built = useMemo(() => (d && data && data.kind === d.kind && data.lang === d.lang ? build(data, d, brand) : null), [d, data, brand]);

  const set = useCallback((patch: Partial<Design>) => setD((x) => (x ? { ...x, ...patch } : x)), []);
  const setOv = useCallback((id: string, patch: Partial<Ov> | null) => setD((x) => {
    if (!x) return x;
    const ov = { ...x.ov };
    if (patch === null) delete ov[id];
    else ov[id] = { ...ov[id], ...patch };
    return { ...x, ov };
  }), []);

  if (err) return <p className="err center">{err}</p>;
  if (!db || !d) return <p className="muted center">Загрузка данных клуба…</p>;

  const changeKind = (kind: Kind) => setD({ ...d, kind, src: defaultSource(db, kind), ov: {} });

  return (
    <div className="media">
      <p className="muted">
        Постеры клуба из данных базы: матчи, составы, голы, голосования, таблица, дни рождения. Выберите тип, стиль и формат, поправьте текст,
        цвета и положение элементов прямо на постере и скачайте PNG. Отсутствующие данные не придумываются — такие строки просто не показываются.
      </p>
      <div className="mgrid">
        <aside className="mside">
          <section className="card">
            <h3>1. Тип публикации</h3>
            <div className="mkinds">
              {KINDS.map((k) => (
                <button key={k} className={"chip" + (d.kind === k ? " on" : "")} onClick={() => changeKind(k)}>{KIND_NAME[k]}</button>
              ))}
            </div>
            <SourcePick db={db} d={d} set={set} goals={goals} />
          </section>
          <section className="card">
            <h3>2. Стиль</h3>
            <div className="mstyles">
              {STYLES.map((s) => (
                <button key={s} className={"mstyle" + (d.style === s ? " on" : "")} onClick={() => set({ style: s })} aria-label={STYLE_NAME[s]}>
                  {data && fontsOk && <Thumb data={data} d={{ ...d, style: s }} brand={brand} />}
                  <span>{STYLE_NAME[s]}</span>
                </button>
              ))}
            </div>
            <h3>3. Формат</h3>
            <div className="seg4">
              {FORMAT_IDS.map((f) => (
                <button key={f} className={d.format === f ? "on" : ""} onClick={() => set({ format: f })}>
                  <b>{FORMATS[f].name}</b>
                  <small>{FORMATS[f].w}×{FORMATS[f].h}</small>
                </button>
              ))}
            </div>
            <h3>Язык постера</h3>
            <div className="seg4">
              {LANGS.map(([l, n]) => (
                <button key={l} className={d.lang === l ? "on" : ""} onClick={() => set({ lang: l })}>{n}</button>
              ))}
            </div>
          </section>
          <Colors d={d} set={set} say={say} />
          <Sponsors d={d} set={set} say={say} assets={assets} setAssets={setAssets} noSql={noSql} />
          <Saved d={d} setD={setD} say={say} templates={templates} setTemplates={setTemplates} noSql={noSql} />
        </aside>
        <Stage d={d} data={data} built={built} fontsOk={fontsOk} setOv={setOv} set={set} say={say} />
      </div>
    </div>
  );
}

// ───────── выбор данных ─────────
function SourcePick({ db, d, set, goals }: { db: DB; d: Design; set: (p: Partial<Design>) => void; goals: { id: string; label: string }[] }) {
  const tn = (id: string) => db.teams.get(id)?.name.ru ?? id;
  const src = (p: Partial<Design["src"]>) => set({ src: { ...d.src, ...p } });
  const k = d.kind;
  if (["matchday", "lineup", "halftime", "fulltime", "goal"].includes(k)) {
    const list = fixtureChoices(db, k === "lineup" ? "matchday" : k);
    return (
      <>
        <label>
          Матч
          <select value={d.src.fixture ?? ""} onChange={(e) => src({ fixture: e.target.value, event: undefined })}>
            {!list.length && <option value="">— нет подходящих матчей —</option>}
            {list.map((f) => (
              <option key={f.id} value={f.id}>
                {dateShort(f.kickoff, "ru")} · {tn(f.home_team_id)} — {tn(f.away_team_id)}{f.home_score !== null ? ` ${f.home_score}:${f.away_score}` : ""}
              </option>
            ))}
          </select>
        </label>
        {k === "goal" && goals.length > 0 && (
          <label>
            Гол
            <select value={d.src.event ?? goals.at(-1)!.id} onChange={(e) => src({ event: e.target.value })}>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </label>
        )}
      </>
    );
  }
  if (k === "poll" || k === "motm")
    return (
      <label>
        Голосование
        <select value={d.src.poll ?? ""} onChange={(e) => src({ poll: e.target.value })}>
          {!db.polls.length && <option value="">— голосований нет —</option>}
          {db.polls.map((p) => (
            <option key={p.id} value={p.id}>
              {(p.title_ru || "Лучший игрок матча") + (p.fixture_id ? ` · ${(() => { const f = db.snap.fixtures.find((x) => x.id === p.fixture_id); return f ? `${tn(f.home_team_id)} — ${tn(f.away_team_id)}` : ""; })()}` : "")} · {p.status === "open" ? "идёт" : p.status === "closed" ? "завершено" : "черновик"}
            </option>
          ))}
        </select>
      </label>
    );
  if (k === "table") {
    const leagues = db.snap.tournaments.filter((t) => t.kind === "league");
    return (
      <label>
        Турнир
        <select value={d.src.tournament ?? mainLeague(db)?.id ?? ""} onChange={(e) => src({ tournament: e.target.value })}>
          {leagues.map((t) => <option key={t.id} value={t.id}>{t.name_ru}</option>)}
        </select>
      </label>
    );
  }
  if (k === "birthday")
    return (
      <label>
        Игрок
        <select value={d.src.player ?? ""} onChange={(e) => src({ player: e.target.value })}>
          {db.players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.no ? `${p.no}. ` : ""}{playerName(p, "ru")}{p.born ? ` · ${p.born.split("-").reverse().join(".")}` : " · дата рождения не указана"}
            </option>
          ))}
        </select>
      </label>
    );
  if (k === "pstats") {
    const byClub = new Map<string, typeof db.pstats>();
    for (const x of [...db.pstats].sort((a, b) => b.goals - a.goals || b.minutes - a.minutes)) byClub.set(x.team, [...(byClub.get(x.team) ?? []), x]);
    const order = [...byClub.keys()].sort((a, b) => Number(b === db.home?.id) - Number(a === db.home?.id) || (db.teams.get(a)?.name.ru ?? a).localeCompare(db.teams.get(b)?.name.ru ?? b, "ru"));
    if (!db.pstats.length) return <p className="muted small">Статистики сезона в базе пока нет. Её можно внести в разделе «Состав» у игрока.</p>;
    return (
      <label>
        Игрок (статистика сезона из базы)
        <select value={d.src.player ?? ""} onChange={(e) => src({ player: e.target.value })}>
          {order.map((t) => (
            <optgroup key={t} label={db.teams.get(t)?.name.ru ?? t}>
              {byClub.get(t)!.map((x) => (
                <option key={x.p.id} value={x.p.id}>
                  {x.p.no ? `${x.p.no}. ` : ""}{playerName(x.p, "ru")} · {x.games} матчей, {x.goals} голов
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
    );
  }
  return <p className="muted small">Ближайшие матчи клуба берутся из «Матч-центра» автоматически.</p>;
}

// ───────── миниатюра стиля ─────────
function Thumb({ data, d, brand }: { data: Data; d: Design; brand: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const f = FORMATS[d.format];
  const k = 150 / f.h;
  useEffect(() => {
    if (data.kind !== d.kind || data.lang !== d.lang) return;
    const built = build(data, d, brand);
    const els = allEls(built, d);
    let live = true;
    void preload(srcsOf(els, d)).then(() => {
      const c = ref.current;
      if (!live || !c) return;
      const ctx = c.getContext("2d")!;
      ctx.setTransform(k * devicePixelRatio, 0, 0, k * devicePixelRatio, 0, 0);
      if (built.blocked) {
        ctx.clearRect(0, 0, f.w, f.h);
        ctx.fillStyle = "#16131a";
        ctx.fillRect(0, 0, f.w, f.h);
      } else render(ctx, f.w, f.h, els, d);
    });
    return () => void (live = false);
  }, [data, d, brand, f, k]);
  return <canvas ref={ref} width={Math.round(f.w * k * devicePixelRatio)} height={Math.round(150 * devicePixelRatio)} style={{ width: f.w * k, height: 150 }} />;
}

// ───────── цвета и фон ─────────
function Colors({ d, set, say }: { d: Design; set: (p: Partial<Design>) => void; say: Say }) {
  const pal = (k: keyof Design["pal"], v: string) => set({ pal: { ...d.pal, [k]: v } });
  return (
    <section className="card">
      <h3>Цвета и фон</h3>
      <div className="mcolors">
        <label>Красный<input type="color" value={d.pal.red} onChange={(e) => pal("red", e.target.value)} /></label>
        <label>Тёмный<input type="color" value={d.pal.dark} onChange={(e) => pal("dark", e.target.value)} /></label>
        <label>Текст<input type="color" value={d.pal.light} onChange={(e) => pal("light", e.target.value)} /></label>
        <label>Акцент<input type="color" value={d.pal.gold} onChange={(e) => pal("gold", e.target.value)} /></label>
      </div>
      <div className="row">
        <label className="grow">
          Цвет фона
          <input type="color" value={d.bg.color ?? d.pal.dark} onChange={(e) => set({ bg: { ...d.bg, color: e.target.value } })} />
        </label>
        <label className="btn sm file">
          Свой фон…
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) mapi.shrink(f, "background").then((v) => set({ bg: { ...d.bg, image: v } }), (x) => say(errText(x), true));
          }} />
        </label>
      </div>
      {d.bg.image && (
        <>
          <label>
            Затемнение фона: {Math.round(d.bg.dim * 100)}%
            <input type="range" min={0} max={0.9} step={0.05} value={d.bg.dim} onChange={(e) => set({ bg: { ...d.bg, dim: Number(e.target.value) } })} />
          </label>
        </>
      )}
      <div className="row">
        {(d.bg.image || d.bg.color) && <button className="btn ghost sm" onClick={() => set({ bg: { dim: d.bg.dim } })}>Убрать свой фон</button>}
        <button className="btn ghost sm" onClick={() => set({ pal: { ...DEFAULT_PAL } })}>Цвета KAISAR</button>
      </div>
    </section>
  );
}

// ───────── спонсоры ─────────
function Sponsors({ d, set, say, assets, setAssets, noSql }: { d: Design; set: (p: Partial<Design>) => void; say: Say; assets: mapi.AssetRow[] | null; setAssets: (a: mapi.AssetRow[]) => void; noSql: boolean }) {
  const logos = (assets ?? []).filter((a) => a.kind === "sponsor");
  const toggle = (url: string) => set({ sponsors: d.sponsors.includes(url) ? d.sponsors.filter((x) => x !== url) : [...d.sponsors, url].slice(0, 6) });
  return (
    <section className="card">
      <h3>Логотипы спонсоров</h3>
      <p className="muted small">Логотипы встают в нижнюю полосу постера. Нажмите на логотип, чтобы добавить или убрать.</p>
      <div className="mlogos">
        {logos.map((a) => (
          <div key={a.id} className={"mlogo" + (d.sponsors.includes(a.data_url) ? " on" : "")}>
            <button onClick={() => toggle(a.data_url)} title={a.name}><img src={a.data_url} alt={a.name} /></button>
            <button className="x" aria-label="Удалить из библиотеки" onClick={() => {
              if (!confirm(`Удалить логотип «${a.name}» из библиотеки?`)) return;
              mapi.deleteAsset(a.id).then(() => (setAssets((assets ?? []).filter((x) => x.id !== a.id)), set({ sponsors: d.sponsors.filter((x) => x !== a.data_url) })), (x) => say(errText(x), true));
            }}>×</button>
          </div>
        ))}
        {d.sponsors.filter((u) => !logos.some((a) => a.data_url === u)).map((u) => (
          <div key={u.slice(-40)} className="mlogo on"><button onClick={() => toggle(u)}><img src={u} alt="" /></button></div>
        ))}
      </div>
      <label className="btn sm file">
        Загрузить логотип…
        <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          mapi.shrink(f, "logo").then(async (v) => {
            set({ sponsors: [...d.sponsors, v].slice(0, 6) });
            if (noSql) return say("Логотип добавлен в постер. Чтобы сохранить его в библиотеку, выполните девятый SQL-файл.");
            const row = await mapi.addAsset("sponsor", f.name.replace(/\.\w+$/, "").slice(0, 80), v);
            setAssets([row, ...(assets ?? [])]);
            say("Логотип сохранён в библиотеку.");
          }).catch((x) => say(errText(x), true));
        }} />
      </label>
    </section>
  );
}

// ───────── свои шаблоны ─────────
function Saved({ d, setD, say, templates, setTemplates, noSql }: { d: Design; setD: (d: Design) => void; say: Say; templates: mapi.TemplateRow[] | null; setTemplates: (t: mapi.TemplateRow[]) => void; noSql: boolean }) {
  const mine = (templates ?? []).filter((t) => t.kind === d.kind);
  const [name, setName] = useState("");
  return (
    <section className="card">
      <h3>Мои шаблоны</h3>
      {noSql && <p className="muted small">Чтобы сохранять шаблоны, выполните девятый SQL-файл (20261222000100_stage8_media.sql).</p>}
      {mine.length === 0 && !noSql && <p className="muted small">Для этого типа сохранённых шаблонов пока нет.</p>}
      <ul className="mtpl">
        {mine.map((t) => (
          <li key={t.id}>
            <button className="grow" onClick={() => (setD({ ...d, ...t.data, kind: d.kind, src: d.src }), say(`Шаблон «${t.name}» применён.`))}>
              <b>{t.name}</b>
              <small>{STYLE_NAME[t.style]} · {FORMATS[t.format].name}</small>
            </button>
            <button className="btn ghost sm" aria-label="Удалить шаблон" onClick={() => {
              if (!confirm(`Удалить шаблон «${t.name}»?`)) return;
              mapi.deleteTemplate(t.id).then(() => setTemplates((templates ?? []).filter((x) => x.id !== t.id)), (x) => say(errText(x), true));
            }}>Удалить</button>
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        mapi.saveTemplate(name.trim(), d).then((row) => (setTemplates([row, ...(templates ?? [])]), setName(""), say("Шаблон сохранён.")), (x) => say(errText(x), true));
      }}>
        <input className="grow" placeholder="Название шаблона" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} disabled={noSql} />
        <button className="btn sm" disabled={noSql || !name.trim()}>Сохранить</button>
      </form>
    </section>
  );
}

// ───────── сцена: предпросмотр, перетаскивание, правка слоя, экспорт ─────────
function Stage({ d, data, built, fontsOk, setOv, set, say }: { d: Design; data: Data | null; built: Built | null; fontsOk: boolean; setOv: (id: string, p: Partial<Ov> | null) => void; set: (p: Partial<Design>) => void; say: Say }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [rep, setRep] = useState<Report | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ id: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const f = FORMATS[d.format];
  const els = useMemo(() => (built ? allEls(built, d) : []), [built, d]);

  useEffect(() => {
    if (!built || built.blocked || !fontsOk) return;
    let live = true;
    void preload(srcsOf(els, d)).then(() => {
      const c = ref.current;
      if (!live || !c) return;
      requestAnimationFrame(() => {
        if (!live) return;
        const r = render(c.getContext("2d")!, f.w, f.h, els, d);
        setRep(r);
        // служебные отметки для автопроверки: какой постер нарисован и всё ли поместилось
        c.dataset.key = [d.kind, d.style, d.format, d.lang].join("/");
        c.dataset.overflow = String(r.texts.filter((t) => t.overflow).length);
        c.dataset.outside = String([...r.layers.values()].filter((b) => b.x < -2 || b.y < -2 || b.x + b.w > f.w + 2 || b.y + b.h > f.h + 2).length);
        c.dataset.texts = String(r.texts.length);
        c.dataset.images = String(r.images.length);
        c.dataset.maxup = String(Math.max(0, ...r.images.filter((i) => !i.id.startsWith("bg")).map((i) => i.scale)).toFixed(2));
      });
    });
    return () => void (live = false);
  }, [els, d, built, fontsOk, f]);

  useEffect(() => setSel(null), [d.kind]);

  const toPoster = (e: RPE) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * f.w, y: ((e.clientY - r.top) / r.height) * f.h };
  };
  const down = (e: RPE<HTMLCanvasElement>) => {
    if (!rep) return;
    const p = toPoster(e);
    const hit = [...rep.layers.entries()].reverse().find(([, b]) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (!hit) return setSel(null);
    setSel(hit[0]);
    const o = d.ov[hit[0]] ?? {};
    drag.current = { id: hit[0], x: p.x, y: p.y, dx: o.dx ?? 0, dy: o.dy ?? 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: RPE<HTMLCanvasElement>) => {
    const g = drag.current;
    if (!g) return;
    const p = toPoster(e);
    setOv(g.id, { dx: g.dx + (p.x - g.x) / f.w, dy: g.dy + (p.y - g.y) / f.h });
  };
  const up = () => void (drag.current = null);

  const exportPng = async () => {
    if (!built || built.blocked) return;
    setBusy(true);
    try {
      await loadFonts();
      await preload(srcsOf(els, d));
      const c = document.createElement("canvas");
      c.width = f.w;
      c.height = f.h;
      render(c.getContext("2d")!, f.w, f.h, els, d);
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
      if (!blob) throw new Error("Браузер не смог создать PNG.");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `kaisar-${d.kind}-${d.style}-${d.format}-${d.lang}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      say(`PNG ${f.w}×${f.h} сохранён.`);
    } catch (x) {
      say(errText(x), true);
    } finally {
      setBusy(false);
    }
  };

  const box = sel && rep?.layers.get(sel);
  const outside = rep ? [...rep.layers.entries()].filter(([, b]) => b.x < -2 || b.y < -2 || b.x + b.w > f.w + 2 || b.y + b.h > f.h + 2).map(([id]) => id) : [];
  const overflow = rep?.texts.filter((t) => t.overflow) ?? [];
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const layer = built?.layers.find((l) => l.id === sel);
  const sticker = built?.slots.sticker;

  return (
    <section className="mstage">
      <div className="row between mtools">
        <div className="row">
          <button className="btn red" disabled={!built || !!built.blocked || busy || !fontsOk} onClick={() => void exportPng()}>{busy ? "Готовлю PNG…" : `Скачать PNG ${f.w}×${f.h}`}</button>
          {(d.kind === "poll" || d.kind === "motm") && data?.pollLink && <button className="btn" onClick={() => void copy(data.pollLink!, say)}>Скопировать ссылку для Story</button>}
        </div>
        {Object.keys(d.ov).length > 0 && <button className="btn ghost sm" onClick={() => (set({ ov: {} }), setSel(null))}>Сбросить правки</button>}
      </div>
      {!data || !built ? (
        <p className="muted center">Готовлю постер…</p>
      ) : built.blocked ? (
        <div className="card mblocked"><b>Постер нельзя собрать без данных.</b><p>{built.blocked}</p></div>
      ) : (
        <>
          <div className="mcanvas" style={{ aspectRatio: `${f.w} / ${f.h}`, maxWidth: f.w > f.h ? "100%" : `min(100%, calc(78vh * ${f.w / f.h}))` }}>
            <canvas ref={ref} width={f.w} height={f.h} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              onWheel={(e) => { if (sel) setOv(sel, { s: Math.min(3, Math.max(0.3, (d.ov[sel]?.s ?? 1) * (e.deltaY < 0 ? 1.05 : 0.95))) }); }} />
            {box && <div className="msel" style={{ left: pct(box.x, f.w), top: pct(box.y, f.h), width: pct(box.w, f.w), height: pct(box.h, f.h) }} />}
            {sticker && (
              <div className="msticker" style={{ left: pct(sticker.x, f.w), top: pct(sticker.y, f.h), width: pct(sticker.w, f.w), height: pct(sticker.h, f.h) }}>
                Место для стикера «Ссылка» (в PNG не попадает)
              </div>
            )}
          </div>
          {(built.missing.length > 0 || outside.length > 0 || overflow.length > 0) && (
            <ul className="mwarn">
              {built.missing.map((m) => <li key={m}>{m}</li>)}
              {outside.length > 0 && <li>Элемент выходит за край постера: {outside.map((id) => built.layers.find((l) => l.id === id)?.label ?? id).join(", ")}.</li>}
              {overflow.length > 0 && <li>Текст не помещается даже мелким шрифтом — сократите его.</li>}
            </ul>
          )}
          <LayerPanel built={built} els={els} d={d} sel={sel} setSel={setSel} setOv={setOv} say={say} label={layer?.label} />
        </>
      )}
    </section>
  );
}

function LayerPanel({ built, els, d, sel, setSel, setOv, say, label }: { built: Built; els: El[]; d: Design; sel: string | null; setSel: (s: string | null) => void; setOv: (id: string, p: Partial<Ov> | null) => void; say: Say; label?: string }) {
  const texts = els.filter((e) => e.t === "text" && e.layer === sel && e.label) as Extract<El, { t: "text" }>[];
  const photos = els.filter((e) => e.t === "image" && e.layer === sel && e.photo) as Extract<El, { t: "image" }>[];
  const o = (sel && d.ov[sel]) || {};
  return (
    <div className="card mlayer">
      <div className="mlayers">
        {built.layers.map((l) => (
          <button key={l.id} className={"chip" + (sel === l.id ? " on" : "") + (d.ov[l.id]?.hidden ? " off" : "")} onClick={() => setSel(l.id)}>{l.label}</button>
        ))}
      </div>
      {!sel ? (
        <p className="muted small">Нажмите на элемент постера или выберите его в списке. Перетаскивайте мышью или пальцем, колесо мыши — масштаб.</p>
      ) : (
        <>
          <h3>{label ?? sel}</h3>
          <label>
            Размер: {Math.round((o.s ?? 1) * 100)}%
            <input type="range" min={0.3} max={3} step={0.01} value={o.s ?? 1} onChange={(e) => setOv(sel, { s: Number(e.target.value) })} />
          </label>
          <div className="row">
            <button className="btn ghost sm" onClick={() => setOv(sel, { hidden: !o.hidden })}>{o.hidden ? "Показать" : "Скрыть"}</button>
            <button className="btn ghost sm" onClick={() => setOv(sel, { dx: 0, dy: 0, s: 1 })}>На место</button>
          </div>
          {texts.map((t) => (
            <div key={t.id} className="mtext">
              <label>
                {t.label}
                <textarea rows={Math.min(4, (d.ov[t.id]?.text ?? t.text).split("\n").length)} value={d.ov[t.id]?.text ?? t.text} onChange={(e) => setOv(t.id, { text: e.target.value })} />
              </label>
              <div className="row">
                <input type="color" aria-label="Цвет текста" value={d.ov[t.id]?.color ?? (typeof t.color === "string" && t.color.startsWith("#") ? t.color : "#ffffff")} onChange={(e) => setOv(t.id, { color: e.target.value })} />
                {(d.ov[t.id]?.text !== undefined || d.ov[t.id]?.color) && <button className="btn ghost sm" onClick={() => setOv(t.id, null)}>Вернуть из базы</button>}
              </div>
            </div>
          ))}
          {photos.map((p) => (
            <div key={p.id} className="row">
              <label className="btn sm file">
                Заменить фото…
                <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) mapi.shrink(f, "photo").then((v) => setOv(p.id, { src: v }), (x) => say(errText(x), true));
                }} />
              </label>
              {d.ov[p.id]?.src && <button className="btn ghost sm" onClick={() => setOv(p.id, { src: undefined })}>Вернуть фото из состава</button>}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
