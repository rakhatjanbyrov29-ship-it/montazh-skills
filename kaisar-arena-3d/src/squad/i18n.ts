import type { Lang, Line } from "./players";

const D = {
  kk: {
    doc: "Клуб құрамы — ФК «Қайсар»",
    title: "Клуб құрамы",
    lead: "ФК «Қайсар» · Қызылорда",
    all: "Барлығы",
    gk: "Қақпашылар",
    df: "Қорғаушылар",
    mf: "Жартылай қорғаушылар",
    fw: "Шабуылшылар",
    stadium: "Стадион",
    match: "Матч орталығы",
    clubs: "Клубтар",
    more: "Толығырақ",
    tickets: "Билеттер",
    nat: "Азаматтығы",
    born: "Туған күні",
    pos: "Позициясы",
    other: "Басқа позициялар",
    players: "футболшы",
    no: "Нөмір",
  },
  ru: {
    doc: "Состав клуба — ФК «Кайсар»",
    title: "Состав клуба",
    lead: "ФК «Кайсар» · Кызылорда",
    all: "Все",
    gk: "Вратари",
    df: "Защитники",
    mf: "Полузащитники",
    fw: "Нападающие",
    stadium: "Стадион",
    match: "Матч-центр",
    clubs: "Клубы",
    more: "Подробнее",
    tickets: "Билеты",
    nat: "Гражданство",
    born: "Дата рождения",
    pos: "Позиция",
    other: "Другие позиции",
    players: "футболистов",
    no: "Номер",
  },
  en: {
    doc: "Squad — FC Kaysar",
    title: "Squad",
    lead: "FC Kaysar · Kyzylorda",
    all: "All",
    gk: "Goalkeepers",
    df: "Defenders",
    mf: "Midfielders",
    fw: "Forwards",
    stadium: "Stadium",
    match: "Match Centre",
    clubs: "Clubs",
    more: "Profile",
    tickets: "Tickets",
    nat: "Nationality",
    born: "Born",
    pos: "Position",
    other: "Other positions",
    players: "players",
    no: "Number",
  },
} satisfies Record<Lang, Record<string, string>>;
export type K = keyof typeof D.kk;
export const tt = (l: Lang, k: K) => D[l][k];
export const lineName = (l: Lang, line: Line) => D[l][line];

/** «31 жас» / «31 год» / «31 y.o.» */
export function ageText(l: Lang, a: number) {
  if (l === "kk") return `${a} жас`;
  if (l === "en") return `${a} y.o.`;
  const m10 = a % 10, m100 = a % 100;
  const w = m10 === 1 && m100 !== 11 ? "год" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "года" : "лет";
  return `${a} ${w}`;
}

export const dateText = (born: string) => born.split("-").reverse().join(".");

/** Язык — общий с 3D-сайтом (тот же ключ в памяти браузера). */
const KEY = "kaisar-arena-prefs";
export function savedLang(): Lang {
  try {
    const l = (JSON.parse(localStorage.getItem(KEY) || "{}") as { lang?: Lang }).lang;
    if (l === "kk" || l === "ru" || l === "en") return l;
  } catch {
    /* приватный режим */
  }
  return "kk";
}
export function saveLang(l: Lang) {
  try {
    const prev = JSON.parse(localStorage.getItem(KEY) || "{}");
    localStorage.setItem(KEY, JSON.stringify({ ...prev, lang: l }));
  } catch {
    /* приватный режим */
  }
}
