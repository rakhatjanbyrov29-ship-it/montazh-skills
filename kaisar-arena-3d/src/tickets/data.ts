/**
 * ТЕСТОВЫЕ данные продажи билетов: матчи, цены и занятость мест.
 * Ничего из этого не является официальным расписанием или ценами.
 * Позже эти функции заменит Supabase (таблицы matches, seat_prices, bookings),
 * интерфейс и 3D-сцена менять не придётся.
 */
import type { Lang } from "../lib/store";
import type { SectorConfig, Seat } from "../data/types";
import { STADIUM_CONFIG } from "../data/stadium.config";

export type L10n = Record<Lang, string>;

export interface Team {
  id: string;
  name: L10n;
  /** короткий код для монограммы (не логотип клуба) */
  short: string;
  color: string;
  ink: string;
  /** логотип, загруженный в админ-панели (иначе — встроенная эмблема клуба) */
  logo?: string | null;
}

export const TEAMS = {
  kaisar: { id: "kaisar", name: { kk: "Қайсар", ru: "Кайсар", en: "Kaisar" }, short: "KAI", color: "#d71920", ink: "#fff" },
  ordabasy: { id: "ordabasy", name: { kk: "Ордабасы", ru: "Ордабасы", en: "Ordabasy" }, short: "ORD", color: "#2563c9", ink: "#fff" },
  tobol: { id: "tobol", name: { kk: "Тобыл", ru: "Тобол", en: "Tobol" }, short: "TOB", color: "#1f8a46", ink: "#fff" },
  kairat: { id: "kairat", name: { kk: "Қайрат", ru: "Кайрат", en: "Kairat" }, short: "KRT", color: "#f2c21b", ink: "#17130a" },
  aktobe: { id: "aktobe", name: { kk: "Ақтөбе", ru: "Актобе", en: "Aktobe" }, short: "AKT", color: "#8f1d2c", ink: "#fff" },
  astana: { id: "astana", name: { kk: "Астана", ru: "Астана", en: "Astana" }, short: "AST", color: "#27a4dd", ink: "#fff" },
} satisfies Record<string, Team>;

export interface DemoMatch {
  id: string;
  home: Team;
  away: Team;
  /** местная дата и время Кызылорды */
  date: [number, number, number];
  time: string;
  competition: "league" | "cup";
  /** номер тура (лига) или стадия кубка */
  round: number | "qf";
  /** множитель цены */
  priceFactor: number;
  /** спрос 0..1: чем выше, тем больше занято мест */
  demand: number;
  big?: boolean;
  /** продажа закрыта (только в режиме Supabase) */
  closed?: boolean;
}

export const MATCHES: DemoMatch[] = [
  { id: "m1", home: TEAMS.kaisar, away: TEAMS.ordabasy, date: [2027, 3, 7], time: "17:00", competition: "league", round: 1, priceFactor: 1.2, demand: 0.62 },
  { id: "m2", home: TEAMS.kaisar, away: TEAMS.tobol, date: [2027, 3, 21], time: "18:00", competition: "league", round: 3, priceFactor: 1, demand: 0.38 },
  { id: "m3", home: TEAMS.kaisar, away: TEAMS.kairat, date: [2027, 4, 4], time: "19:00", competition: "league", round: 5, priceFactor: 1.5, demand: 0.82, big: true },
  { id: "m4", home: TEAMS.kaisar, away: TEAMS.aktobe, date: [2027, 4, 15], time: "18:30", competition: "cup", round: "qf", priceFactor: 1.1, demand: 0.5 },
  { id: "m5", home: TEAMS.kaisar, away: TEAMS.astana, date: [2027, 4, 25], time: "19:00", competition: "league", round: 8, priceFactor: 1.4, demand: 0.74, big: true },
];
export const matchById = new Map(MATCHES.map((m) => [m.id, m]));

/** Базовые цены зон; в режиме Supabase их задаёт администратор (таблица zone_prices). */
export const ZONE_BASE: Record<SectorConfig["zone"], number> = { general: 3000, main: 5000, "home-fans": 2000, "away-fans": 2500 };
/** Отдельные цены сектора на матч (`${matchId}|${sectorId}`), таблица price_overrides. */
let OVERRIDES = new Map<string, number>();
/** Постоянные базовые цены секторов (вместо цены зоны), таблица sector_prices. */
let SECTOR_BASE = new Map<string, number>();

/** Режим Supabase: подменяет тестовые матчи и цены данными из базы. */
export function applyCatalog(c: { matches: DemoMatch[]; zoneBase: Record<string, number>; overrides: Map<string, number>; sectorBase?: Map<string, number> }) {
  MATCHES.splice(0, MATCHES.length, ...c.matches);
  matchById.clear();
  for (const m of MATCHES) matchById.set(m.id, m);
  for (const z of Object.keys(ZONE_BASE) as SectorConfig["zone"][]) if (typeof c.zoneBase[z] === "number") ZONE_BASE[z] = c.zoneBase[z];
  OVERRIDES = c.overrides;
  SECTOR_BASE = c.sectorBase ?? new Map();
}

const SECTORS = new Map(STADIUM_CONFIG.sectors.map((s) => [s.id, s]));
export const sectorById = (id: string) => SECTORS.get(id)!;

/** Номер входа по трибуне (демо). */
export const GATE: Record<SectorConfig["stand"], number> = { A: 1, B: 2, C: 3, D: 4 };

/** Цена места, тенге. Центральные сектора и средние ряды дороже. */
export function seatPrice(match: DemoMatch, sector: SectorConfig, row: number) {
  const fixed = OVERRIDES.get(`${match.id}|${sector.id}`);
  if (fixed !== undefined) return fixed;
  const own = SECTOR_BASE.get(sector.id);
  const base = own ?? ZONE_BASE[sector.zone];
  // наценка за центр трибуны — только для цены зоны; у постоянной цены сектора её нет
  const centre = own === undefined && (sector.zone === "general" || sector.zone === "main") && sector.index >= 2 && sector.index <= 4 ? 1.2 : 1;
  const rowK = row <= 4 ? 0.9 : row <= 14 ? 1.1 : 1;
  return Math.max(1000, Math.round((base * centre * rowK * match.priceFactor) / 500) * 500);
}

export function sectorPriceRange(match: DemoMatch, sector: SectorConfig) {
  let lo = Infinity, hi = 0;
  for (let r = 1; r <= sector.rows; r++) {
    if (sector.pressRows?.includes(r)) continue;
    const p = seatPrice(match, sector, r);
    lo = Math.min(lo, p);
    hi = Math.max(hi, p);
  }
  return [lo, hi] as const;
}

export function matchMinPrice(match: DemoMatch) {
  return Math.min(...STADIUM_CONFIG.sectors.map((s) => sectorPriceRange(match, s)[0]));
}

// --- занятость мест (детерминированная, одинаковая при каждой загрузке) ---

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** 0 — свободно, 1 — забронировано, 2 — продано */
export type BaseCode = 0 | 1 | 2;
const cache = new Map<string, Uint8Array>();

const ZONE_FILL: Record<SectorConfig["zone"], number> = { "home-fans": 1.12, main: 0.95, general: 0.78, "away-fans": 0.45 };

export function sectorBase(match: DemoMatch, sector: SectorConfig): Uint8Array {
  const key = match.id + sector.id;
  const hit = cache.get(key);
  if (hit) return hit;
  const n = sector.seatsPerRow;
  const out = new Uint8Array(sector.rows * n);
  const sc = sector.stand === "A" || sector.stand === "B" ? 1 - Math.abs(sector.index - 3) / 2 : 0.6;
  for (let r = 1; r <= sector.rows; r++) {
    for (let k = 1; k <= n; k++) {
      const i = (r - 1) * n + (k - 1);
      if (sector.pressRows?.includes(r)) {
        out[i] = 1;
        continue;
      }
      const across = 1 - Math.abs((k - 0.5) / n - 0.5) * 2;
      const rowPref = 1 - Math.abs(r / sector.rows - 0.45);
      const p = Math.min(0.97, match.demand * ZONE_FILL[sector.zone] * (0.45 + 0.25 * across + 0.15 * sc + 0.25 * rowPref));
      // места продаются группами по 2–4, поэтому шум считаем по блокам
      const u = 0.7 * hash(`${match.id}|${sector.id}|${r}|${Math.floor((k + (r % 3)) / 3)}`) + 0.3 * hash(`${match.id}|${sector.id}|${r}|${k}`);
      out[i] = u < p ? 2 : u < p + 0.035 ? 1 : 0;
    }
  }
  cache.set(key, out);
  return out;
}

export const baseCodeOf = (match: DemoMatch, seat: Seat) => {
  const sector = sectorById(seat.sectorId);
  return sectorBase(match, sector)[(seat.row - 1) * sector.seatsPerRow + (seat.number - 1)] as BaseCode;
};

export function matchFreeCount(match: DemoMatch) {
  let n = 0;
  for (const s of STADIUM_CONFIG.sectors) for (const c of sectorBase(match, s)) if (c === 0) n++;
  return n;
}

// --- форматирование ---

const MONTHS: Record<Lang, string[]> = {
  kk: ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const MONTHS_SHORT: Record<Lang, string[]> = {
  kk: ["қаң", "ақп", "нау", "сәу", "мам", "мау", "шіл", "там", "қыр", "қаз", "қар", "жел"],
  ru: ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const WEEKDAYS: Record<Lang, string[]> = {
  kk: ["жексенбі", "дүйсенбі", "сейсенбі", "сәрсенбі", "бейсенбі", "жұма", "сенбі"],
  ru: ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

export function fmtDate(m: DemoMatch, lang: Lang, short = false) {
  const [y, mo, d] = m.date;
  const wd = WEEKDAYS[lang][new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  const mon = (short ? MONTHS_SHORT : MONTHS)[lang][mo - 1];
  if (short) return { day: String(d), mon, wd };
  return { day: String(d), mon, wd, full: lang === "en" ? `${wd}, ${d} ${mon} ${y}` : `${d} ${mon} ${y}, ${wd}` };
}

export const fmtMoney = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₸`;
export const fmtInt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
