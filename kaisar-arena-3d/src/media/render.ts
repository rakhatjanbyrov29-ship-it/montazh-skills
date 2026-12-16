// Рисование постера на canvas. Только программная графика: никаких платных сервисов и нейросетей.
// Фото никогда не растягиваются (пропорции сохраняются), текст уменьшается, пока не поместится.
import type { Box, Design, El, ImageEl, Ov, Paint, Shadow, TextEl } from "./types";

const FAMILY = { display: "Oswald", sans: "Montserrat", serif: "Cormorant" } as const;

// ───────── картинки ─────────
const cache = new Map<string, HTMLImageElement | null>();
const pending = new Map<string, Promise<HTMLImageElement | null>>();
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (cache.has(src)) return Promise.resolve(cache.get(src)!);
  let p = pending.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      if (!src.startsWith("data:") && !src.startsWith("blob:")) img.crossOrigin = "anonymous";
      img.onload = () => (cache.set(src, img), resolve(img));
      img.onerror = () => (cache.set(src, null), resolve(null));
      img.decoding = "async";
      img.src = src;
    });
    pending.set(src, p);
  }
  return p;
}
export const imageReady = (src: string) => cache.get(src) ?? null;

export async function preload(srcs: (string | null | undefined)[]) {
  await Promise.all([...new Set(srcs.filter(Boolean) as string[])].map(loadImage));
}

// ───────── шрифты ─────────
const KZ = "ӘҒҚҢӨҰҮҺІәғқңөұүһі АБВ abc 0123";
let fontsP: Promise<unknown> | null = null;
export function loadFonts() {
  return (fontsP ??= Promise.all(
    [
      "300 40px Oswald", "400 40px Oswald", "500 40px Oswald", "600 40px Oswald", "700 40px Oswald",
      "500 40px Montserrat", "600 40px Montserrat", "700 40px Montserrat", "800 40px Montserrat", "900 40px Montserrat",
      "600 40px Cormorant", "700 40px Cormorant", "italic 600 40px Cormorant",
    ].map((f) => document.fonts.load(f, KZ).catch(() => null)),
  ));
}

// ───────── отчёт о рисовании (для проверок и выбора элементов мышью) ─────────
export interface Report {
  texts: { id: string; size: number; overflow: boolean }[];
  images: { id: string; scale: number; capped: boolean }[];
  layers: Map<string, Box>;
}

// ───────── вспомогательное ─────────
function paint(ctx: CanvasRenderingContext2D, p: Paint): string | CanvasGradient {
  if (typeof p === "string") return p;
  let g: CanvasGradient;
  if ("lin" in p) g = ctx.createLinearGradient(...p.lin);
  else g = ctx.createRadialGradient(p.rad[0], p.rad[1], p.rad[2], p.rad[0], p.rad[1], p.rad[3]);
  for (const [o, c] of p.stops) g.addColorStop(Math.min(1, Math.max(0, o)), c);
  return g;
}
const setShadow = (ctx: CanvasRenderingContext2D, s?: Shadow) => {
  if (!s) return;
  ctx.shadowColor = s.color;
  ctx.shadowBlur = s.blur;
  ctx.shadowOffsetX = s.x ?? 0;
  ctx.shadowOffsetY = s.y ?? 0;
};
function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
let noise: HTMLCanvasElement | null = null;
function noiseCanvas() {
  if (noise) return noise;
  noise = document.createElement("canvas");
  noise.width = noise.height = 256;
  const c = noise.getContext("2d")!;
  const d = c.createImageData(256, 256);
  const r = rnd(7);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.floor(r() * 255);
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  c.putImageData(d, 0, 0);
  return noise;
}

// ───────── текст ─────────
function fontStr(el: TextEl, size: number) {
  return `${el.italic ? "italic " : ""}${el.weight} ${size}px "${FAMILY[el.font]}"`;
}
function measure(ctx: CanvasRenderingContext2D, s: string, ls: number) {
  return ctx.measureText(s).width + (ls ? ls * Math.max(0, [...s].length - 1) : 0);
}
/** Переносит текст по словам. null — не помещается в заданное число строк. */
function wrap(ctx: CanvasRenderingContext2D, text: string, w: number, ls: number, maxLines: number): string[] | null {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      if (measure(ctx, word, ls) > w) return null;
      const next = line ? line + " " + word : word;
      if (measure(ctx, next, ls) <= w) line = next;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out.length <= maxLines ? out : null;
}
export function layoutText(ctx: CanvasRenderingContext2D, el: TextEl, text: string) {
  const maxLines = el.lines ?? 1;
  const lh = el.lh ?? 1.12;
  const min = el.minSize ?? Math.max(10, el.size * 0.35);
  let size = el.size;
  for (;;) {
    ctx.font = fontStr(el, size);
    const ls = (el.ls ?? 0) * size;
    const lines = wrap(ctx, text, el.w, ls, maxLines);
    const height = lines ? size * (1 + (lines.length - 1) * lh) : Infinity;
    if (lines && height <= el.h + 0.5) return { size, lines, ls, lh, overflow: false };
    if (size <= min) {
      // крайний случай: рисуем минимальным кеглем и сообщаем, что не помещается
      const forced = wrap(ctx, text, el.w, ls, 99) ?? [text];
      return { size, lines: forced.slice(0, maxLines), ls, lh, overflow: true };
    }
    size = Math.max(min, size * 0.95);
  }
}
function drawText(ctx: CanvasRenderingContext2D, el: TextEl, text: string, color: Paint, rep: Report) {
  const lay = layoutText(ctx, el, text);
  rep.texts.push({ id: el.id, size: lay.size, overflow: lay.overflow });
  ctx.font = fontStr(el, lay.size);
  ctx.textBaseline = "alphabetic";
  const total = lay.size * (1 + (lay.lines.length - 1) * lay.lh);
  const va = el.valign ?? "middle";
  let top = va === "top" ? el.y : va === "bottom" ? el.y + el.h - total : el.y + (el.h - total) / 2;
  // базовая линия: кегль × 0.8 — заглавные Oswald/Montserrat не вылезают за рамку
  ctx.fillStyle = paint(ctx, color);
  if (el.skew) {
    const cy = el.y + el.h / 2;
    ctx.translate(0, cy);
    ctx.transform(1, 0, -Math.tan((el.skew * Math.PI) / 180), 1, 0, 0);
    ctx.translate(0, -cy);
  }
  setShadow(ctx, el.shadow);
  for (const line of lay.lines) {
    const w = measure(ctx, line, lay.ls);
    const al = el.align ?? "left";
    let x = al === "left" ? el.x : al === "right" ? el.x + el.w - w : el.x + (el.w - w) / 2;
    const y = top + lay.size * 0.8;
    const draw = (s: string, px: number) => {
      if (el.stroke) {
        ctx.save();
        ctx.shadowColor = "transparent";
        ctx.lineJoin = "round";
        ctx.strokeStyle = el.stroke.color;
        ctx.lineWidth = el.stroke.width;
        ctx.strokeText(s, px, y);
        ctx.restore();
      }
      if (color !== "transparent") ctx.fillText(s, px, y);
    };
    if (!lay.ls) draw(line, x);
    else
      for (const ch of line) {
        draw(ch, x);
        x += ctx.measureText(ch).width + lay.ls;
      }
    top += lay.size * lay.lh;
  }
}

// ───────── фото ─────────
function drawImage(ctx: CanvasRenderingContext2D, el: ImageEl, src: string | null, rep: Report) {
  const img = src ? imageReady(src) : null;
  if (!img || !img.naturalWidth) return;
  const iw = img.naturalWidth, ih = img.naturalHeight;
  let k = el.fit === "cover" ? Math.max(el.w / iw, el.h / ih) : Math.min(el.w / iw, el.h / ih);
  let capped = false;
  if (el.maxUp && k > el.maxUp) {
    k = el.maxUp;
    capped = true;
  }
  rep.images.push({ id: el.id, scale: k, capped });
  const dw = iw * k, dh = ih * k;
  const ax = el.ax ?? 0.5, ay = el.ay ?? 0.5;
  const dx = el.x + (el.w - dw) * ax, dy = el.y + (el.h - dh) * ay;
  const fade = el.fade;
  ctx.save();
  if (el.round !== undefined) {
    ctx.beginPath();
    if (el.round === "circle") ctx.arc(el.x + el.w / 2, el.y + el.h / 2, Math.min(el.w, el.h) / 2, 0, Math.PI * 2);
    else ctx.roundRect(el.x, el.y, el.w, el.h, el.round);
    ctx.clip();
  } else if (el.fit === "cover") {
    ctx.beginPath();
    ctx.rect(el.x, el.y, el.w, el.h);
    ctx.clip();
  }
  if (!fade) {
    setShadow(ctx, el.shadow);
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    // мягкое исчезание краёв: рисуем во временный холст и стираем края градиентом
    const bx = Math.max(el.x, dx), by = Math.max(el.y, dy);
    const bw = Math.min(el.x + el.w, dx + dw) - bx, bh = Math.min(el.y + el.h, dy + dh) - by;
    if (bw <= 0 || bh <= 0) return ctx.restore();
    const c = document.createElement("canvas");
    c.width = Math.ceil(bw);
    c.height = Math.ceil(bh);
    const g = c.getContext("2d")!;
    g.drawImage(img, dx - bx, dy - by, dw, dh);
    g.globalCompositeOperation = "destination-out";
    const edge = (x0: number, y0: number, x1: number, y1: number) => {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, "rgba(0,0,0,1)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, c.width, c.height);
    };
    if (fade.bottom) edge(0, c.height, 0, c.height * (1 - fade.bottom));
    if (fade.top) edge(0, 0, 0, c.height * fade.top);
    if (fade.left) edge(0, 0, c.width * fade.left, 0);
    if (fade.right) edge(c.width, 0, c.width * (1 - fade.right), 0);
    setShadow(ctx, el.shadow);
    ctx.drawImage(c, bx, by);
  }
  ctx.restore();
}

// ───────── эффекты ─────────
function drawFx(ctx: CanvasRenderingContext2D, el: Extract<El, { t: "fx" }>) {
  const { x, y, w, h } = el;
  const color = el.color ?? "#ffffff";
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  switch (el.fx) {
    case "grain": {
      const pat = ctx.createPattern(noiseCanvas(), "repeat")!;
      ctx.globalAlpha *= el.amount ?? 0.08;
      ctx.globalCompositeOperation = el.blend ?? "overlay";
      ctx.fillStyle = pat;
      ctx.fillRect(x, y, w, h);
      break;
    }
    case "vignette": {
      const g = ctx.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.25, x + w / 2, y + h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${el.amount ?? 0.7})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      break;
    }
    case "stripes": {
      const s = el.size ?? 28;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(((el.angle ?? -30) * Math.PI) / 180);
      ctx.fillStyle = color;
      const R = Math.hypot(w, h);
      for (let i = -R; i < R; i += s) ctx.fillRect(i, -R, s * (el.amount ?? 0.35), R * 2);
      break;
    }
    case "halftone": {
      // точки растут от одного края к другому
      const s = el.size ?? 22;
      const a = ((el.angle ?? 0) * Math.PI) / 180;
      const ux = Math.cos(a), uy = Math.sin(a);
      ctx.fillStyle = color;
      for (let j = 0; j <= h / s + 1; j++)
        for (let i = 0; i <= w / s + 1; i++) {
          const px = x + i * s + (j % 2 ? s / 2 : 0), py = y + j * s;
          const t = ((px - x) / w) * ux + ((py - y) / h) * uy;
          const r = (s / 2) * Math.max(0, Math.min(1, ux + uy >= 0 ? t : 1 + t)) * (el.amount ?? 0.9);
          if (r > 0.4) {
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      break;
    }
    case "dots": {
      const s = el.size ?? 24;
      ctx.fillStyle = color;
      for (let j = 0; j <= h / s; j++)
        for (let i = 0; i <= w / s; i++) {
          ctx.beginPath();
          ctx.arc(x + i * s + s / 2, y + j * s + s / 2, (el.amount ?? 2), 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    }
    case "lines": {
      const r = rnd(el.seed ?? 3);
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(((el.angle ?? -12) * Math.PI) / 180);
      ctx.fillStyle = color;
      const n = el.amount ?? 26;
      for (let i = 0; i < n; i++) {
        const ly = (r() - 0.5) * h * 1.3, lx = (r() - 0.5) * w * 1.2, lw = w * (0.15 + r() * 0.45), th = 1 + r() * (el.size ?? 5);
        ctx.globalAlpha = 0.25 + r() * 0.75;
        ctx.fillRect(lx - lw / 2, ly, lw, th);
      }
      break;
    }
    case "grid": {
      const s = el.size ?? 90;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = x; i <= x + w; i += s) (ctx.moveTo(i + 0.5, y), ctx.lineTo(i + 0.5, y + h));
      for (let j = y; j <= y + h; j += s) (ctx.moveTo(x, j + 0.5), ctx.lineTo(x + w, j + 0.5));
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

// ───────── границы элемента (для выбора мышью и проверки «за краем») ─────────
function bounds(el: El): Box {
  if (el.t === "poly") {
    const xs = el.pts.map((p) => p[0]), ys = el.pts.map((p) => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  return { x: el.x, y: el.y, w: el.w, h: el.h };
}
const union = (a: Box | undefined, b: Box): Box =>
  !a ? b : { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) };

/** Центр слоя без правок — от него считается масштаб. */
export function layerCenters(els: El[]) {
  const m = new Map<string, Box>();
  for (const el of els) if (el.layer) m.set(el.layer, union(m.get(el.layer), bounds(el)));
  return m;
}

// ───────── главный рисовальщик ─────────
export function render(ctx: CanvasRenderingContext2D, W: number, H: number, els: El[], d: Pick<Design, "ov" | "bg">): Report {
  const rep: Report = { texts: [], images: [], layers: new Map() };
  const centers = layerCenters(els);
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  for (const el of els) {
    const lo: Ov = (el.layer && d.ov[el.layer]) || {};
    const eo: Ov = (el.layer !== el.id && d.ov[el.id]) || {};
    if (lo.hidden || eo.hidden) continue;
    ctx.save();
    ctx.globalAlpha = el.opacity ?? 1;
    if (el.blend) ctx.globalCompositeOperation = el.blend;
    // правки пользователя: сдвиг и масштаб относительно центра слоя
    const c = el.layer ? centers.get(el.layer) : undefined;
    const s = lo.s ?? 1, dx = (lo.dx ?? 0) * W, dy = (lo.dy ?? 0) * H;
    if (c && (s !== 1 || dx || dy)) {
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      ctx.translate(cx + dx, cy + dy);
      ctx.scale(s, s);
      ctx.translate(-cx, -cy);
    }
    if (el.layer && c) {
      const b = bounds(el), cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      const tb = { x: cx + dx + (b.x - cx) * s, y: cy + dy + (b.y - cy) * s, w: b.w * s, h: b.h * s };
      rep.layers.set(el.layer, union(rep.layers.get(el.layer), tb));
    }
    if (el.rot) {
      const b = bounds(el);
      ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
      ctx.rotate((el.rot * Math.PI) / 180);
      ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
    }
    const ov = { ...lo, ...eo };
    switch (el.t) {
      case "rect": {
        // фон постера: своя картинка или свой цвет
        if (el.id === "bg" && d.bg.image && imageReady(d.bg.image)) {
          drawImage(ctx, { t: "image", id: "bg-img", x: 0, y: 0, w: W, h: H, src: d.bg.image, fit: "cover" }, d.bg.image, rep);
          ctx.fillStyle = `rgba(0,0,0,${d.bg.dim})`;
          ctx.fillRect(0, 0, W, H);
          break;
        }
        ctx.fillStyle = paint(ctx, el.id === "bg" && d.bg.color ? d.bg.color : (ov.color ?? el.fill));
        setShadow(ctx, el.shadow);
        if (el.skew) {
          const cy = el.y + el.h / 2;
          ctx.translate(0, cy);
          ctx.transform(1, 0, -Math.tan((el.skew * Math.PI) / 180), 1, 0, 0);
          ctx.translate(0, -cy);
        }
        ctx.beginPath();
        if (el.r) ctx.roundRect(el.x, el.y, el.w, el.h, el.r);
        else ctx.rect(el.x, el.y, el.w, el.h);
        if (el.fill !== "transparent") ctx.fill();
        if (el.stroke) {
          ctx.shadowColor = "transparent";
          ctx.strokeStyle = el.stroke.color;
          ctx.lineWidth = el.stroke.width;
          ctx.stroke();
        }
        break;
      }
      case "poly": {
        ctx.fillStyle = paint(ctx, ov.color ?? el.fill);
        ctx.beginPath();
        el.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "text": {
        const txt = ov.text ?? el.text;
        const t = el.upper ? txt.toUpperCase() : txt;
        if (t.trim()) drawText(ctx, el, t, ov.color ?? el.color, rep);
        break;
      }
      case "image":
        drawImage(ctx, el, ov.src ?? el.src, rep);
        break;
      case "fx":
        drawFx(ctx, el);
        break;
    }
    ctx.restore();
  }
  ctx.restore();
  return rep;
}

/** Логотипы спонсоров в отведённой полосе (одинаковая высота, по центру). */
export function sponsorEls(box: Box, logos: string[], layer = "sponsors"): El[] {
  const n = logos.length;
  if (!n) return [];
  const gap = box.h * 0.5;
  const cell = Math.min(box.h * 2.6, (box.w - gap * (n - 1)) / n);
  const total = cell * n + gap * (n - 1);
  return logos.map((src, i) => ({
    t: "image" as const,
    id: `sponsor${i}`,
    layer,
    x: box.x + (box.w - total) / 2 + i * (cell + gap),
    y: box.y,
    w: cell,
    h: box.h,
    src,
    fit: "contain" as const,
  }));
}
