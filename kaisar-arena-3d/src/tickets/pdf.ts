/**
 * Электронный билет в PDF — целиком в браузере, без внешних сервисов и библиотек.
 * Каждый билет рисуется на холсте (фирменные цвета KAISAR ARENA, логотип, QR-код)
 * и кладётся в PDF отдельной страницей 105 × 200 мм.
 */
import qrcode from "qrcode-generator";
import logoUrl from "../assets/fc-kaysar-logo.jpg";

export interface TicketView {
  title: string; // KAISAR ARENA
  city: string;
  badge: string; // ТЕСТОВАЯ ОПЛАТА
  home: { name: string; color: string };
  away: { name: string; color: string };
  round: string;
  date: string;
  time: string;
  labels: { date: string; time: string; gate: string; sector: string; row: string; seat: string; holder: string; price: string; ticket: string; order: string };
  gate: string;
  sector: string;
  row: string;
  seat: string;
  holder: string;
  price: string;
  ticketCode: string;
  orderCode: string;
  qr: string;
  note: string; // «Покажите QR-код на входе…»
  used?: string; // «Использован 12.03 18:05» — если билет уже прошёл контроль
}

const W = 1050;
const H = 2000;
const RED = "#d71920";
const GOLD = "#e6c879";
const INK = "#f5f5f3";
const MUTED = "rgba(245,245,243,0.62)";
const BG = "#111014";

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

/** Текст, уменьшенный до нужной ширины. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, weight: string, family: string) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    s -= 2;
  } while (s > 14);
  ctx.fillText(text, x, y);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

async function drawTicket(t: TicketView, logo: HTMLImageElement): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const M = "Montserrat, system-ui, sans-serif";
  const O = "Oswald, Montserrat, sans-serif";

  // фон и рамка
  ctx.fillStyle = "#0b0b0d";
  ctx.fillRect(0, 0, W, H);
  roundRect(ctx, 30, 30, W - 60, H - 60, 44);
  ctx.fillStyle = BG;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(230,200,121,0.55)";
  ctx.stroke();

  // красная шапка
  ctx.save();
  roundRect(ctx, 30, 30, W - 60, 250, 44);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 30, W, 280);
  g.addColorStop(0, "#a5121a");
  g.addColorStop(1, RED);
  ctx.fillStyle = g;
  ctx.fillRect(30, 30, W - 60, 250);
  ctx.restore();
  ctx.save();
  roundRect(ctx, 80, 75, 160, 160, 32);
  ctx.clip();
  ctx.drawImage(logo, 80, 75, 160, 160);
  ctx.restore();
  ctx.textBaseline = "alphabetic";
  // отметка «тестовая оплата» — под названием, справа от города
  ctx.font = `800 24px ${M}`;
  const bw = ctx.measureText(t.badge).width + 40;
  ctx.fillStyle = "#fff";
  fitText(ctx, t.title, 275, 150, W - 80 - 275 - 20, 78, "700", O);
  ctx.font = `600 34px ${M}`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  const cityW = ctx.measureText(t.city).width;
  ctx.fillText(t.city, 278, 212);
  const bx = Math.max(278 + cityW + 24, W - 80 - bw);
  roundRect(ctx, bx, 176, bw, 50, 25);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.font = `800 24px ${M}`;
  ctx.fillText(t.badge, bx + 20, 210);

  // матч
  let y = 380;
  const bar = (color: string, yy: number) => {
    roundRect(ctx, 80, yy - 52, 14, 62, 7);
    ctx.fillStyle = color;
    ctx.fill();
  };
  bar(t.home.color, y);
  ctx.fillStyle = INK;
  fitText(ctx, t.home.name, 118, y, W - 200, 64, "700", O);
  y += 54;
  ctx.fillStyle = GOLD;
  ctx.font = `700 34px ${O}`;
  ctx.fillText("—", 118, y);
  y += 72;
  bar(t.away.color, y);
  ctx.fillStyle = INK;
  fitText(ctx, t.away.name, 118, y, W - 200, 64, "700", O);
  y += 56;
  ctx.fillStyle = MUTED;
  fitText(ctx, t.round, 80, y, W - 160, 32, "600", M);

  // дата и время
  y += 50;
  const cell = (x: number, yy: number, w: number, label: string, value: string, big = 52) => {
    roundRect(ctx, x, yy, w, 150, 24);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    ctx.fillStyle = MUTED;
    ctx.font = `600 26px ${M}`;
    ctx.fillText(label.toUpperCase(), x + 26, yy + 46);
    ctx.fillStyle = INK;
    fitText(ctx, value, x + 26, yy + 118, w - 52, big, "700", O);
  };
  cell(80, y, 560, t.labels.date, t.date, 50);
  cell(660, y, W - 740, t.labels.time, t.time, 56);

  // вход / сектор / ряд / место
  y += 175;
  const qw = (W - 160 - 3 * 20) / 4;
  cell(80, y, qw, t.labels.gate, t.gate, 70);
  cell(80 + (qw + 20), y, qw, t.labels.sector, t.sector, 70);
  cell(80 + 2 * (qw + 20), y, qw, t.labels.row, t.row, 70);
  cell(80 + 3 * (qw + 20), y, qw, t.labels.seat, t.seat, 70);

  // линия отрыва
  y += 190;
  ctx.fillStyle = "#0b0b0d";
  ctx.beginPath();
  ctx.arc(30, y, 34, 0, Math.PI * 2);
  ctx.arc(W - 30, y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.setLineDash([18, 16]);
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(84, y);
  ctx.lineTo(W - 84, y);
  ctx.stroke();
  ctx.setLineDash([]);

  // QR-код
  y += 50;
  const q = qrcode(0, "M");
  q.addData(t.qr);
  q.make();
  const n = q.getModuleCount();
  const box = 470;
  const qx = (W - box) / 2;
  roundRect(ctx, qx, y, box, box, 28);
  ctx.fillStyle = "#fff";
  ctx.fill();
  const cellPx = Math.floor((box - 60) / n);
  const off = qx + (box - cellPx * n) / 2;
  const offY = y + (box - cellPx * n) / 2;
  ctx.fillStyle = "#111";
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) ctx.fillRect(off + k * cellPx, offY + r * cellPx, cellPx, cellPx);
  if (t.used) {
    ctx.save();
    ctx.translate(W / 2, y + box / 2);
    ctx.rotate(-0.35);
    ctx.font = `700 46px ${O}`;
    const uw = ctx.measureText(t.used).width + 50;
    roundRect(ctx, -uw / 2, -42, uw, 84, 14);
    ctx.fillStyle = "rgba(215,25,32,0.92)";
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(t.used, 0, 16);
    ctx.restore();
  }

  // номер билета, заказ, владелец, цена
  y += box + 60;
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = `700 44px ${O}`;
  ctx.fillText(t.ticketCode, W / 2, y);
  ctx.fillStyle = MUTED;
  ctx.font = `600 26px ${M}`;
  ctx.fillText(`${t.labels.ticket}`, W / 2, y + 40);
  ctx.textAlign = "left";
  y += 96;
  const pair = (x: number, w: number, label: string, value: string) => {
    ctx.fillStyle = MUTED;
    ctx.font = `600 26px ${M}`;
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = INK;
    fitText(ctx, value, x, y + 50, w, 38, "700", M);
  };
  pair(80, 560, t.labels.holder, t.holder);
  pair(680, W - 760, t.labels.price, t.price);
  y += 96;
  pair(80, 560, t.labels.order, t.orderCode);

  // подсказка внизу
  ctx.fillStyle = MUTED;
  ctx.font = `500 26px ${M}`;
  const words = t.note.split(" ");
  let line = "";
  let ly = H - 80;
  const lines: string[] = [];
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > W - 160 && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  lines.push(line);
  ly = Math.max(ly - (lines.length - 1) * 36, y + 50 + 62);
  for (const l of lines) {
    ctx.fillText(l, 80, ly);
    ly += 36;
  }
  return c;
}

/** Минимальный PDF: по странице на картинку JPEG. */
function buildPdf(pages: { jpeg: Uint8Array; w: number; h: number }[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (p: Uint8Array | string) => {
    const b = typeof p === "string" ? enc.encode(p) : p;
    parts.push(b);
    size += b.length;
  };
  const obj = (id: number, body: (string | Uint8Array)[]) => {
    offsets[id] = size;
    push(`${id} 0 obj\n`);
    body.forEach(push);
    push("\nendobj\n");
  };
  // 105 × 200 мм в пунктах
  const PW = 297.64;
  const PH = 566.93;
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  obj(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  obj(2, [`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`]);
  pages.forEach((p, i) => {
    const page = 3 + i * 3;
    const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im${i} Do Q`;
    obj(page, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im${i} ${page + 2} 0 R >> >> /Contents ${page + 1} 0 R >>`]);
    obj(page + 1, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
    obj(page + 2, [`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, "\nendstream"]);
  });
  const xref = size;
  const count = 3 + pages.length * 3;
  let x = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let i = 1; i < count; i++) x += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

async function canvasJpeg(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("canvas"))), "image/jpeg", 0.92));
  return new Uint8Array(await blob.arrayBuffer());
}

/** Собрать PDF из билетов (страница на билет). */
export async function ticketsPdf(list: TicketView[]): Promise<Blob> {
  await Promise.all(["700 40px Oswald", "600 40px Montserrat", "700 40px Montserrat", "800 40px Montserrat", "500 40px Montserrat"].map((f) => document.fonts.load(f).catch(() => undefined)));
  const logo = await loadImage(logoUrl);
  const pages = [];
  for (const t of list) {
    const c = await drawTicket(t, logo);
    pages.push({ jpeg: await canvasJpeg(c), w: c.width, h: c.height });
  }
  return buildPdf(pages);
}

/** Скачать PDF. */
export async function downloadTicketsPdf(list: TicketView[], filename: string) {
  const blob = await ticketsPdf(list);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
