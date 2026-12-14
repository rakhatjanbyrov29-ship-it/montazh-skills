import * as THREE from "three";
import { FIELD } from "./layout";

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
};
const tex = (c: HTMLCanvasElement, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** Поле: полосы скоса и разметка по правилам FIFA (105×68). */
export function pitchTexture() {
  const S = 20; // px на метр
  const [c, g] = canvas(FIELD.length * S, FIELD.width * S);
  const stripes = 18;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? "#3f9a35" : "#4aa83c";
    g.fillRect((i * c.width) / stripes, 0, c.width / stripes + 1, c.height);
  }
  // лёгкий шум травы
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? "20,60,20" : "140,200,110"},0.06)`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }
  g.strokeStyle = "#f4f7f2";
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
  return tex(c);
}

/** Сетка ворот: прозрачная текстура для alphaTest. */
export function netTexture() {
  const [c, g] = canvas(256, 256);
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 3;
  const n = 16, s = 256 / n;
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s, 256);
    g.moveTo(0, i * s);
    g.lineTo(256, i * s);
    g.stroke();
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Рёбра профнастила крыши (u — по кругу, v — от проёма к краю). */
export function roofRibTexture() {
  const [c, g] = canvas(1024, 16);
  for (let x = 0; x < 1024; x++) {
    const v = 0.5 + 0.5 * Math.cos((x / 1024) * Math.PI * 2 * 64);
    const k = Math.round(205 + v * 50);
    g.fillStyle = `rgb(${k},${k},${k})`;
    g.fillRect(x, 0, 1, 16);
  }
  const t = tex(c, false);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  return t;
}

/** Светлые панели стен за трибунами. */
export function panelTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = "#d8dbdd";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#b7bcc0";
  g.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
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
  return tex(c);
}

/** Табло: счёт и логотип клуба (логотип без изменений). */
export function scoreboardTexture(logo: HTMLImageElement | null) {
  const [c, g] = canvas(1024, 460);
  const grd = g.createLinearGradient(0, 0, 0, 460);
  grd.addColorStop(0, "#1a0406");
  grd.addColorStop(1, "#050506");
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 460);
  g.fillStyle = "#d71920";
  g.fillRect(0, 0, 1024, 14);
  g.fillRect(0, 446, 1024, 14);
  if (logo) g.drawImage(logo, 40, 70, 300, 300);
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.font = "700 150px Oswald, Arial, sans-serif";
  g.fillText("0 : 0", 680, 270);
  g.font = "600 56px Oswald, Arial, sans-serif";
  g.fillStyle = "#c9a24a";
  g.fillText("KAISAR ARENA", 680, 110);
  g.fillStyle = "#e8e8e8";
  g.font = "500 44px Montserrat, Arial, sans-serif";
  g.fillText("ҚАЙСАР  ·  ҚОНАҚТАР", 680, 370);
  return tex(c);
}

/** Кирпичные жилые дома Кызылорды: фасад с окнами и вариант для ночной подсветки. */
export function buildingTextures(floors: number, cols: number, base: string, seed: number) {
  const W = 512, H = Math.round((512 * floors) / Math.max(cols / 2.2, 1));
  const [c, g] = canvas(W, Math.min(H, 1024));
  const [e, ge] = canvas(W, Math.min(H, 1024));
  const h = c.height;
  g.fillStyle = base;
  g.fillRect(0, 0, W, h);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? "60,20,10" : "255,230,200"},0.05)`;
    g.fillRect(Math.random() * W, Math.random() * h, 3, 2);
  }
  ge.fillStyle = "#000";
  ge.fillRect(0, 0, W, h);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const fh = h / floors, cw = W / cols;
  for (let f = 0; f < floors; f++)
    for (let k = 0; k < cols; k++) {
      const x = k * cw + cw * 0.22, y = f * fh + fh * 0.25, w = cw * 0.56, hh = fh * 0.5;
      g.fillStyle = "#2c3338";
      g.fillRect(x, y, w, hh);
      g.fillStyle = "rgba(170,200,220,0.35)";
      g.fillRect(x, y, w, hh * 0.45);
      g.fillStyle = "rgba(255,255,255,0.5)";
      g.fillRect(x - 2, y + hh, w + 4, 3);
      if (r() < 0.45) {
        ge.fillStyle = r() < 0.7 ? "#ffcf7a" : "#fff1d0";
        ge.fillRect(x, y, w, hh);
      }
    }
  return { map: tex(c), emissive: tex(e) };
}
