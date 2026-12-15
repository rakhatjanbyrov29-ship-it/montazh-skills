import * as THREE from "three";
import { FIELD } from "./layout";

// Все текстуры процедурные (рисуются в canvas при загрузке): сайт не тянет
// файлы из интернета и весит мало. Для PBR рядом с цветом делаются карты
// нормалей и шероховатости.

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: true })!] as const;
};
const tex = (c: HTMLCanvasElement, srgb = true, repeat = false) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

/** Детерминированный генератор случайных чисел. */
export function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** Плавный «облачный» шум: несколько октав размытых случайных точек. */
function fbm(g: CanvasRenderingContext2D, w: number, h: number, r: () => number, octaves: [number, number][]) {
  for (const [size, alpha] of octaves) {
    const n = Math.round((w * h) / (size * size)) * 2;
    for (let i = 0; i < n; i++) {
      const v = r() < 0.5 ? 0 : 255;
      g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
      const x = r() * w, y = r() * h;
      g.beginPath();
      g.arc(x, y, size * (0.4 + r() * 0.6), 0, Math.PI * 2);
      g.fill();
      // бесшовность: повторить у краёв
      if (x < size) g.fillRect(x + w - size * 0.5, y - size * 0.5, size, size);
      if (y < size) g.fillRect(x - size * 0.5, y + h - size * 0.5, size, size);
    }
  }
}

/** Карта нормалей из карты высот (оператор Собеля). */
function normalFromHeight(src: HTMLCanvasElement, strength: number) {
  const w = src.width, h = src.height;
  const d = src.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const H = (x: number, y: number) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  g.putImageData(out, 0, 0);
  return tex(c, false, true);
}

/** Набор PBR-карт для повторяющейся поверхности. */
export interface PBRSet { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap?: THREE.Texture }

const setRepeat = (s: PBRSet, x: number, y = x) => {
  for (const t of [s.map, s.normalMap, s.roughnessMap]) t?.repeat.set(x, y);
  return s;
};

/** Шумная поверхность: асфальт, бетон, сухая земля, газон. */
export function surfacePBR(base: string, variance: number, seed: number, normalStrength = 2, size = 512, grain = 0.07) {
  const r = rng(seed);
  const [h, gh] = canvas(size, size);
  gh.fillStyle = "#808080";
  gh.fillRect(0, 0, size, size);
  fbm(gh, size, size, r, [
    [64, 0.05],
    [16, 0.06],
    [3, grain],
  ]);
  const [c, g] = canvas(size, size);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.globalAlpha = variance;
  g.globalCompositeOperation = "overlay";
  g.drawImage(h, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  return { map: tex(c, true, true), normalMap: normalFromHeight(h, normalStrength) } as PBRSet;
}

/** Плитка площади: крупные серые гранитные плиты с тонкими швами (как на фото). */
export function pavingPBR() {
  const S = 512, r = rng(77);
  const [c, g] = canvas(S, S);
  const [h, gh] = canvas(S, S);
  const tiles = 4, ts = S / tiles;
  gh.fillStyle = "#000";
  gh.fillRect(0, 0, S, S);
  for (let y = 0; y < tiles; y++)
    for (let x = 0; x < tiles * 2; x++) {
      const off = y % 2 ? ts / 2 : 0;
      const px = (x * ts) / 2 + off, w = ts / 2;
      const k = 118 + Math.floor(r() * 30);
      g.fillStyle = `rgb(${k},${k - 4},${k - 10})`;
      g.fillRect(px % S, y * ts, w, ts);
      gh.fillStyle = "#c8c8c8";
      gh.fillRect((px % S) + 2, y * ts + 2, w - 4, ts - 4);
    }
  fbm(g, S, S, r, [
    [12, 0.04],
    [2, 0.06],
  ]);
  g.strokeStyle = "rgba(60,58,55,0.55)";
  g.lineWidth = 2;
  for (let y = 0; y <= tiles; y++) {
    g.beginPath();
    g.moveTo(0, y * ts);
    g.lineTo(S, y * ts);
    g.stroke();
  }
  return { map: tex(c, true, true), normalMap: normalFromHeight(h, 3) } as PBRSet;
}

/** Искусственный газон: полосы стрижки и разметка FIFA (105×68) + мелкая нормаль ворса. */
export function pitchPBR() {
  const S = 16; // px на метр
  const [c, g] = canvas(FIELD.length * S, FIELD.width * S);
  const stripes = 20;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? "#2f7a2a" : "#3a8a31";
    g.fillRect((i * c.width) / stripes, 0, c.width / stripes + 1, c.height);
  }
  const r = rng(5);
  // износ у ворот и в центре
  const wear = (x: number, y: number, rad: number, a: number) => {
    const grd = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, rad * S);
    grd.addColorStop(0, `rgba(120,140,70,${a})`);
    grd.addColorStop(1, "rgba(120,140,70,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, c.width, c.height);
  };
  wear(4, FIELD.width / 2, 9, 0.18);
  wear(FIELD.length - 4, FIELD.width / 2, 9, 0.18);
  wear(FIELD.length / 2, FIELD.width / 2, 12, 0.08);
  for (let i = 0; i < 30000; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? "10,40,12" : "150,200,120"},0.05)`;
    g.fillRect(r() * c.width, r() * c.height, 2, 2);
  }
  g.strokeStyle = "rgba(244,247,242,0.95)";
  g.lineWidth = 0.12 * S;
  const m = (v: number) => v * S;
  const L = FIELD.length, W = FIELD.width;
  const inset = 0.06;
  g.strokeRect(m(inset), m(inset), m(L - 2 * inset), m(W - 2 * inset));
  g.beginPath();
  g.moveTo(m(L / 2), m(0));
  g.lineTo(m(L / 2), m(W));
  g.stroke();
  g.beginPath();
  g.arc(m(L / 2), m(W / 2), m(9.15), 0, Math.PI * 2);
  g.stroke();
  const dot = (x: number, y: number) => {
    g.beginPath();
    g.arc(m(x), m(y), m(0.18), 0, Math.PI * 2);
    g.fillStyle = "#f4f7f2";
    g.fill();
  };
  dot(L / 2, W / 2);
  for (const side of [0, 1]) {
    const x0 = side ? L : 0, s = side ? -1 : 1;
    g.strokeRect(m(Math.min(x0, x0 + s * 16.5)), m(W / 2 - 20.16), m(16.5), m(40.32));
    g.strokeRect(m(Math.min(x0, x0 + s * 5.5)), m(W / 2 - 9.16), m(5.5), m(18.32));
    dot(x0 + s * 11, W / 2);
    g.beginPath();
    const a = Math.acos(5.5 / 9.15);
    if (side) g.arc(m(L - 11), m(W / 2), m(9.15), Math.PI - a, Math.PI + a);
    else g.arc(m(11), m(W / 2), m(9.15), -a, a);
    g.stroke();
    for (const cy of [0, W]) {
      g.beginPath();
      g.arc(m(x0), m(cy), m(1), 0, Math.PI * 2);
      g.stroke();
    }
  }
  const map = tex(c);
  // ворс: мелкий шум, повторяется много раз
  const [h, gh] = canvas(256, 256);
  gh.fillStyle = "#808080";
  gh.fillRect(0, 0, 256, 256);
  fbm(gh, 256, 256, rng(9), [
    [6, 0.1],
    [1.5, 0.25],
  ]);
  const normalMap = normalFromHeight(h, 1.6);
  normalMap.repeat.set(70, 45);
  return { map, normalMap } as PBRSet;
}

/** Сетка ворот: прозрачная текстура для alphaTest. */
export function netTexture() {
  const [c, g] = canvas(256, 256);
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 2.5;
  const n = 16, s = 256 / n;
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s, 256);
    g.moveTo(0, i * s);
    g.lineTo(256, i * s);
    g.stroke();
  }
  return tex(c, true, true);
}

/** Золотой фальцевый металл крыши: рёбра (нормаль) + лёгкая неравномерность тона и блеска. */
export function roofPBR() {
  const W = 1024, H = 64;
  const [h, gh] = canvas(W, H);
  for (let x = 0; x < W; x++) {
    const p = (x % 16) / 16; // 64 фальца на текстуру
    const v = p < 0.12 ? 1 : p < 0.2 ? 0.55 : 0.5;
    const k = Math.round(v * 255);
    gh.fillStyle = `rgb(${k},${k},${k})`;
    gh.fillRect(x, 0, 1, H);
  }
  const normalMap = normalFromHeight(h, 2.5);
  const [c, g] = canvas(W, H);
  g.fillStyle = "#c79d4c";
  g.fillRect(0, 0, W, H);
  const r = rng(31);
  for (let x = 0; x < W; x += 16) {
    g.fillStyle = `rgba(${r() < 0.5 ? "255,235,170" : "120,80,30"},${0.05 + r() * 0.06})`;
    g.fillRect(x, 0, 16, H);
  }
  const [rc, rg] = canvas(W, H);
  for (let x = 0; x < W; x++) {
    const k = Math.round(90 + 40 * Math.sin(x * 0.37) * Math.sin(x * 0.051) + (x % 16 < 2 ? 30 : 0));
    rg.fillStyle = `rgb(${k},${k},${k})`;
    rg.fillRect(x, 0, 1, H);
  }
  return { map: tex(c, true, true), normalMap, roughnessMap: tex(rc, false, true) } as PBRSet;
}

/** Стеклянная стена с импостами (u — по кругу, v — по высоте). Отдельно — ночное свечение изнутри. */
export function curtainWallTextures() {
  const W = 256, H = 512;
  const [c, g] = canvas(W, H);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, "#1a2a36");
  grd.addColorStop(1, "#0b1218");
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  const [rc, rg] = canvas(W, H);
  rg.fillStyle = "#141414";
  rg.fillRect(0, 0, W, H);
  const [e, ge] = canvas(W, H);
  ge.fillStyle = "#000";
  ge.fillRect(0, 0, W, H);
  const r = rng(3);
  // 4 панели по ширине, 4 этажа по высоте
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = (i * W) / 4, y = (j * H) / 4;
      if (r() < 0.55) {
        const lg = ge.createLinearGradient(0, y, 0, y + H / 4);
        lg.addColorStop(0, "rgba(255,200,130,0.9)");
        lg.addColorStop(1, "rgba(255,170,90,0.35)");
        ge.fillStyle = lg;
        ge.fillRect(x, y, W / 4, H / 4);
      }
    }
  g.fillStyle = "#3a3d40";
  rg.fillStyle = "#9a9a9a";
  for (let i = 0; i <= 4; i++) {
    g.fillRect((i * W) / 4 - 3, 0, 6, H);
    rg.fillRect((i * W) / 4 - 3, 0, 6, H);
    ge.clearRect((i * W) / 4 - 3, 0, 6, H);
    ge.fillStyle = "#000";
    ge.fillRect((i * W) / 4 - 3, 0, 6, H);
  }
  for (let j = 0; j <= 4; j++) {
    g.fillRect(0, (j * H) / 4 - 4, W, 8);
    rg.fillRect(0, (j * H) / 4 - 4, W, 8);
    ge.fillStyle = "#000";
    ge.fillRect(0, (j * H) / 4 - 4, W, 8);
  }
  return { map: tex(c, true, true), roughnessMap: tex(rc, false, true), emissiveMap: tex(e, true, true) };
}

/** Серые фасадные кассеты за трибунами (вертикальные швы, как на фото). */
export function claddingPBR() {
  const W = 512, H = 512;
  const [c, g] = canvas(W, H);
  const [h, gh] = canvas(W, H);
  g.fillStyle = "#c9cdd0";
  g.fillRect(0, 0, W, H);
  gh.fillStyle = "#a0a0a0";
  gh.fillRect(0, 0, W, H);
  const r = rng(12);
  for (let x = 0; x < W; x += 64) {
    const k = 196 + Math.floor(r() * 14);
    g.fillStyle = `rgb(${k},${k + 3},${k + 6})`;
    g.fillRect(x + 1, 0, 62, H);
    gh.fillStyle = "#202020";
    gh.fillRect(x, 0, 2, H);
  }
  for (let y = 0; y < H; y += 256) {
    gh.fillStyle = "#202020";
    gh.fillRect(0, y, W, 2);
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.fillRect(0, y, W, 2);
  }
  return { map: tex(c, true, true), normalMap: normalFromHeight(h, 2) } as PBRSet;
}

/** Табличка сектора как на стадионе: «SEKTOR B4» со стрелкой. */
export function sectorSignTexture(id: string) {
  const [c, g] = canvas(256, 320);
  g.fillStyle = "#1d4f6b";
  g.beginPath();
  g.roundRect(8, 8, 240, 304, 18);
  g.fill();
  g.strokeStyle = "#e9eef2";
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = "#e9eef2";
  g.textAlign = "center";
  g.font = "600 40px Oswald, Arial, sans-serif";
  g.fillText("SEKTOR", 128, 70);
  g.font = "700 130px Oswald, Arial, sans-serif";
  g.fillText(id, 128, 215);
  g.beginPath();
  g.moveTo(88, 250);
  g.lineTo(168, 250);
  g.lineTo(128, 290);
  g.closePath();
  g.fill();
  return tex(c);
}

/** Столы прессы с надписью PRESS. */
export function pressTexture() {
  const [c, g] = canvas(512, 128);
  g.fillStyle = "#f1f2f3";
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = "#1f2b4d";
  g.font = "700 64px Montserrat, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("PRESS", 256, 68);
  return tex(c, true, true);
}

/** Светодиодная сетка: пиксели экрана заметны вблизи. */
function ledMask(g: CanvasRenderingContext2D, w: number, h: number, pitch: number) {
  g.fillStyle = "rgba(0,0,0,0.42)";
  for (let x = 0; x < w; x += pitch) g.fillRect(x, 0, Math.max(1, pitch * 0.28), h);
  for (let y = 0; y < h; y += pitch) g.fillRect(0, y, w, Math.max(1, pitch * 0.28));
}

/** Табло: счёт, время матча и логотип клуба (логотип без изменений). */
export function scoreboardTexture(logo: HTMLImageElement | null) {
  const W = 1280, H = 560;
  const [c, g] = canvas(W, H);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, "#1b0507");
  grd.addColorStop(1, "#050506");
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#d71920";
  g.fillRect(0, 0, W, 60);
  g.fillStyle = "#ffffff";
  g.font = "700 40px Oswald, Arial, sans-serif";
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText("KAISAR ARENA  ·  ҚЫЗЫЛОРДА", 36, 31);
  g.textAlign = "right";
  g.fillText("90:00", W - 36, 31);
  if (logo) {
    g.save();
    g.beginPath();
    g.roundRect(60, 110, 320, 320, 24);
    g.clip();
    g.drawImage(logo, 60, 110, 320, 320);
    g.restore();
  }
  g.textAlign = "center";
  g.fillStyle = "#ffffff";
  g.font = "700 190px Oswald, Arial, sans-serif";
  g.fillText("0 : 0", 830, 280);
  g.font = "600 52px Oswald, Arial, sans-serif";
  g.fillStyle = "#e6c36a";
  g.fillText("ҚАЙСАР", 650, 440);
  g.fillStyle = "#dfe3e8";
  g.fillText("ҚОНАҚТАР", 1010, 440);
  g.fillStyle = "#d71920";
  g.fillRect(0, H - 22, W, 22);
  ledMask(g, W, H, 5);
  return tex(c);
}

/** Светодиодные рекламные борта по периметру поля. */
export function ledBoardTexture() {
  const W = 2048, H = 64;
  const [c, g] = canvas(W, H);
  const parts = ["FC KAISAR", "KAISAR ARENA", "ҚЫЗЫЛОРДА", "ҚАЙСАР"];
  const seg = W / parts.length;
  parts.forEach((p, i) => {
    g.fillStyle = i % 2 ? "#0d0d10" : "#c8141b";
    g.fillRect(i * seg, 0, seg, H);
    g.fillStyle = i % 2 ? "#e6c36a" : "#ffffff";
    g.font = "700 40px Oswald, Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(p, i * seg + seg / 2, H / 2 + 2);
  });
  ledMask(g, W, H, 4);
  return tex(c, true, true);
}

/** Жилые дома Кызылорды: кирпич или панели, окна с рамами, балконы; ночью часть окон светится. */
export function buildingTextures(kind: "brick" | "panel" | "beige", floors: number, cols: number, seed: number) {
  const W = 512, H = Math.min(1024, Math.round((W * floors * 3) / (cols * 3.2)) * 2);
  const [c, g] = canvas(W, H);
  const [e, ge] = canvas(W, H);
  const [rc, rg] = canvas(W, H);
  const r = rng(seed);
  const base = kind === "brick" ? "#b06a4a" : kind === "beige" ? "#cdb08c" : "#e7e8ea";
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  rg.fillStyle = "#e0e0e0";
  rg.fillRect(0, 0, W, H);
  if (kind === "brick") {
    // кладка
    for (let y = 0; y < H; y += 4)
      for (let x = (y / 4) % 2 ? -6 : 0; x < W; x += 12) {
        const k = r();
        g.fillStyle = `rgba(${k < 0.5 ? "90,35,20" : "220,150,110"},${0.08 + r() * 0.1})`;
        g.fillRect(x, y, 11, 3);
      }
  } else {
    for (let i = 0; i < 6000; i++) {
      g.fillStyle = `rgba(0,0,0,${r() * 0.04})`;
      g.fillRect(r() * W, r() * H, 3, 3);
    }
  }
  ge.fillStyle = "#000";
  ge.fillRect(0, 0, W, H);
  const fh = H / floors, cw = W / cols;
  for (let f = 0; f < floors; f++) {
    if (kind === "panel") {
      g.fillStyle = "rgba(40,90,150,0.35)";
      g.fillRect(0, f * fh + fh * 0.82, W, fh * 0.1);
    }
    for (let k = 0; k < cols; k++) {
      const balcony = kind !== "beige" && k % 4 === 1;
      const x = k * cw + cw * 0.2, y = f * fh + fh * 0.22, w = cw * 0.6, hh = fh * 0.55;
      g.fillStyle = "#f2f2ee";
      g.fillRect(x - 2, y - 2, w + 4, hh + 4);
      const sky = g.createLinearGradient(0, y, 0, y + hh);
      sky.addColorStop(0, "#7d8f9c");
      sky.addColorStop(1, "#26303a");
      g.fillStyle = sky;
      g.fillRect(x, y, w, hh);
      g.fillStyle = "#f2f2ee";
      g.fillRect(x + w / 2 - 1, y, 2, hh);
      rg.fillStyle = "#202020";
      rg.fillRect(x, y, w, hh);
      if (balcony) {
        g.fillStyle = kind === "brick" ? "rgba(235,230,220,0.95)" : "rgba(200,210,220,0.95)";
        g.fillRect(x - cw * 0.1, y + hh * 0.55, w + cw * 0.2, hh * 0.5);
        g.fillStyle = "rgba(0,0,0,0.2)";
        g.fillRect(x - cw * 0.1, y + hh * 0.55, w + cw * 0.2, 2);
      }
      if (r() < 0.42) {
        ge.fillStyle = r() < 0.7 ? "#ffc874" : "#fff1d6";
        ge.fillRect(x, y, w, balcony ? hh * 0.55 : hh);
      }
    }
  }
  // цоколь
  g.fillStyle = "rgba(60,55,50,0.45)";
  g.fillRect(0, H - fh * 0.18, W, fh * 0.18);
  return { map: tex(c), emissiveMap: tex(e), roughnessMap: tex(rc, false) };
}

/** Логотип для настенных панелей — картинка как есть, без изменений. */
export function imageTexture(img: HTMLImageElement) {
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export { setRepeat };

/** Микрофактура литого пластика (лёгкая «шагрень») — карта нормалей. */
export function plasticNormal() {
  const N = 128;
  const h = new Float32Array(N * N);
  const r = rng(77);
  for (let i = 0; i < N * N; i++) h[i] = r();
  // размытие: мелкое зерно без резких точек
  const b = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let a = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += h[((y + dy + N) % N) * N + ((x + dx + N) % N)];
      b[y * N + x] = a / 9;
    }
  const [c, g] = canvas(N, N);
  const img = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = Math.round(b[i] * 255);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = normalFromHeight(c, 1.4);
  t.repeat.set(5, 5);
  return t;
}
