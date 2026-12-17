// Шаблоны постеров: 10 типов × 3 стиля (минимализм, динамичный, кинематограф), каждый подстраивается под 4 формата.
// Координаты — в пикселях итогового файла. Короткая сторона любого формата = 1080 px.
import { L, dateDM, dayNum, head, monShort, weekday } from "./i18n";
import type { Data, MPlayer, MTeam } from "./data";
import type { Box, Built, Design, El, ImageEl, Lang, Layer, Pal, RectEl, Style, TextEl } from "./types";
import { FORMATS } from "./types";

interface Ctx {
  W: number;
  H: number;
  land: boolean;
  story: boolean;
  sq: boolean;
  style: Style;
  lang: Lang;
  p: Pal;
  d: Data;
  brand: string | null;
  sponsors: boolean;
  m: number;
}

type Omit2<T> = T extends unknown ? Omit<T, "id"> & { id?: string } : never;
class B {
  els: El[] = [];
  layers: Layer[] = [];
  private n = 0;
  cur?: string;
  add(el: Omit2<El>): El {
    const e = { ...el, id: el.id ?? `e${++this.n}` } as El;
    if (!e.layer && this.cur) e.layer = this.cur;
    this.els.push(e);
    return e;
  }
  /** Украшение без слоя: не выбирается мышью и не считается «за краем». */
  deco(el: Omit2<El>): El {
    const e = { ...el, id: el.id ?? `e${++this.n}` } as El;
    this.els.push(e);
    return e;
  }
  group(id: string, label: string, fn: () => void) {
    if (!this.layers.some((l) => l.id === id)) this.layers.push({ id, label });
    const prev = this.cur;
    this.cur = id;
    fn();
    this.cur = prev;
  }
  /** Текст с отдельным слоем (если не внутри группы) — его можно двигать и править. */
  text(id: string, label: string, t: Omit<TextEl, "t" | "id" | "label">) {
    if (!this.cur && !this.layers.some((l) => l.id === id)) this.layers.push({ id, label });
    return this.add({ t: "text", id, label, layer: this.cur ?? id, ...t });
  }
  photo(id: string, label: string, t: Omit<ImageEl, "t" | "id" | "label" | "fit"> & { fit?: ImageEl["fit"] }) {
    if (!this.cur && !this.layers.some((l) => l.id === id)) this.layers.push({ id, label });
    return this.add({ t: "image", fit: "contain", ay: 1, maxUp: 2.2, photo: true, id, label, layer: this.cur ?? id, ...t });
  }
}

const bx = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
};
const tname = (t: MTeam | undefined, lang: Lang) => (t ? t.name[lang] || t.name.ru : "");
const pfirst = (p: MPlayer, lang: Lang) => p.first[lang] || p.first.ru;
const plast = (p: MPlayer, lang: Lang) => p.last[lang] || p.last.ru || p.full;

// ═════════════ рамка: фон, шапка, место для спонсоров ═════════════

function frame(b: B, c: Ctx, label: string) {
  const { W, H, p, m } = c;
  b.add({ t: "rect", id: "bg", x: 0, y: 0, w: W, h: H, fill: p.dark });
  const top = c.story ? 200 : m;
  if (c.style === "minimal") {
    b.add({ t: "rect", x: 0, y: 0, w: W, h: H, fill: { lin: [0, 0, 0, H], stops: [[0, alpha("#ffffff", 0.035)], [1, alpha("#ffffff", 0)]] } });
    b.add({ t: "rect", x: m, y: top + 110, w: W - 2 * m, h: 2, fill: alpha(p.light, 0.12) });
    b.add({ t: "rect", x: m, y: top + 110, w: 120, h: 2, fill: p.red });
  } else if (c.style === "dynamic") {
    // красный клин по диагонали + полосы, растровые точки и линии скорости
    const k = c.land ? 0.42 : 0.55;
    b.add({ t: "poly", pts: [[W * (c.land ? 0.5 : 0.35), 0], [W, 0], [W, H], [W * (c.land ? 0.18 : 0), H], [W * (c.land ? 0.18 : 0), H * (c.land ? 1 : 0.62)]], fill: { lin: [0, 0, W, H], stops: [[0, p.red], [1, shade(p.red, 0.55)]] } });
    b.add({ t: "poly", pts: [[W * (c.land ? 0.44 : 0.22), 0], [W * (c.land ? 0.52 : 0.38), 0], [W * (c.land ? 0.2 : 0), H * (c.land ? 1 : 0.68)], [W * (c.land ? 0.12 : 0), H * (c.land ? 1 : 0.58)]], fill: alpha(p.light, 0.9), opacity: 0.08 });
    b.add({ t: "fx", fx: "stripes", x: W * (1 - k), y: 0, w: W * k, h: H, color: alpha("#000000", 0.18), size: 26, angle: -28, amount: 0.3 });
    b.add({ t: "fx", fx: "halftone", x: 0, y: H * 0.7, w: W * 0.6, h: H * 0.3, color: alpha(p.light, 0.16), size: 20, angle: 135 });
    b.add({ t: "fx", fx: "lines", x: 0, y: 0, w: W, h: H, color: alpha(p.light, 0.07), angle: -28, amount: 18, size: 4, seed: 11 });
  } else {
    b.add({ t: "rect", x: 0, y: 0, w: W, h: H, fill: { rad: [W * 0.5, H * (c.land ? 0.55 : 0.5), 0, Math.max(W, H) * 0.65], stops: [[0, alpha(p.red, 0.55)], [0.45, alpha(shade(p.red, 0.45), 0.35)], [1, alpha("#000000", 0)]] } });
    b.add({ t: "rect", x: 0, y: 0, w: W, h: H, fill: { rad: [W * 0.5, -H * 0.1, 0, H * 0.7], stops: [[0, alpha(p.gold, 0.16)], [1, alpha(p.gold, 0)]] } });
  }
  header(b, c, label, top);
}

function header(b: B, c: Ctx, label: string, top: number) {
  const { W, p, m, lang } = c;
  b.group("header", "Шапка (логотип клуба)", () => {
    if (c.style === "cinematic") {
      if (c.brand) b.add({ t: "image", x: W / 2 - 44, y: top, w: 88, h: 88, src: c.brand, fit: "contain" });
      b.text("h.club", "Название клуба", { x: m, y: top + 96, w: W - 2 * m, h: 30, text: L.club[lang], font: "sans", weight: 600, size: 20, ls: 0.42, color: alpha(p.light, 0.75), align: "center" });
      b.add({ t: "rect", x: W / 2 - 60, y: top + 134, w: 120, h: 1.5, fill: alpha(p.gold, 0.8) });
    } else {
      if (c.brand) b.add({ t: "image", x: m, y: top, w: 92, h: 92, src: c.brand, fit: "contain", ax: 0 });
      b.text("h.club", "Название клуба", {
        x: m + 108, y: top + 16, w: W / 2 - m - 60, h: 60, text: L.club[lang],
        font: c.style === "dynamic" ? "display" : "sans", weight: c.style === "dynamic" ? 700 : 700, size: c.style === "dynamic" ? 38 : 26,
        ls: c.style === "dynamic" ? 0.02 : 0.12, skew: c.style === "dynamic" ? 10 : 0, color: p.light, valign: "middle",
      });
      if (label)
        b.text("h.label", "Подпись справа", {
          x: W / 2, y: top + 16, w: W / 2 - m, h: 60, text: label, font: "sans", weight: 600, size: 22, ls: 0.2, upper: true,
          color: c.style === "dynamic" ? p.light : alpha(p.light, 0.55), align: "right", valign: "middle", lines: 2, lh: 1.15,
        });
    }
  });
}

/** Сверху вниз: где начинается и заканчивается содержимое. */
function area(c: Ctx) {
  const top = (c.story ? 200 : c.m) + (c.style === "cinematic" ? 160 : 140);
  const bottomEdge = c.story ? c.H - 290 : c.H - c.m;
  const sponsor = c.sponsors ? bx(c.m, bottomEdge - 74, c.W - 2 * c.m, 74) : undefined;
  return { y0: top, y1: sponsor ? sponsor.y - 34 : bottomEdge, sponsor };
}

function finish(b: B, c: Ctx) {
  const { W, H } = c;
  if (c.style === "cinematic") {
    b.add({ t: "fx", fx: "vignette", x: 0, y: 0, w: W, h: H, amount: 0.8 });
    b.add({ t: "fx", fx: "grain", x: 0, y: 0, w: W, h: H, amount: 0.12, blend: "overlay" });
  } else if (c.style === "dynamic") {
    b.add({ t: "fx", fx: "grain", x: 0, y: 0, w: W, h: H, amount: 0.06, blend: "overlay" });
  }
}

// ═════════════ строительные блоки ═════════════

function title(b: B, c: Ctx, r: Box, h: string, sub: string, align: "left" | "center" = "left", size?: number) {
  const { p } = c;
  const big = size ?? (c.land ? 150 : c.sq ? 140 : 168);
  if (c.style === "minimal") {
    if (sub) b.text("t.sub", "Подзаголовок", { x: r.x, y: r.y, w: r.w, h: 34, text: sub, font: "sans", weight: 600, size: 24, ls: 0.24, upper: true, color: p.red, align });
    b.text("t.head", "Заголовок", { x: r.x, y: r.y + (sub ? 44 : 0), w: r.w, h: r.h - (sub ? 44 : 0), text: h, font: "display", weight: 500, size: big, upper: true, color: p.light, align, valign: "top", lines: 2, lh: 1.1, ls: 0.01 });
  } else if (c.style === "dynamic") {
    b.text("t.ghost", "Фоновая надпись", { x: r.x - 20, y: r.y - 30, w: r.w + 40, h: r.h + 40, text: h, font: "display", weight: 700, size: big * 1.35, upper: true, color: "transparent", stroke: { color: alpha(p.light, 0.16), width: 2 }, align, valign: "top", skew: 12, lines: 1 });
    b.text("t.head", "Заголовок", { x: r.x, y: r.y, w: r.w, h: r.h - (sub ? 64 : 0), text: h, font: "display", weight: 700, size: big, upper: true, color: p.light, align, valign: "top", skew: 12, lines: 2, lh: 1.1, shadow: { color: alpha("#000000", 0.45), blur: 0, x: 8, y: 8 } });
    if (sub) {
      b.group("t.subg", "Подзаголовок", () => {
        const w = Math.min(r.w, 40 + sub.length * 17);
        const x = align === "center" ? r.x + (r.w - w) / 2 : r.x + 6;
        b.add({ t: "rect", x, y: r.y + r.h - 54, w, h: 50, fill: p.dark, skew: 12 });
        b.text("t.sub", "Подзаголовок", { x: x + 14, y: r.y + r.h - 50, w: w - 28, h: 42, text: sub, font: "display", weight: 600, size: 30, ls: 0.06, upper: true, color: p.light, align: "center", skew: 12 });
      });
    }
  } else {
    if (sub) b.text("t.sub", "Подзаголовок", { x: r.x, y: r.y, w: r.w, h: 30, text: sub, font: "sans", weight: 600, size: 21, ls: 0.45, upper: true, color: p.gold, align });
    b.text("t.head", "Заголовок", {
      x: r.x, y: r.y + (sub ? 42 : 0), w: r.w, h: r.h - (sub ? 42 : 0), text: h, font: "serif", weight: 700, size: big * 0.92, upper: true, ls: 0.04,
      color: { lin: [0, r.y, 0, r.y + r.h], stops: [[0, "#ffffff"], [1, "#e8d6ad"]] }, align, valign: "top", lines: 2, lh: 1.1, shadow: { color: alpha("#000000", 0.6), blur: 30 },
    });
  }
}

/** Эмблема команды: оригинальный логотип (без изменений) или монограмма, если логотипа нет. */
function badge(b: B, c: Ctx, r: Box, t: MTeam | undefined, glow = true) {
  if (!t) return;
  if (c.style === "cinematic" && glow) b.deco({ t: "rect", x: r.x - r.w * 0.4, y: r.y - r.h * 0.4, w: r.w * 1.8, h: r.h * 1.8, fill: { rad: [r.x + r.w / 2, r.y + r.h / 2, 0, r.w * 0.9], stops: [[0, alpha(t.home ? c.p.red : t.color, 0.35)], [1, alpha(t.color, 0)]] } });
  if (t.logo) b.add({ t: "image", x: r.x, y: r.y, w: r.w, h: r.h, src: t.logo, fit: "contain", shadow: c.style === "dynamic" && glow ? { color: alpha("#000000", 0.5), blur: 24, y: 10 } : undefined });
  else {
    const s = Math.min(r.w, r.h);
    b.add({ t: "rect", x: r.x + (r.w - s) / 2, y: r.y + (r.h - s) / 2, w: s, h: s, r: s / 2, fill: t.color, stroke: { color: alpha("#ffffff", 0.3), width: 3 } });
    b.add({ t: "text", x: r.x, y: r.y + r.h * 0.3, w: r.w, h: r.h * 0.4, text: t.short, font: "display", weight: 600, size: s * 0.34, color: t.ink, align: "center" });
  }
}

function teamName(b: B, c: Ctx, id: string, r: Box, t: MTeam | undefined, align: "left" | "center" | "right" = "center", size = 40) {
  if (!t) return;
  const st = c.style;
  b.text(id, id.endsWith("home") ? "Хозяева" : "Гости", {
    x: r.x, y: r.y, w: r.w, h: r.h, text: tname(t, c.lang), upper: true, align, lines: 2, lh: 1.02,
    font: st === "cinematic" ? "sans" : "display", weight: st === "cinematic" ? 700 : st === "dynamic" ? 700 : 500,
    size: st === "cinematic" ? size * 0.62 : size, ls: st === "cinematic" ? 0.22 : 0.02, skew: st === "dynamic" ? 10 : 0,
    color: c.p.light, valign: "top",
  });
}

/** Большие цифры счёта / время / VS по центру. */
function centerMark(b: B, c: Ctx, r: Box, txt: string, kind: "score" | "time" | "vs") {
  const { p } = c;
  if (c.style === "minimal")
    b.text("score", kind === "score" ? "Счёт" : kind === "time" ? "Время" : "VS", { x: r.x, y: r.y, w: r.w, h: r.h, text: txt, font: "display", weight: kind === "vs" ? 400 : 300, size: kind === "vs" ? r.h * 0.45 : r.h, color: kind === "vs" ? alpha(p.light, 0.5) : p.light, align: "center", ls: 0.02 });
  else if (c.style === "dynamic")
    b.text("score", kind === "score" ? "Счёт" : kind === "time" ? "Время" : "VS", {
      x: r.x, y: r.y, w: r.w, h: r.h, text: txt, font: "display", weight: 700, size: kind === "vs" ? r.h * 0.6 : r.h, align: "center", skew: 10,
      color: kind === "vs" ? "transparent" : p.light, stroke: kind === "vs" ? { color: p.light, width: 4 } : undefined, shadow: kind === "vs" ? undefined : { color: alpha("#000000", 0.5), blur: 0, x: 10, y: 10 },
    });
  else
    b.text("score", kind === "score" ? "Счёт" : kind === "time" ? "Время" : "VS", {
      x: r.x, y: r.y, w: r.w, h: r.h, text: txt, font: kind === "score" ? "display" : "serif", weight: kind === "score" ? 300 : 700, italic: kind === "vs", size: kind === "vs" ? r.h * 0.5 : r.h, align: "center",
      color: kind === "vs" ? p.gold : { lin: [0, r.y, 0, r.y + r.h], stops: [[0, "#ffffff"], [1, "#d9c08a"]] }, shadow: { color: alpha(p.red, 0.6), blur: 50 },
    });
}

function infoLines(b: B, c: Ctx, r: Box, lines: string[], align: "left" | "center" | "right" = "center", id = "info") {
  const rows = lines.filter(Boolean);
  if (!rows.length) return;
  b.group(id, "Дата и место", () => {
    const lh = r.h / rows.length;
    rows.forEach((s, i) =>
      b.add({
        t: "text", id: `${id}.${i}`, label: i === 0 ? "Строка 1" : `Строка ${i + 1}`, x: r.x, y: r.y + i * lh, w: r.w, h: lh * 0.92, text: s, align, upper: c.style !== "cinematic" || i > 0,
        font: c.style === "dynamic" && i === 0 ? "display" : "sans", weight: i === 0 ? 700 : 600,
        size: Math.min(lh * 0.62, i === 0 ? 40 : 28), ls: c.style === "cinematic" ? 0.3 : c.style === "minimal" ? 0.14 : 0.04,
        color: i === 0 ? c.p.light : c.style === "cinematic" ? alpha(c.p.light, 0.7) : alpha(c.p.light, 0.62), skew: c.style === "dynamic" ? 10 : 0,
      }),
    );
  });
}

/** Фото игрока + декоративный номер за ним. Фото не меняется: только масштаб с сохранением пропорций. */
function hero(b: B, c: Ctx, r: Box, p: MPlayer | null | undefined, fallback?: MTeam) {
  const { p: pal } = c;
  if (p?.no && c.style !== "minimal")
    b.text("hero.no", "Номер за фото", {
      x: r.x - r.w * 0.1, y: r.y, w: r.w * 1.2, h: r.h * 0.62, text: String(p.no), font: c.style === "cinematic" ? "serif" : "display", weight: 700, size: r.h * 0.6, align: "center",
      color: c.style === "dynamic" ? "transparent" : alpha(pal.gold, 0.12), stroke: c.style === "dynamic" ? { color: alpha(pal.light, 0.35), width: 3 } : undefined, skew: c.style === "dynamic" ? 10 : 0,
    });
  if (c.style === "cinematic") {
    // свечение за игроком: квадрат целиком вмещает круг градиента — без видимых краёв
    const R = r.w * 0.75, cx = r.x + r.w / 2, cy = r.y + r.h * 0.45;
    b.deco({ t: "rect", x: cx - R, y: cy - R, w: 2 * R, h: 2 * R, fill: { rad: [cx, cy, 0, R], stops: [[0, alpha(pal.red, 0.5)], [1, alpha(pal.red, 0)]] } });
  }
  if (p?.photo)
    b.photo("hero", "Фото игрока", {
      x: r.x, y: r.y, w: r.w, h: r.h, src: p.photo, ax: 0.5,
      fade: c.style === "cinematic" ? { bottom: 0.38 } : c.style === "minimal" ? { bottom: 0.3 } : undefined,
      shadow: c.style === "dynamic" ? { color: alpha("#000000", 0.55), blur: 40, x: 16, y: 10 } : undefined,
    });
  else if (fallback) b.group("hero", "Логотип", () => badge(b, c, bx(r.x + r.w * 0.15, r.y + r.h * 0.2, r.w * 0.7, r.w * 0.7), fallback));
}

function namePlate(b: B, c: Ctx, r: Box, first: string, last: string, extra: string, align: "left" | "center" = "left") {
  const { p } = c;
  // тёмная подложка под именем, чтобы текст читался поверх фото
  if (c.style !== "dynamic" && !c.land) b.deco({ t: "rect", x: 0, y: r.y - r.h * 0.7, w: c.W, h: r.h * 1.7, fill: { lin: [0, r.y - r.h * 0.7, 0, r.y + r.h], stops: [[0, alpha(p.dark, 0)], [0.55, alpha(p.dark, 0.78)], [1, alpha(p.dark, 0.92)]] } });
  b.group("name", "Имя игрока", () => {
    if (c.style === "dynamic") {
      b.add({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.h, fill: p.dark, skew: 10, opacity: 0.92 });
      b.add({ t: "rect", x: r.x, y: r.y, w: 14, h: r.h, fill: p.red, skew: 10 });
    }
    const pad = c.style === "dynamic" ? 36 : 0;
    const ih = r.h - (c.style === "dynamic" ? 24 : 0);
    const y = r.y + (c.style === "dynamic" ? 12 : 0);
    const f1 = extra ? 0.22 : 0.3, f2 = extra ? 0.5 : 0.7;
    b.add({ t: "text", id: "name.first", label: "Имя", x: r.x + pad, y, w: r.w - pad * 2, h: ih * f1, text: first, font: c.style === "cinematic" ? "serif" : "sans", weight: c.style === "cinematic" ? 600 : 600, italic: c.style === "cinematic", size: ih * f1 * 0.85, color: alpha(p.light, 0.85), align, skew: c.style === "dynamic" ? 10 : 0 });
    b.add({ t: "text", id: "name.last", label: "Фамилия", x: r.x + pad, y: y + ih * f1, w: r.w - pad * 2, h: ih * f2, text: last, upper: true, font: "display", weight: c.style === "minimal" ? 500 : 700, size: ih * f2 * 0.95, color: p.light, align, skew: c.style === "dynamic" ? 10 : 0, ls: c.style === "cinematic" ? 0.04 : 0.01 });
    if (extra)
      b.add({ t: "text", id: "name.extra", label: "Подпись", x: r.x + pad, y: y + ih * (f1 + f2), w: r.w - pad * 2, h: ih * (1 - f1 - f2), text: extra, upper: true, font: "sans", weight: 700, size: ih * 0.2, ls: 0.18, color: c.style === "cinematic" ? p.gold : c.style === "dynamic" ? p.light : p.red, align, skew: c.style === "dynamic" ? 10 : 0 });
  });
}

/** Строка «Кайсар [лого] 2 : 1 [лого] Тобыл» для постеров про игрока. */
function matchStrip(b: B, c: Ctx, r: Box, score?: [number, number]) {
  const { d } = c;
  if (!d.homeT || !d.awayT) return;
  b.group("strip", "Матч", () => {
    if (c.style !== "minimal") b.add({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.h, r: c.style === "cinematic" ? r.h / 2 : 0, fill: alpha("#000000", 0.45), stroke: c.style === "cinematic" ? { color: alpha(c.p.gold, 0.5), width: 1.5 } : undefined, skew: c.style === "dynamic" ? 10 : 0 });
    else b.add({ t: "rect", x: r.x, y: r.y, w: r.w, h: 1.5, fill: alpha(c.p.light, 0.2) });
    const lg = r.h * 0.66, mid = r.x + r.w / 2, sw = score ? r.h * 1.8 : r.h * 1.2;
    badge(b, c, bx(mid - sw / 2 - lg - 14, r.y + (r.h - lg) / 2, lg, lg), d.homeT, false);
    badge(b, c, bx(mid + sw / 2 + 14, r.y + (r.h - lg) / 2, lg, lg), d.awayT, false);
    b.add({ t: "text", id: "strip.score", label: "Счёт", x: mid - sw / 2, y: r.y + r.h * 0.18, w: sw, h: r.h * 0.64, text: score ? `${score[0]} : ${score[1]}` : "VS", font: "display", weight: 600, size: r.h * 0.6, color: c.p.light, align: "center" });
    const nw = mid - sw / 2 - lg - 34 - (r.x + 24);
    b.add({ t: "text", id: "strip.home", label: "Хозяева", x: r.x + 24, y: r.y + r.h * 0.25, w: nw, h: r.h * 0.5, text: tname(d.homeT, c.lang), upper: true, font: "sans", weight: 700, size: r.h * 0.3, ls: 0.06, color: c.p.light, align: "right" });
    b.add({ t: "text", id: "strip.away", label: "Гости", x: mid + sw / 2 + lg + 34, y: r.y + r.h * 0.25, w: nw, h: r.h * 0.5, text: tname(d.awayT, c.lang), upper: true, font: "sans", weight: 700, size: r.h * 0.3, ls: 0.06, color: c.p.light, align: "left" });
  });
}

const compLine = (d: Data) => [d.tournament, d.round].filter(Boolean).join(" · ");

// ═════════════ типы постеров ═════════════

/** Две эмблемы с названиями и знак по центру (VS / время / счёт). */
function versus(b: B, c: Ctx, r: Box, mid: string, kind: "score" | "time" | "vs") {
  const { d } = c;
  const lg = Math.min(r.h * (c.land ? 0.62 : 0.68), r.w * (c.land ? 0.27 : 0.3));
  const midW = r.w - 2 * lg - 40;
  const ly = r.y + (c.style === "dynamic" ? 0 : 10);
  b.group("teams", "Эмблемы и названия", () => {
    badge(b, c, bx(r.x, ly, lg, lg), d.homeT);
    badge(b, c, bx(r.x + r.w - lg, ly, lg, lg), d.awayT);
    const nh = r.h - lg - 40;
    teamName(b, c, "name.home", bx(r.x - 20, ly + lg + 26, lg + 40, nh), d.homeT, "center", Math.min(46, nh * 0.45));
    teamName(b, c, "name.away", bx(r.x + r.w - lg - 20, ly + lg + 26, lg + 40, nh), d.awayT, "center", Math.min(46, nh * 0.45));
  });
  const mh = kind === "score" ? lg * 0.9 : kind === "time" ? lg * 0.55 : lg * 0.7;
  centerMark(b, c, bx(r.x + lg + 20, ly + (lg - mh) / 2, midW, mh), mid, kind);
}

function matchday(b: B, c: Ctx, y0: number, y1: number) {
  const { W, m, d, lang, land } = c;
  const sub = compLine(d) || L.matchday[lang];
  const date = `${d.weekday}, ${d.date}`;
  if (land) {
    const lw = W * 0.4;
    title(b, c, bx(m, y0 + 20, lw, 330), head("matchday", lang), sub);
    infoLines(b, c, bx(m, y1 - 220, lw, 200), [d.time ?? "", date, d.venue ?? ""], "left");
    versus(b, c, bx(W * 0.47, y0 + 60, W * 0.53 - m, y1 - y0 - 120), "VS", "vs");
    return;
  }
  const th = c.sq ? 230 : c.story ? 380 : 330;
  const infoH = d.venue ? (c.sq ? 130 : 160) : c.sq ? 70 : 90;
  const lg = (W - 2 * m) * (c.sq ? 0.24 : 0.3);
  const vh = lg + 150;
  const free = Math.max(0, y1 - y0 - th - vh - infoH - 60);
  const gapA = free * (c.story ? 0.45 : 0.5);
  title(b, c, bx(m, y0 + 10, W - 2 * m, th), head("matchday", lang), sub, c.style === "minimal" ? "left" : "center");
  versus(b, c, bx(m, y0 + th + 30 + gapA, W - 2 * m, vh), d.time ?? "", "time");
  infoLines(b, c, bx(m, y0 + th + 60 + gapA + vh, W - 2 * m, infoH), [date, d.venue ?? ""], c.style === "minimal" ? "left" : "center");
}

function scoreboard(b: B, c: Ctx, y0: number, y1: number, kind: "halftime" | "fulltime") {
  const { W, m, d, lang, land } = c;
  const s = d.score!;
  const sub = kind === "halftime" ? L.halftime[lang] : d.pens ? `${L.fulltime[lang]} · ${d.pens[0]}:${d.pens[1]} (pen.)` : L.fulltime[lang];
  const scorers = d.scorers ?? [];
  const list = (side: "home" | "away") => scorers.filter((x) => x.side === side).map((x) => `${x.name} ${x.minute}${x.note ? ` (${x.note})` : ""}`).join("\n");
  const scorerBlock = (r: Box) => {
    if (!scorers.length) return;
    b.group("scorers", "Авторы голов", () => {
      const n = Math.max(1, ...(["home", "away"] as const).map((sd) => scorers.filter((x) => x.side === sd).length));
      const size = Math.min(30, (r.h / n) * 0.7);
      const common = { y: r.y, w: r.w / 2 - 30, h: r.h, font: "sans" as const, weight: 600, size, lines: n, lh: 1.3, color: alpha(c.p.light, 0.82), valign: "top" as const };
      b.add({ t: "text", id: "sc.home", label: "Голы хозяев", x: r.x, text: list("home"), align: "right", ...common });
      b.add({ t: "text", id: "sc.away", label: "Голы гостей", x: r.x + r.w / 2 + 30, text: list("away"), align: "left", ...common });
      b.add({ t: "rect", x: r.x + r.w / 2 - 1, y: r.y + 4, w: 2, h: Math.min(r.h, n * size * 1.3), fill: c.style === "cinematic" ? alpha(c.p.gold, 0.6) : c.p.red });
    });
  };
  const statsBlock = (r: Box) => {
    const st = d.stats ?? [];
    if (!st.length || r.h < 120) return;
    b.group("stats", "Статистика", () => {
      const rh = Math.min(84, r.h / st.length);
      st.forEach((x, i) => {
        const y = r.y + i * rh;
        const tot = x.h + x.a || 1;
        b.add({ t: "text", x: r.x, y, w: 120, h: rh * 0.5, text: x.pct ? `${x.h}%` : String(x.h), font: "display", weight: 600, size: rh * 0.42, color: c.p.light });
        b.add({ t: "text", x: r.x + r.w - 120, y, w: 120, h: rh * 0.5, text: x.pct ? `${x.a}%` : String(x.a), font: "display", weight: 600, size: rh * 0.42, color: c.p.light, align: "right" });
        b.add({ t: "text", x: r.x + 120, y, w: r.w - 240, h: rh * 0.5, text: x.label, font: "sans", weight: 600, size: rh * 0.26, ls: 0.14, upper: true, color: alpha(c.p.light, 0.65), align: "center" });
        const by = y + rh * 0.56, bw = r.w / 2 - 6;
        b.add({ t: "rect", x: r.x, y: by, w: r.w, h: 8, r: 4, fill: alpha(c.p.light, 0.1) });
        b.add({ t: "rect", x: r.x + bw - (bw * x.h) / tot, y: by, w: (bw * x.h) / tot, h: 8, r: 4, fill: c.style === "cinematic" ? c.p.gold : c.p.red });
        b.add({ t: "rect", x: r.x + r.w - bw, y: by, w: (bw * x.a) / tot, h: 8, r: 4, fill: alpha(c.p.light, 0.75) });
      });
    });
  };
  const headTxt = head(kind, lang);
  if (land) {
    title(b, c, bx(m, y0 + 10, W - 2 * m, 170), headTxt, `${sub}${compLine(d) ? " · " + compLine(d) : ""}`, "center", 130);
    versus(b, c, bx(W * 0.16, y0 + 220, W * 0.68, 420), `${s[0]}:${s[1]}`, "score");
    scorerBlock(bx(W * 0.2, y0 + 660, W * 0.6, y1 - y0 - 660));
    return;
  }
  const th = c.sq ? 220 : 300;
  title(b, c, bx(m, y0 + 10, W - 2 * m, th), headTxt, sub, "center", c.sq ? 130 : 160);
  const vh = c.sq ? 380 : c.story ? 470 : 430;
  versus(b, c, bx(m, y0 + th + 30, W - 2 * m, vh), `${s[0]}:${s[1]}`, "score");
  let y = y0 + th + 30 + vh + 20;
  const rest = y1 - y;
  const statsH = kind === "fulltime" && d.stats?.length && c.story ? Math.min(360, rest * 0.5) : kind === "fulltime" && d.stats?.length && !c.sq && rest > 330 ? Math.min(260, rest * 0.5) : 0;
  const scH = Math.max(0, rest - statsH - (statsH ? 30 : 0) - 60);
  if (scH > 50) scorerBlock(bx(m + 40, y, W - 2 * m - 80, scH));
  y += scH + 30;
  if (statsH) statsBlock(bx(m + 60, y, W - 2 * m - 120, statsH));
  const info = [d.date, d.venue].filter(Boolean).join(" · ");
  if (info) infoLines(b, c, bx(m, y1 - 40, W - 2 * m, 40), [info], "center");
}

function goal(b: B, c: Ctx, y0: number, y1: number) {
  const { W, m, d, lang, land } = c;
  const extra = [d.goalMinute, d.goalNote].filter(Boolean).join(" · ");
  const p = d.player;
  const first = p ? pfirst(p, lang) : "";
  const last = p ? plast(p, lang) : d.playerName ?? "";
  if (land) {
    hero(b, c, bx(W * 0.5, y0 - 60, W * 0.44, y1 - y0 + 60), p, d.club);
    title(b, c, bx(m, y0 + 10, W * 0.48, 300), head("goal", lang), L.goal[lang], "left", 230);
    namePlate(b, c, bx(m, y0 + 360, W * 0.44, 210), first, last, extra);
    matchStrip(b, c, bx(m, y1 - 110, W * 0.44, 96), d.score);
    return;
  }
  const tH = c.sq ? 210 : 270;
  const hTop = y0 + tH * (c.sq ? 0.55 : 0.7), hBot = y1 - (c.sq ? 0 : 110);
  hero(b, c, bx(c.style === "minimal" ? W * 0.3 : W * 0.12, hTop, c.style === "minimal" ? W * 0.66 : W * 0.76, hBot - hTop), p, d.club);
  title(b, c, bx(m, y0 + 6, W - 2 * m, tH), head("goal", lang), "", c.style === "minimal" ? "left" : "center", c.sq ? 200 : 250);
  const ph = c.sq ? 170 : 210;
  namePlate(b, c, bx(m, y1 - ph - (c.sq ? 20 : 130), c.sq ? W * 0.55 : W - 2 * m - 120, ph), first, last, extra, c.style === "cinematic" ? "center" : "left");
  if (!c.sq) matchStrip(b, c, bx(m, y1 - 96, W - 2 * m, 96), d.score);
}

function poll(b: B, c: Ctx, y0: number, y1: number): Box | undefined {
  const { W, m, d, lang, land, p } = c;
  const opts = d.options ?? [];
  const sub = d.homeT && d.awayT ? `${tname(d.homeT, lang)} — ${tname(d.awayT, lang)}` : "";
  const th = land ? 220 : c.sq ? 190 : 250;
  title(b, c, bx(m, y0, W - 2 * m, th), d.pollTitle || head("poll", lang), sub, "center", land ? 100 : c.sq ? 92 : 108);
  // место под стикер «Ссылка» в Story — свободное; в остальных форматах — адрес голосования
  const stickerH = c.story ? 230 : 0;
  const ctaH = c.story ? 70 : 110;
  const gy = y0 + th + 30, gh = y1 - gy - ctaH - stickerH - 30;
  const n = opts.length;
  const cols = land ? Math.min(n, 6) : n <= 2 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const gap = 22;
  const cw = (W - 2 * m - gap * (cols - 1)) / cols, ch = Math.min((gh - gap * (rows - 1)) / rows, cw * 1.5);
  const ox = m + (W - 2 * m - (cw * cols + gap * (cols - 1))) / 2;
  const oy = gy + (gh - (ch * rows + gap * (rows - 1))) / 2;
  b.group("cards", "Карточки игроков", () => {
    opts.forEach((pl, i) => {
      const r = i % cols, q = Math.floor(i / cols);
      const lastRow = q === rows - 1 ? n - q * cols : cols;
      const shift = ((cols - lastRow) * (cw + gap)) / 2;
      const x = ox + shift + r * (cw + gap), y = oy + q * (ch + gap);
      const card: RectEl = { t: "rect", id: `card${i}`, x, y, w: cw, h: ch, r: c.style === "dynamic" ? 0 : 18, fill: c.style === "minimal" ? alpha(p.light, 0.05) : c.style === "dynamic" ? { lin: [x, y, x, y + ch], stops: [[0, shade(p.red, 0.8)], [1, shade(p.red, 0.35)]] } : { lin: [x, y, x, y + ch], stops: [[0, alpha(p.red, 0.35)], [1, alpha("#000000", 0.6)]] }, stroke: c.style === "cinematic" ? { color: alpha(p.gold, 0.55), width: 1.5 } : undefined };
      b.add(card);
      const nh = Math.min(ch * 0.26, 90);
      if (pl.photo) b.add({ t: "image", id: `cardp${i}`, x: x + 6, y: y + 6, w: cw - 12, h: ch - nh - 6, src: pl.photo, fit: "contain", ay: 1, maxUp: 2.2, fade: { bottom: 0.1 } });
      if (pl.no) b.add({ t: "text", x: x + 14, y: y + ch - nh - Math.min(70, ch * 0.2), w: cw * 0.5, h: Math.min(70, ch * 0.2), text: String(pl.no), font: c.style === "cinematic" ? "serif" : "display", weight: 700, size: Math.min(64, ch * 0.18), color: c.style === "cinematic" ? p.gold : p.light, shadow: { color: alpha("#000000", 0.6), blur: 12 } });
      b.add({ t: "rect", x, y: y + ch - nh, w: cw, h: nh, r: c.style === "dynamic" ? 0 : [0, 0, 18, 18], fill: alpha("#000000", c.style === "minimal" ? 0.25 : 0.55) });
      b.add({ t: "text", x: x + 10, y: y + ch - nh + nh * 0.12, w: cw - 20, h: nh * 0.34, text: pfirst(pl, lang), font: "sans", weight: 600, size: nh * 0.26, color: alpha(p.light, 0.8), align: "center" });
      b.add({ t: "text", x: x + 10, y: y + ch - nh + nh * 0.44, w: cw - 20, h: nh * 0.46, text: plast(pl, lang), upper: true, font: "display", weight: 600, size: nh * 0.4, color: p.light, align: "center" });
    });
  });
  const cy = y1 - stickerH - ctaH;
  if (c.story) {
    b.text("cta", "Призыв", { x: m, y: cy + 6, w: W - 2 * m, h: ctaH - 12, text: `${L.pollHint[lang]} ↓`, font: c.style === "cinematic" ? "serif" : "display", weight: c.style === "cinematic" ? 700 : 600, italic: c.style === "cinematic", size: 50, upper: c.style !== "cinematic", color: c.style === "cinematic" ? p.gold : p.light, align: "center", skew: c.style === "dynamic" ? 10 : 0 });
    return bx(W / 2 - 300, y1 - stickerH + 20, 600, stickerH - 40);
  }
  b.group("cta", "Призыв и ссылка", () => {
    b.add({ t: "text", id: "cta.t", label: "Призыв", x: m, y: cy + 4, w: W - 2 * m, h: 52, text: L.pollCta[lang], upper: true, font: "display", weight: 600, size: 46, color: p.light, align: "center", skew: c.style === "dynamic" ? 10 : 0 });
    b.add({ t: "text", id: "cta.link", label: "Ссылка", x: m, y: cy + 62, w: W - 2 * m, h: 40, text: (d.pollLink ?? "").replace(/^https?:\/\//, ""), font: "sans", weight: 700, size: 28, color: c.style === "cinematic" ? p.gold : c.style === "dynamic" ? p.light : p.red, align: "center" });
  });
  return undefined;
}

function motm(b: B, c: Ctx, y0: number, y1: number) {
  const { W, m, d, lang, land } = c;
  const w = d.winner!;
  const extra = `${w.pct}% · ${L.motm[lang]}`;
  if (land) {
    hero(b, c, bx(W * 0.5, y0 - 60, W * 0.44, y1 - y0 + 60), w.p);
    title(b, c, bx(m, y0 + 10, W * 0.48, 300), head("motm", lang), d.pollTitle || "", "left", 130);
    namePlate(b, c, bx(m, y0 + 340, W * 0.44, 220), pfirst(w.p, lang), plast(w.p, lang), extra);
    matchStrip(b, c, bx(m, y1 - 100, W * 0.44, 92), d.fx?.home_score != null && d.fx?.away_score != null && d.fx.status === "finished" ? [d.fx.home_score, d.fx.away_score] : undefined);
    return;
  }
  const tH = c.sq ? 200 : 290;
  const hTop = y0 + tH * 0.85, hBot = y1 - (c.sq ? 0 : 110);
  hero(b, c, bx(W * 0.12, hTop, W * 0.76, hBot - hTop), w.p);
  title(b, c, bx(m, y0, W - 2 * m, tH), head("motm", lang), "", "center", c.sq ? 116 : 136);
  const ph = c.sq ? 170 : 200;
  namePlate(b, c, bx(c.sq ? m : m + 40, y1 - ph - (c.sq ? 10 : 120), c.sq ? W * 0.5 : W - 2 * m - 80, ph), pfirst(w.p, lang), plast(w.p, lang), extra, c.sq ? "left" : "center");
  if (!c.sq) matchStrip(b, c, bx(m, y1 - 92, W - 2 * m, 92), d.fx?.status === "finished" && d.fx.home_score != null && d.fx.away_score != null ? [d.fx.home_score, d.fx.away_score] : undefined);
}

const COLS: Record<Lang, string[]> = { kk: ["О", "Ж", "Т", "Ұ", "±", "Ұп"], ru: ["И", "В", "Н", "П", "±", "О"], en: ["P", "W", "D", "L", "GD", "Pts"] };

function table(b: B, c: Ctx, y0: number, y1: number) {
  const { W, m, d, lang, land, p } = c;
  const rows = d.rows ?? [];
  const th = land ? 150 : c.sq ? 150 : 210;
  title(b, c, bx(m, y0, W - 2 * m, th), head("table", lang), d.tournament ?? "", land || c.style === "minimal" ? "left" : "center", land ? 96 : c.sq ? 88 : 104);
  const ty = y0 + th + 24;
  const parts = land && rows.length > 9 ? 2 : 1;
  const per = Math.ceil(rows.length / parts);
  const gap = 60;
  const tw = (W - 2 * m - gap * (parts - 1)) / parts;
  b.group("table", "Таблица", () => {
    for (let k = 0; k < parts; k++) {
      const part = rows.slice(k * per, (k + 1) * per);
      const x0 = m + k * (tw + gap);
      const hh = 40;
      const rh = Math.min(76, (y1 - ty - hh) / per);
      const colW = Math.min(76, tw * 0.07), ptsW = colW * 1.2;
      const fs = Math.min(30, rh * 0.5);
      const cols = COLS[lang];
      const cx = (i: number) => x0 + tw - ptsW - (5 - i) * colW;
      cols.forEach((h, i) => b.add({ t: "text", x: i === 5 ? x0 + tw - ptsW : cx(i), y: ty, w: i === 5 ? ptsW : colW, h: hh - 8, text: h, font: "sans", weight: 700, size: 20, ls: 0.06, color: alpha(p.light, 0.5), align: "center" }));
      part.forEach((r, i) => {
        const y = ty + hh + i * rh;
        const mine = r.team.home;
        if (mine) b.add({ t: "rect", x: x0 - 12, y: y + 2, w: tw + 24, h: rh - 4, r: c.style === "dynamic" ? 0 : 10, skew: c.style === "dynamic" ? 10 : 0, fill: c.style === "cinematic" ? { lin: [x0, 0, x0 + tw, 0], stops: [[0, alpha(p.red, 0.75)], [1, alpha(p.red, 0.15)]] } : p.red });
        else if (i % 2 === 0 && c.style !== "cinematic") b.add({ t: "rect", x: x0 - 12, y: y + 2, w: tw + 24, h: rh - 4, r: c.style === "dynamic" ? 0 : 10, skew: c.style === "dynamic" ? 10 : 0, fill: alpha(p.light, 0.045) });
        if (c.style === "cinematic" && !mine) b.add({ t: "rect", x: x0, y: y + rh - 1, w: tw, h: 1, fill: alpha(p.gold, 0.22) });
        b.add({ t: "text", x: x0, y: y + rh * 0.18, w: colW * 0.8, h: rh * 0.64, text: String(r.pos), font: "display", weight: 600, size: fs, color: mine ? "#fff" : alpha(p.light, 0.7), align: "center" });
        const lg = rh * 0.7;
        badge(b, c, bx(x0 + colW * 0.9, y + (rh - lg) / 2, lg, lg), r.team, false);
        b.add({ t: "text", x: x0 + colW * 0.9 + lg + 16, y: y + rh * 0.18, w: cx(0) - (x0 + colW * 0.9 + lg + 22), h: rh * 0.64, text: tname(r.team, lang), upper: true, font: c.style === "cinematic" ? "sans" : "display", weight: c.style === "cinematic" ? 700 : 500, size: c.style === "cinematic" ? fs * 0.72 : fs, ls: c.style === "cinematic" ? 0.1 : 0.02, color: p.light });
        [r.p, r.w, r.d, r.l, r.gd > 0 ? `+${r.gd}` : r.gd].forEach((v, j) => b.add({ t: "text", x: cx(j), y: y + rh * 0.2, w: colW, h: rh * 0.6, text: String(v), font: "sans", weight: 600, size: fs * 0.8, color: mine ? "#fff" : alpha(p.light, 0.75), align: "center" }));
        b.add({ t: "text", x: x0 + tw - ptsW, y: y + rh * 0.16, w: ptsW, h: rh * 0.68, text: String(r.pts), font: "display", weight: 700, size: fs * 1.05, color: mine ? "#fff" : c.style === "cinematic" ? p.gold : p.light, align: "center" });
      });
    }
  });
}

function calendar(b: B, c: Ctx, y0: number, y1: number) {
  const { W, m, d, lang, land, p } = c;
  const max = land ? 5 : c.story ? 6 : c.sq ? 4 : 5;
  const list = (d.upcoming ?? []).slice(0, max);
  const th = land ? 160 : c.sq ? 160 : 220;
  title(b, c, bx(m, y0, W - 2 * m, th), head("calendar", lang), d.homeT ? tname(d.homeT, lang) : "", land || c.style === "minimal" ? "left" : "center", land ? 100 : c.sq ? 92 : 110);
  const ty = y0 + th + 30;
  b.group("list", "Матчи", () => {
    if (land) {
      const gap = 24, cw = (W - 2 * m - gap * (list.length - 1)) / list.length, ch = y1 - ty;
      list.forEach((f, i) => {
        const x = m + i * (cw + gap);
        const opp = f.home.home ? f.away : f.home;
        const atHome = f.home.home;
        b.add({ t: "rect", x, y: ty, w: cw, h: ch, r: c.style === "dynamic" ? 0 : 20, fill: c.style === "minimal" ? alpha(p.light, 0.05) : alpha("#000000", 0.45), stroke: c.style === "cinematic" ? { color: alpha(p.gold, 0.45), width: 1.5 } : undefined });
        b.add({ t: "rect", x, y: ty, w: cw, h: 10, fill: atHome ? p.red : alpha(p.light, 0.5) });
        b.add({ t: "text", x: x + 20, y: ty + 40, w: cw - 40, h: 110, text: dayNum(f.date), font: c.style === "cinematic" ? "serif" : "display", weight: 700, size: 110, color: p.light, align: "center" });
        b.add({ t: "text", x: x + 20, y: ty + 156, w: cw - 40, h: 34, text: `${monShort(f.date, lang)} · ${weekday(f.date, lang)}`, upper: true, font: "sans", weight: 700, size: 24, ls: 0.1, color: alpha(p.light, 0.7), align: "center" });
        badge(b, c, bx(x + cw / 2 - 80, ty + 230, 160, 160), opp, false);
        b.add({ t: "text", x: x + 16, y: ty + 410, w: cw - 32, h: 90, text: tname(opp, lang), upper: true, lines: 2, lh: 1.05, font: "display", weight: 600, size: 38, color: p.light, align: "center", valign: "top" });
        b.add({ t: "text", x: x + 16, y: ty + ch - 110, w: cw - 32, h: 44, text: f.time, font: "display", weight: 600, size: 42, color: c.style === "cinematic" ? p.gold : p.light, align: "center" });
        b.add({ t: "text", x: x + 16, y: ty + ch - 60, w: cw - 32, h: 34, text: atHome ? L.home[lang] : L.away[lang], upper: true, font: "sans", weight: 700, size: 22, ls: 0.16, color: atHome ? p.red : alpha(p.light, 0.6), align: "center" });
      });
      return;
    }
    const gap = 16, rh = Math.min(190, (y1 - ty - gap * (list.length - 1)) / list.length);
    list.forEach((f, i) => {
      const y = ty + i * (rh + gap);
      const opp = f.home.home ? f.away : f.home;
      const atHome = f.home.home;
      b.add({ t: "rect", x: m, y, w: W - 2 * m, h: rh, r: c.style === "dynamic" ? 0 : 16, skew: c.style === "dynamic" ? 8 : 0, fill: c.style === "minimal" ? alpha(p.light, 0.05) : alpha("#000000", 0.45), stroke: c.style === "cinematic" ? { color: alpha(p.gold, 0.4), width: 1.5 } : undefined });
      const dw = rh * 1.05;
      b.add({ t: "rect", x: m, y, w: dw, h: rh, r: c.style === "dynamic" ? 0 : 16, skew: c.style === "dynamic" ? 8 : 0, fill: atHome ? p.red : alpha(p.light, 0.12) });
      b.add({ t: "text", x: m, y: y + rh * 0.1, w: dw, h: rh * 0.52, text: dayNum(f.date), font: c.style === "cinematic" ? "serif" : "display", weight: 700, size: rh * 0.5, color: p.light, align: "center" });
      b.add({ t: "text", x: m, y: y + rh * 0.64, w: dw, h: rh * 0.24, text: monShort(f.date, lang), upper: true, font: "sans", weight: 700, size: rh * 0.17, ls: 0.12, color: p.light, align: "center" });
      const lg = rh * 0.6;
      badge(b, c, bx(m + dw + 30, y + (rh - lg) / 2, lg, lg), opp, false);
      const tx = m + dw + 30 + lg + 26, tw = W - m - 200 - tx;
      b.add({ t: "text", x: tx, y: y + rh * 0.14, w: tw, h: rh * 0.42, text: tname(opp, lang), upper: true, font: "display", weight: 600, size: rh * 0.34, color: p.light });
      b.add({ t: "text", x: tx, y: y + rh * 0.58, w: tw, h: rh * 0.26, text: [atHome ? L.home[lang] : L.away[lang], weekday(f.date, lang)].join(" · "), upper: true, font: "sans", weight: 600, size: rh * 0.15, ls: 0.1, color: atHome ? (c.style === "cinematic" ? p.gold : p.light) : alpha(p.light, 0.6) });
      b.add({ t: "text", x: W - m - 190, y: y + rh * 0.25, w: 170, h: rh * 0.5, text: f.time, font: "display", weight: 600, size: rh * 0.36, color: c.style === "cinematic" ? p.gold : p.light, align: "right" });
    });
  });
}

function birthday(b: B, c: Ctx, y0: number, y1: number) {
  const { W, m, d, lang, land, p } = c;
  const pl = d.player!;
  const date = dateDM(d.bdate!, lang);
  if (c.style === "cinematic") for (let i = 0; i < 14; i++) {
    const x = ((i * 397) % 1000) / 1000 * W, y = ((i * 613) % 1000) / 1000 * (y1 - y0) + y0, r = 20 + ((i * 37) % 60);
    b.add({ t: "rect", x: x - r, y: y - r, w: 2 * r, h: 2 * r, fill: { rad: [x, y, 0, r], stops: [[0, alpha(i % 3 ? p.gold : p.red, 0.35)], [1, alpha(p.gold, 0)]] } });
  }
  if (c.style === "dynamic") b.add({ t: "fx", fx: "dots", x: 0, y: y0, w: W, h: y1 - y0, color: alpha(p.light, 0.08), size: 36, amount: 3 });
  if (land) {
    hero(b, c, bx(W * 0.52, y0 - 60, W * 0.42, y1 - y0 + 60), pl);
    title(b, c, bx(m, y0 + 10, W * 0.48, 280), head("birthday", lang), date, "left", 120);
    namePlate(b, c, bx(m, y0 + 330, W * 0.44, 230), pfirst(pl, lang), plast(pl, lang), d.age ?? "");
    return;
  }
  const tH = c.sq ? 210 : 280;
  const hTop = y0 + tH * 0.85;
  hero(b, c, bx(W * 0.14, hTop, W * 0.72, y1 - hTop), pl);
  title(b, c, bx(m, y0, W - 2 * m, tH), head("birthday", lang), date, "center", c.sq ? 104 : 120);
  const ph = c.sq ? 170 : 210;
  namePlate(b, c, bx(c.sq ? m : m + 60, y1 - ph - 10, c.sq ? W * 0.52 : W - 2 * m - 120, ph), pfirst(pl, lang), plast(pl, lang), d.age ?? "", c.sq ? "left" : "center");
}

// ── статистика игрока за сезон (этап 9): только числа из базы ──
function pstats(b: B, c: Ctx, y0: number, y1: number) {
  const { W, m, d, lang, land, p } = c;
  const pl = d.player!;
  const st = d.pst!;
  const items: [string, number][] = [
    [L.games[lang], st.games],
    [L.minutes[lang], st.minutes],
    [L.goals[lang], st.goals],
    [L.assists[lang], st.assists],
    [L.yellow[lang], st.yellow],
    [L.red[lang], st.red],
  ];
  const grid = (r: Box, cols: number) =>
    b.group("stats", "Статистика", () => {
      const rows = Math.ceil(items.length / cols), gap = 14;
      const cw = (r.w - gap * (cols - 1)) / cols, ch = (r.h - gap * (rows - 1)) / rows;
      items.forEach(([label, v], i) => {
        const x = r.x + (i % cols) * (cw + gap), y = r.y + Math.floor(i / cols) * (ch + gap);
        const accent = i === 4 ? "#f2c21b" : i === 5 ? "#ff3b42" : c.style === "cinematic" ? p.gold : p.red;
        b.add({ t: "rect", x, y, w: cw, h: ch, r: c.style === "dynamic" ? 0 : 18, skew: c.style === "dynamic" ? 8 : 0, fill: alpha(c.style === "minimal" ? p.light : "#000000", c.style === "minimal" ? 0.06 : 0.42), stroke: c.style === "cinematic" ? { color: alpha(p.gold, 0.35), width: 1.5 } : undefined });
        b.add({ t: "rect", x, y, w: 8, h: ch, fill: accent, skew: c.style === "dynamic" ? 8 : 0 });
        b.add({ t: "text", x: x + 26, y: y + ch * 0.1, w: cw - 40, h: ch * 0.56, text: String(v), font: c.style === "cinematic" ? "serif" : "display", weight: 700, size: ch * 0.5, color: p.light, skew: c.style === "dynamic" ? 8 : 0 });
        b.add({ t: "text", x: x + 26, y: y + ch * 0.66, w: cw - 40, h: ch * 0.24, text: label, upper: true, font: "sans", weight: 700, size: Math.min(ch * 0.15, 26), ls: 0.12, color: alpha(p.light, 0.72) });
      });
    });
  const sub = [tname(d.club, lang), d.tournament].filter(Boolean).join(" · ");
  if (land) {
    hero(b, c, bx(W * 0.03, y0 - 40, W * 0.3, y1 - y0 + 40), pl, d.club);
    title(b, c, bx(W * 0.36, y0, W * 0.6 - m, 150), head("pstats", lang), sub, "left", 96);
    namePlate(b, c, bx(W * 0.36, y0 + 170, W * 0.6 - m, 150), pfirst(pl, lang), plast(pl, lang), "");
    grid(bx(W * 0.36, y0 + 350, W * 0.64 - m, y1 - y0 - 360), 3);
    return;
  }
  const tH = c.sq ? 150 : 200;
  title(b, c, bx(m, y0, W - 2 * m, tH), head("pstats", lang), sub, "left", c.sq ? 84 : 104);
  const gH = c.sq ? 300 : c.story ? 560 : 420;
  const hTop = y0 + tH;
  hero(b, c, bx(W * 0.42, hTop - 30, W * 0.5, y1 - gH - hTop + 10), pl, d.club);
  namePlate(b, c, bx(m, y1 - gH - 210, W * 0.58, 190), pfirst(pl, lang), plast(pl, lang), pl.pos[lang] || pl.pos.ru);
  grid(bx(m, y1 - gH, W - 2 * m, gH - 10), 3);
}

// ── стартовый состав ──
function lineup(b: B, c: Ctx, y0: number, y1: number) {
  const { W, m, d, lang, land, p } = c;
  const st = d.starters ?? [];
  const lines = (d.formation ?? "").split("-").map(Number);
  const okForm = lines.length > 1 && lines.every((x) => x > 0) && lines.reduce((a, x) => a + x, 0) === st.length - 1;
  const sub = [tname(d.club, lang), d.formation ? `${L.formation[lang]} ${d.formation}` : ""].filter(Boolean).join(" · ");
  const vsLine = d.homeT && d.awayT ? `${tname(d.homeT, lang)} — ${tname(d.awayT, lang)} · ${d.time ?? ""}` : "";
  const th = land ? 160 : c.sq ? 170 : 240;
  const tw = land ? W * 0.36 : W - 2 * m;
  title(b, c, bx(m, y0, tw, th + (land ? 120 : 0)), head("lineup", lang), sub, land || c.style === "minimal" ? "left" : "center", land ? 120 : c.sq ? 100 : 128);
  if (land && vsLine) infoLines(b, c, bx(m, y1 - 110, tw, 100), [vsLine, [d.date, d.venue].filter(Boolean).join(" · ")], "left", "info");
  const area: Box = land ? bx(W * 0.4, y0 - 20, W * 0.6 - m, y1 - y0 + 20) : bx(m, y0 + th + 20, W - 2 * m, y1 - y0 - th - (vsLine ? 90 : 20));
  if (!land && vsLine) infoLines(b, c, bx(m, y1 - 60, W - 2 * m, 56), [vsLine], "center", "info");

  // минимализм или нет схемы — список
  if (c.style === "minimal" || !okForm) {
    b.group("xi", "Состав", () => {
      const cols = land || c.sq || st.length > 8 ? 2 : 1;
      const per = Math.ceil(st.length / cols);
      const rh = Math.min(96, area.h / per);
      const cw = (area.w - 40 * (cols - 1)) / cols;
      st.forEach((s, i) => {
        const col = Math.floor(i / per), row = i % per;
        const x = area.x + col * (cw + 40), y = area.y + row * rh;
        b.add({ t: "rect", x, y: y + rh - 1, w: cw, h: 1, fill: alpha(p.light, 0.12) });
        b.add({ t: "text", x, y: y + rh * 0.15, w: rh * 1.1, h: rh * 0.7, text: s.no ? String(s.no) : "", font: "display", weight: 300, size: rh * 0.62, color: c.style === "minimal" ? p.red : p.light });
        b.add({ t: "text", x: x + rh * 1.25, y: y + rh * 0.22, w: cw - rh * 1.3, h: rh * 0.56, text: s.name, upper: true, font: "display", weight: 500, size: rh * 0.44, color: p.light });
      });
    });
    return;
  }
  // расстановка по схеме: от вратаря (низ) к нападению (верх)
  const pos: { x: number; y: number; s: (typeof st)[number] }[] = [];
  const rowsN = lines.length + 1;
  let k = 1;
  const rowY = (r: number) => area.y + area.h - (area.h / rowsN) * (r + 0.5);
  pos.push({ x: area.x + area.w / 2, y: rowY(0), s: st[0] });
  lines.forEach((n, r) => {
    for (let i = 0; i < n; i++) pos.push({ x: area.x + (area.w / n) * (i + 0.5), y: rowY(r + 1), s: st[k++] });
  });
  if (c.style === "dynamic") {
    b.group("pitch", "Поле", () => {
      b.add({ t: "rect", x: area.x, y: area.y, w: area.w, h: area.h, r: 12, fill: alpha("#000000", 0.25), stroke: { color: alpha(p.light, 0.35), width: 3 } });
      b.add({ t: "rect", x: area.x, y: area.y + area.h / 2, w: area.w, h: 3, fill: alpha(p.light, 0.35) });
      const cr = Math.min(area.w, area.h) * 0.13;
      b.add({ t: "rect", x: area.x + area.w / 2 - cr, y: area.y + area.h / 2 - cr, w: cr * 2, h: cr * 2, r: cr, fill: "transparent", stroke: { color: alpha(p.light, 0.35), width: 3 } });
      b.add({ t: "rect", x: area.x + area.w * 0.25, y: area.y + area.h - area.h * 0.16, w: area.w * 0.5, h: area.h * 0.16, fill: "transparent", stroke: { color: alpha(p.light, 0.35), width: 3 } });
      b.add({ t: "rect", x: area.x + area.w * 0.25, y: area.y, w: area.w * 0.5, h: area.h * 0.16, fill: "transparent", stroke: { color: alpha(p.light, 0.35), width: 3 } });
    });
    b.group("xi", "Игроки", () => {
      const r = Math.min(area.h / rowsN / 2 - 26, area.w / Math.max(...lines, 1) / 2 - 22, 58);
      pos.forEach(({ x, y, s }) => {
        b.add({ t: "rect", x: x - r, y: y - r - 14, w: 2 * r, h: 2 * r, r: r, fill: p.light, shadow: { color: alpha("#000000", 0.45), blur: 14, y: 6 } });
        b.add({ t: "text", x: x - r, y: y - r - 14 + r * 0.45, w: 2 * r, h: r * 1.1, text: s?.no ? String(s.no) : "", font: "display", weight: 700, size: r * 1.05, color: p.red, align: "center" });
        b.add({ t: "text", x: x - area.w / (Math.max(...lines) + 0.4) / 2, y: y + r - 8, w: area.w / (Math.max(...lines) + 0.4), h: 34, text: s?.name ?? "", upper: true, font: "display", weight: 600, size: 28, color: p.light, align: "center", skew: 10, shadow: { color: alpha("#000000", 0.6), blur: 8 } });
      });
    });
    return;
  }
  // кинематограф: карточки с фото по линиям
  b.group("xi", "Игроки", () => {
    const maxN = Math.max(...lines, 1);
    const ch = area.h / rowsN - 14;
    const cw = Math.min(area.w / maxN - 16, ch * 1.05);
    pos.forEach(({ x, y, s }, i) => {
      const cx = x - cw / 2, cy = y - ch / 2;
      b.add({ t: "rect", x: cx, y: cy, w: cw, h: ch, r: 12, fill: { lin: [cx, cy, cx, cy + ch], stops: [[0, alpha(p.red, 0.35)], [1, alpha("#000000", 0.7)]] }, stroke: { color: alpha(p.gold, 0.5), width: 1.2 } });
      if (s?.photo) b.add({ t: "image", id: `xi${i}`, x: cx + 3, y: cy + 3, w: cw - 6, h: ch * 0.74, src: s.photo, fit: "contain", ay: 1, maxUp: 2.2, fade: { bottom: 0.15 } });
      else if (s?.no) b.add({ t: "text", x: cx, y: cy + ch * 0.12, w: cw, h: ch * 0.5, text: String(s.no), font: "serif", weight: 700, size: ch * 0.45, color: alpha(p.gold, 0.9), align: "center" });
      b.add({ t: "text", x: cx + 4, y: cy + ch * 0.76, w: cw - 8, h: ch * 0.2, text: `${s?.no ?? ""} ${s?.name ?? ""}`.trim(), upper: true, font: "sans", weight: 700, size: Math.min(ch * 0.13, cw * 0.11), minSize: 11, ls: 0.04, color: p.light, align: "center" });
    });
  });
}

// ═════════════ сборка ═════════════

export function build(d: Data, design: Design, brand: string | null): Built {
  const f = FORMATS[design.format];
  const c: Ctx = {
    W: f.w, H: f.h, land: f.w > f.h, story: design.format === "story", sq: design.format === "square",
    style: design.style, lang: design.lang, p: design.pal, d, brand, sponsors: design.sponsors.length > 0,
    m: f.w > f.h ? 90 : 72,
  };
  const b = new B();
  if (d.blocked) return { els: [], layers: [], slots: {}, missing: d.missing, blocked: d.blocked };
  const label = d.kind === "matchday" || d.kind === "lineup" ? [d.weekday, d.date].filter(Boolean).join(", ") : d.kind === "table" || d.kind === "calendar" || d.kind === "birthday" || d.kind === "pstats" ? "" : d.date ?? "";
  frame(b, c, label);
  const { y0, y1, sponsor } = area(c);
  let sticker: Box | undefined;
  switch (d.kind) {
    case "matchday": matchday(b, c, y0, y1); break;
    case "lineup": lineup(b, c, y0, y1); break;
    case "halftime": scoreboard(b, c, y0, y1, "halftime"); break;
    case "fulltime": scoreboard(b, c, y0, y1, "fulltime"); break;
    case "goal": goal(b, c, y0, y1); break;
    case "poll": sticker = poll(b, c, y0, y1); break;
    case "motm": motm(b, c, y0, y1); break;
    case "table": table(b, c, y0, y1); break;
    case "calendar": calendar(b, c, y0, y1); break;
    case "birthday": birthday(b, c, y0, y1); break;
    case "pstats": pstats(b, c, y0, y1); break;
  }
  if (sponsor && c.style === "minimal") b.add({ t: "rect", x: sponsor.x, y: sponsor.y - 18, w: sponsor.w, h: 1, fill: alpha(c.p.light, 0.14) });
  finish(b, c);
  if (sponsor) b.layers.push({ id: "sponsors", label: "Логотипы спонсоров" });
  return { els: b.els, layers: b.layers, slots: { sponsor, sticker }, missing: d.missing };
}
