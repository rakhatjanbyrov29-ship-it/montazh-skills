import type { Kind, Lang, T3 } from "./types";

/** Подписи на постерах. Главные заголовки (MATCH DAY, FULL TIME…) — на английском, как принято у клубов; подзаголовки — на языке постера. */
export const L = {
  matchday: { kk: "Матч күні", ru: "День матча", en: "Match day" },
  lineup: { kk: "Негізгі құрам", ru: "Стартовый состав", en: "Starting line-up" },
  halftime: { kk: "Бірінші тайм аяқталды", ru: "Первый тайм завершён", en: "End of the first half" },
  fulltime: { kk: "Матч аяқталды", ru: "Матч завершён", en: "Final whistle" },
  goal: { kk: "Гол соқты", ru: "Забивает", en: "Scores" },
  ownGoal: { kk: "Өз қақпасына", ru: "Автогол", en: "Own goal" },
  pen: { kk: "пенальти", ru: "пенальти", en: "penalty" },
  pollHead: { kk: "Матчтың үздік ойыншысы", ru: "Лучший игрок матча", en: "Player of the match" },
  pollCta: { kk: "Дауыс беріңіз", ru: "Голосуйте", en: "Vote now" },
  pollHint: { kk: "Сілтеме арқылы дауыс беріңіз", ru: "Голосуйте по ссылке", en: "Vote via the link" },
  motm: { kk: "Жанкүйерлер таңдауы", ru: "Выбор болельщиков", en: "Fans' choice" },
  votes: { kk: "дауыс", ru: "голосов", en: "votes" },
  table: { kk: "Турнирлік кесте", ru: "Турнирная таблица", en: "League table" },
  calendar: { kk: "Алдағы матчтар", ru: "Ближайшие матчи", en: "Upcoming fixtures" },
  birthday: { kk: "Туған күніңмен!", ru: "С днём рождения!", en: "Happy birthday!" },
  pstats: { kk: "Маусым статистикасы", ru: "Статистика сезона", en: "Season stats" },
  games: { kk: "Матч", ru: "Матчи", en: "Matches" },
  minutes: { kk: "Минут", ru: "Минуты", en: "Minutes" },
  goals: { kk: "Гол", ru: "Голы", en: "Goals" },
  assists: { kk: "Пас", ru: "Передачи", en: "Assists" },
  yellow: { kk: "Сары қағаз", ru: "Жёлтые", en: "Yellow cards" },
  red: { kk: "Қызыл қағаз", ru: "Красные", en: "Red cards" },
  home: { kk: "Үйде", ru: "Дома", en: "Home" },
  away: { kk: "Қонақта", ru: "В гостях", en: "Away" },
  ht: { kk: "1-тайм", ru: "1-й тайм", en: "1st half" },
  scorers: { kk: "Гол соққандар", ru: "Голы", en: "Goals" },
  possession: { kk: "Доп иелігі", ru: "Владение", en: "Possession" },
  shots: { kk: "Соққылар", ru: "Удары", en: "Shots" },
  shotsOn: { kk: "Қақпаға", ru: "В створ", en: "On target" },
  corners: { kk: "Бұрыштама", ru: "Угловые", en: "Corners" },
  tickets: { kk: "Билеттер: kaysar-arena.netlify.app", ru: "Билеты: kaysar-arena.netlify.app", en: "Tickets: kaysar-arena.netlify.app" },
  club: { kk: "ФК «ҚАЙСАР»", ru: "ФК «КАЙСАР»", en: "FC KAISAR" },
  coach: { kk: "Бас бапкер", ru: "Главный тренер", en: "Head coach" },
  formation: { kk: "Тактика", ru: "Схема", en: "Formation" },
} satisfies Record<string, T3>;

export const HEAD: Record<Kind, string | T3> = {
  matchday: "MATCH DAY",
  lineup: "STARTING XI",
  halftime: "HALF TIME",
  fulltime: "FULL TIME",
  goal: "GOAL!",
  poll: L.pollHead,
  motm: "MAN OF THE MATCH",
  table: L.table,
  calendar: L.calendar,
  birthday: L.birthday,
  pstats: L.pstats,
};
export const head = (k: Kind, lang: Lang) => {
  const h = HEAD[k];
  return typeof h === "string" ? h : h[lang];
};

/** Подписи типов и стилей в редакторе (на русском). */
export const KIND_NAME: Record<Kind, string> = {
  matchday: "Афиша матча — MATCH DAY",
  lineup: "Стартовый состав — STARTING XI",
  halftime: "Первый тайм — HALF TIME",
  fulltime: "Итоговый счёт — FULL TIME",
  goal: "Гол — GOAL",
  poll: "Голосование за лучшего игрока",
  motm: "Победитель — MAN OF THE MATCH",
  table: "Турнирная таблица",
  calendar: "Календарь матчей",
  birthday: "День рождения футболиста",
  pstats: "Статистика игрока за сезон",
};
export const STYLE_NAME = { minimal: "Минимализм", dynamic: "Динамичный", cinematic: "Кинематограф" } as const;

// ───────── даты (время Кызылорды, UTC+5) ─────────
const MONTHS: Record<Lang, string[]> = {
  kk: ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const SHORT: Record<Lang, string[]> = {
  kk: ["қаң", "ақп", "нау", "сәу", "мам", "мау", "шіл", "там", "қыр", "қаз", "қар", "жел"],
  ru: ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const DAYS: Record<Lang, string[]> = {
  kk: ["жексенбі", "дүйсенбі", "сейсенбі", "сәрсенбі", "бейсенбі", "жұма", "сенбі"],
  ru: ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
/** Части даты в часовом поясе Кызылорды. */
export function kz(iso: string) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600_000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), hh: d.getUTCHours(), mm: d.getUTCMinutes() };
}
export const time = (iso: string) => {
  const t = kz(iso);
  return `${String(t.hh).padStart(2, "0")}:${String(t.mm).padStart(2, "0")}`;
};
export const dateLong = (iso: string, lang: Lang) => {
  const t = kz(iso);
  return lang === "en" ? `${t.d} ${MONTHS.en[t.m]} ${t.y}` : lang === "kk" ? `${t.y} ж. ${t.d} ${MONTHS.kk[t.m]}` : `${t.d} ${MONTHS.ru[t.m]} ${t.y}`;
};
export const dateDM = (iso: string, lang: Lang) => {
  const t = kz(iso);
  return lang === "en" ? `${t.d} ${MONTHS.en[t.m]}` : `${t.d} ${MONTHS[lang][t.m]}`;
};
export const dateShort = (iso: string, lang: Lang) => {
  const t = kz(iso);
  return `${t.d} ${SHORT[lang][t.m]}`;
};
export const weekday = (iso: string, lang: Lang) => DAYS[lang][kz(iso).wd];
export const dayNum = (iso: string) => String(kz(iso).d).padStart(2, "0");
export const monShort = (iso: string, lang: Lang) => SHORT[lang][kz(iso).m];

export function roundLabel(r: string, lang: Lang) {
  const s = r.trim();
  if (!s) return "";
  if (/^\d+$/.test(s)) return lang === "kk" ? `${s}-тур` : lang === "ru" ? `${s}-й тур` : `Round ${s}`;
  return s;
}
export function ageText(n: number, lang: Lang) {
  if (lang === "kk") return `${n} жас`;
  if (lang === "en") return `${n} years`;
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? "год" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "года" : "лет"}`;
}
export function votesText(n: number, lang: Lang) {
  if (lang !== "ru") return `${n} ${L.votes[lang]}`;
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? "голос" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "голоса" : "голосов"}`;
}
export const minuteText = (m: number, extra: number | null) => (extra ? `${m}+${extra}'` : `${m}'`);
