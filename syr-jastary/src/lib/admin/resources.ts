import { districtIds, opportunityCategories, prideCategories } from "@/lib/i18n";

export type FieldType = "text" | "textarea" | "slug" | "select" | "bool" | "datetime" | "date" | "number" | "image" | "url";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: { value: string; label: string }[];
  help?: string;
};

export type Resource = {
  key: string;
  title: string;
  table: string;
  /** Тізімде көрсетілетін баған */
  titleField: string;
  order: { column: string; ascending: boolean };
  /** Бекітілген сүзгі (мысалы, медиа түрі) — жазғанда да қойылады */
  fixed?: Record<string, string>;
  fields: Field[];
  /** Жаңа жазба құруға бола ма */
  creatable?: boolean;
  idColumn?: string;
};

const status: Field = {
  name: "status",
  label: "Күйі",
  type: "select",
  required: true,
  options: [
    { value: "draft", label: "Жоба (сайтта көрінбейді)" },
    { value: "published", label: "Жарияланған" },
  ],
};

const districtSelect: Field = {
  name: "district_id",
  label: "Аумақ",
  type: "select",
  options: districtIds.map((d) => ({ value: d, label: d })),
};

const kzru = (name: string, label: string, type: FieldType = "text", required = false): Field[] => [
  { name: `${name}_kz`, label: `${label} (қаз.)`, type, required },
  { name: `${name}_ru`, label: `${label} (орыс.)`, type },
];

const catLabels: Record<string, string> = {
  career: "Жұмыс және мансап",
  education: "Білім және даму",
  grants: "Гранттар мен байқаулар",
  business: "Жас кәсіпкерлер",
  volunteer: "Волонтерлік",
  practice: "Жастар практикасы",
  courses: "Тегін курстар",
  trainings: "Тренингтер",
  idea: "Менің идеям",
  consult: "Кеңес алу",
};
const prideLabels: Record<string, string> = {
  sport: "Спорт",
  art: "Өнер",
  science: "Ғылым",
  education: "Білім",
  business: "Кәсіпкерлік",
  volunteer: "Волонтерлік",
  culture: "Мәдениет",
};
const districtLabels: Record<string, string> = {
  qyzylorda: "Қызылорда қаласы",
  aral: "Арал ауданы",
  kazaly: "Қазалы ауданы",
  karmakshy: "Қармақшы ауданы",
  zhalagash: "Жалағаш ауданы",
  syrdarya: "Сырдария ауданы",
  shieli: "Шиелі ауданы",
  zhanakorgan: "Жаңақорған ауданы",
};
districtSelect.options = districtIds.map((d) => ({ value: d, label: districtLabels[d] }));

export const resources: Record<string, Resource> = {
  news: {
    key: "news",
    title: "Жаңалықтар",
    table: "news",
    titleField: "title_kz",
    order: { column: "updated_at", ascending: false },
    creatable: true,
    fields: [
      { name: "slug", label: "Сілтеме атауы (латынша, мысалы: jastar-forumy)", type: "slug", required: true },
      ...kzru("title", "Тақырып", "text", true),
      ...kzru("excerpt", "Қысқаша", "textarea"),
      ...kzru("body", "Мәтін", "textarea"),
      { name: "cover_url", label: "Мұқаба суреті", type: "image" },
      { name: "published_at", label: "Жарияланған күні (бос болса — жариялаған сәт)", type: "datetime" },
      status,
    ],
  },
  photos: {
    key: "photos",
    title: "Фотогалерея",
    table: "media_items",
    titleField: "title_kz",
    order: { column: "sort", ascending: true },
    fixed: { kind: "photo" },
    creatable: true,
    fields: [
      ...kzru("title", "Атауы"),
      { name: "url", label: "Фото", type: "image", required: true },
      { name: "album", label: "Альбом", type: "text" },
      { name: "sort", label: "Реті", type: "number" },
      status,
    ],
  },
  videos: {
    key: "videos",
    title: "Видеогалерея",
    table: "media_items",
    titleField: "title_kz",
    order: { column: "sort", ascending: true },
    fixed: { kind: "video" },
    creatable: true,
    fields: [
      ...kzru("title", "Атауы"),
      { name: "url", label: "Видео сілтемесі (YouTube немесе .mp4)", type: "url", required: true },
      { name: "thumb_url", label: "Мұқаба", type: "image" },
      { name: "sort", label: "Реті", type: "number" },
      status,
    ],
  },
  leadership: {
    key: "leadership",
    title: "Басшылық",
    table: "leaders",
    titleField: "name_kz",
    order: { column: "sort", ascending: true },
    fixed: { kind: "head" },
    fields: [
      ...kzru("name", "Аты-жөні", "text", true),
      ...kzru("position", "Лауазымы", "text", true),
      ...kzru("bio", "Қызметі", "textarea"),
      { name: "photo_url", label: "Фото", type: "image" },
      status,
    ],
  },
  departments: {
    key: "departments",
    title: "Бөлімдер",
    table: "leaders",
    titleField: "name_kz",
    order: { column: "sort", ascending: true },
    fixed: { kind: "department" },
    creatable: true,
    fields: [
      { name: "slug", label: "Сілтеме атауы (латынша)", type: "slug", required: true },
      ...kzru("name", "Бөлім басшысы", "text", true),
      ...kzru("position", "Бөлім атауы", "text", true),
      ...kzru("bio", "Бөлім қызметі", "textarea"),
      { name: "photo_url", label: "Фото", type: "image" },
      { name: "sort", label: "Реті", type: "number" },
      status,
    ],
  },
  projects: {
    key: "projects",
    title: "Жобалар",
    table: "projects",
    titleField: "title_kz",
    order: { column: "sort", ascending: true },
    creatable: true,
    fields: [
      { name: "slug", label: "Сілтеме атауы (латынша)", type: "slug", required: true },
      ...kzru("title", "Атауы", "text", true),
      ...kzru("summary", "Қысқаша", "textarea"),
      ...kzru("body", "Толық сипаттама", "textarea"),
      { name: "cover_url", label: "Сурет", type: "image" },
      { name: "sort", label: "Реті", type: "number" },
      status,
    ],
  },
  events: {
    key: "events",
    title: "Іс-шаралар",
    table: "events",
    titleField: "title_kz",
    order: { column: "starts_at", ascending: false },
    creatable: true,
    fields: [
      ...kzru("title", "Атауы", "text", true),
      ...kzru("description", "Сипаттама", "textarea"),
      ...kzru("place", "Өтетін орны"),
      districtSelect,
      { name: "starts_at", label: "Басталуы (Қызылорда уақыты)", type: "datetime", required: true },
      { name: "ends_at", label: "Аяқталуы", type: "datetime" },
      { name: "cover_url", label: "Сурет", type: "image" },
      { name: "registration_open", label: "Тіркелу ашық", type: "bool" },
      { name: "capacity", label: "Орын саны (бос — шектеусіз)", type: "number" },
      status,
    ],
  },
  opportunities: {
    key: "opportunities",
    title: "Мүмкіндіктер",
    table: "opportunities",
    titleField: "title_kz",
    order: { column: "updated_at", ascending: false },
    creatable: true,
    fields: [
      { name: "category", label: "Бағыты", type: "select", required: true, options: opportunityCategories.map((c) => ({ value: c, label: catLabels[c] })) },
      ...kzru("title", "Атауы", "text", true),
      ...kzru("body", "Сипаттама", "textarea"),
      { name: "link_url", label: "Сыртқы сілтеме (https://…)", type: "url" },
      { name: "deadline", label: "Соңғы мерзімі", type: "date" },
      status,
    ],
  },
  prides: {
    key: "prides",
    title: "Сыр жастарының мақтаныштары",
    table: "prides",
    titleField: "name_kz",
    order: { column: "sort", ascending: true },
    creatable: true,
    fields: [
      { name: "category", label: "Санаты", type: "select", required: true, options: prideCategories.map((c) => ({ value: c, label: prideLabels[c] })) },
      ...kzru("name", "Аты-жөні", "text", true),
      ...kzru("achievement", "Жетістігі (расталған дерек қана)", "textarea", true),
      { name: "photo_url", label: "Фото (адамның келісімімен)", type: "image" },
      districtSelect,
      { name: "sort", label: "Реті", type: "number" },
      status,
    ],
  },
  districts: {
    key: "districts",
    title: "Аудандық орталықтар",
    table: "districts",
    titleField: "name_kz",
    order: { column: "sort", ascending: true },
    fields: [
      ...kzru("name", "Атауы", "text", true),
      ...kzru("address", "Мекенжай"),
      { name: "phone", label: "Телефон", type: "text" },
      { name: "email", label: "Электрондық пошта", type: "text" },
      { name: "instagram", label: "Instagram (@ белгісіз)", type: "text" },
      status,
    ],
  },
  stats: {
    key: "stats",
    title: "Статистика",
    table: "stats",
    titleField: "label_kz",
    idColumn: "key",
    order: { column: "sort", ascending: true },
    fields: [
      { name: "label_kz", label: "Белгі (қаз.)", type: "text", required: true },
      { name: "label_ru", label: "Белгі (орыс.)", type: "text", required: true },
      { name: "value", label: "Мәні (тек ресми расталған сан)", type: "number" },
      { ...status, help: "Мәні бос болса жариялау мүмкін емес. Бірде-бір мән жарияланбаса, бөлім сайтта жасырын." },
    ],
  },
};

export const sidebar: { href: string; label: string }[] = [
  { href: "/admin", label: "Басты панель" },
  { href: "/admin/news", label: "Жаңалықтар" },
  { href: "/admin/aggregator", label: "Жаңалық агрегаторы" },
  { href: "/admin/photos", label: "Фотогалерея" },
  { href: "/admin/videos", label: "Видеогалерея" },
  { href: "/admin/leadership", label: "Басшылық" },
  { href: "/admin/departments", label: "Бөлімдер" },
  { href: "/admin/projects", label: "Жобалар" },
  { href: "/admin/events", label: "Іс-шаралар" },
  { href: "/admin/opportunities", label: "Мүмкіндіктер" },
  { href: "/admin/prides", label: "Сыр жастарының мақтаныштары" },
  { href: "/admin/districts", label: "Аудандық орталықтар" },
  { href: "/admin/stats", label: "Статистика" },
  { href: "/admin/applications", label: "Өтініштер" },
  { href: "/admin/registrations", label: "Тіркелімдер" },
  { href: "/admin/pages", label: "Сайт парақшалары" },
  { href: "/admin/design", label: "Дизайн" },
  { href: "/admin/seo", label: "SEO" },
  { href: "/admin/analytics", label: "Аналитика" },
  { href: "/admin/settings", label: "Баптаулар" },
];
