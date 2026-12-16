/**
 * Состав ФК «Кайсар» (13 игроков) — данные с карточек, присланных клубом.
 * Портреты: src/assets/squad/p<номер>.webp (большой, для экранов 2×) и p<номер>-s.webp (обычный).
 * Латиница для английской версии — транслитерация; уточнить у клуба официальное написание.
 */
export type Lang = "kk" | "ru" | "en";
export type Line = "gk" | "df" | "mf" | "fw";
type T3 = Record<Lang, string>;

const POS = {
  gk: { kk: "Қақпашы", ru: "Вратарь", en: "Goalkeeper" },
  cb: { kk: "Орталық қорғаушы", ru: "Центральный защитник", en: "Centre-back" },
  rb: { kk: "Оң жақ қорғаушы", ru: "Правый защитник", en: "Right-back" },
  lb: { kk: "Сол жақ қорғаушы", ru: "Левый защитник", en: "Left-back" },
  dm: { kk: "Тірек жартылай қорғаушы", ru: "Опорный полузащитник", en: "Defensive midfielder" },
  cm: { kk: "Орталық жартылай қорғаушы", ru: "Центральный полузащитник", en: "Central midfielder" },
  lm: { kk: "Сол жақ жартылай қорғаушы", ru: "Левый полузащитник", en: "Left midfielder" },
  rm: { kk: "Оң жақ жартылай қорғаушы", ru: "Правый полузащитник", en: "Right midfielder" },
  am: { kk: "Шабуылдаушы жартылай қорғаушы", ru: "Атакующий полузащитник", en: "Attacking midfielder" },
  lam: { kk: "Сол жақ шабуылдаушы жартылай қорғаушы", ru: "Левый атакующий полузащитник", en: "Left attacking midfielder" },
  ram: { kk: "Оң жақ шабуылдаушы жартылай қорғаушы", ru: "Правый атакующий полузащитник", en: "Right attacking midfielder" },
  lw: { kk: "Сол жақ шабуылшы", ru: "Левый вингер", en: "Left winger" },
  rw: { kk: "Оң жақ шабуылшы", ru: "Правый вингер", en: "Right winger" },
  cf: { kk: "Орталық шабуылшы", ru: "Центральный нападающий", en: "Centre-forward" },
} satisfies Record<string, T3>;
export type Pos = keyof typeof POS;
export const POS_CODES = Object.keys(POS) as Pos[];
export const posName = (code: string): T3 => (POS as Record<string, T3>)[code] ?? { kk: code, ru: code, en: code };

const NAT = {
  kz: { kk: "Қазақстан", ru: "Казахстан", en: "Kazakhstan" },
  rs: { kk: "Сербия", ru: "Сербия", en: "Serbia" },
  ng: { kk: "Нигерия", ru: "Нигерия", en: "Nigeria" },
  ru: { kk: "Ресей", ru: "Россия", en: "Russia" },
  uz: { kk: "Өзбекстан", ru: "Узбекистан", en: "Uzbekistan" },
  kg: { kk: "Қырғызстан", ru: "Кыргызстан", en: "Kyrgyzstan" },
  by: { kk: "Беларусь", ru: "Беларусь", en: "Belarus" },
  ua: { kk: "Украина", ru: "Украина", en: "Ukraine" },
  ge: { kk: "Грузия", ru: "Грузия", en: "Georgia" },
  am: { kk: "Армения", ru: "Армения", en: "Armenia" },
  br: { kk: "Бразилия", ru: "Бразилия", en: "Brazil" },
  hr: { kk: "Хорватия", ru: "Хорватия", en: "Croatia" },
  me: { kk: "Черногория", ru: "Черногория", en: "Montenegro" },
  ba: { kk: "Босния және Герцеговина", ru: "Босния и Герцеговина", en: "Bosnia and Herzegovina" },
  gh: { kk: "Гана", ru: "Гана", en: "Ghana" },
  cm: { kk: "Камерун", ru: "Камерун", en: "Cameroon" },
  ci: { kk: "Кот-д’Ивуар", ru: "Кот-д’Ивуар", en: "Ivory Coast" },
  sn: { kk: "Сенегал", ru: "Сенегал", en: "Senegal" },
} satisfies Record<string, T3>;
export const NAT_CODES = Object.keys(NAT);
export const natName = (code: string): T3 => (NAT as Record<string, T3>)[code] ?? { kk: code.toUpperCase(), ru: code.toUpperCase(), en: code.toUpperCase() };

export interface Player {
  no: number;
  line: Line;
  first: T3;
  last: T3;
  nat: T3;
  born: string; // ГГГГ-ММ-ДД (пусто — не указана)
  pos: T3;
  other: T3[];
  /** Фото из админ-панели. Нет — встроенный портрет по номеру. */
  photo?: string | null;
}

const p = (no: number, line: Line, first: [string, string], last: [string, string], nat: keyof typeof NAT, born: string, pos: Pos, other: Pos[] = []): Player => ({
  no,
  line,
  first: { kk: first[0], ru: first[0], en: first[1] },
  last: { kk: last[0], ru: last[0], en: last[1] },
  nat: NAT[nat],
  born,
  pos: POS[pos],
  other: other.map((o) => POS[o]),
});

export const PLAYERS: Player[] = [
  p(1, "gk", ["Нұрымжан", "Nurymzhan"], ["Салайдин", "Salaidin"], "kz", "1995-10-27", "gk"),

  p(15, "df", ["Нияз", "Niyaz"], ["Ыдырысов", "Ydyrysov"], "kz", "1999-07-21", "cb"),
  p(25, "df", ["Стефан", "Stefan"], ["Букорац", "Bukorac"], "rs", "1991-02-15", "cb"),
  p(17, "df", ["Саламат", "Salamat"], ["Жұмабеков", "Zhumabekov"], "kz", "2004-01-25", "cb"),
  p(5, "df", ["Әділет", "Adilet"], ["Кеңесбек", "Kenesbek"], "kz", "1996-01-05", "rb", ["rm"]),

  p(70, "mf", ["Имо", "Imo"], ["Эзекиель", "Ezekiel"], "ng", "1993-10-24", "lam", ["lm", "ram"]),
  p(7, "mf", ["Батырхан", "Batyrkhan"], ["Тәжібай", "Tazhibay"], "kz", "2001-08-07", "rm", ["lm"]),
  p(12, "mf", ["Сағи", "Sagi"], ["Совет", "Sovet"], "kz", "2000-03-15", "lm", ["lb"]),
  p(13, "mf", ["Нұрәлі", "Nurali"], ["Жақсылық", "Zhaksylyk"], "kz", "2004-11-04", "rm", ["ram"]),
  p(6, "mf", ["Ерсұлтан", "Yersultan"], ["Қалдыбеков", "Kaldybekov"], "kz", "2002-01-12", "cm", ["dm", "rm"]),
  p(47, "mf", ["Бақдаулет", "Bakdaulet"], ["Көңілімқос", "Konilimkos"], "kz", "2000-12-05", "rm", ["ram"]),

  p(29, "fw", ["Рамазан", "Ramazan"], ["Бағдат", "Bagdat"], "kz", "2006-10-09", "cf", ["am"]),
  p(11, "fw", ["Виктор", "Victor"], ["Мозес", "Moses"], "ng", "1990-12-12", "cf", ["lam", "am"]),
];

export const LINES: Line[] = ["gk", "df", "mf", "fw"];

/** Полных лет на сегодня. */
export function ageOf(born: string, now = new Date()) {
  const [y, m, d] = born.split("-").map(Number);
  let a = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) a--;
  return a;
}
