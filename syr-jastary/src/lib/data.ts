import "server-only";
import { createPublicClient } from "@/lib/supabase/server";
import { about as staticAbout, departmentHeads, head as staticHead, verifiedContacts, type Leader } from "@/content/org";
import type { NewsCategory, NewsFilters, NewsRegion } from "@/lib/news-filters";
import { getDict, opportunityCategories, pick, type Locale, type OpportunityCategory } from "@/lib/i18n";

export type Row = Record<string, unknown> & { id: string };

export type NewsItem = Row & {
  slug: string;
  title_kz: string;
  title_ru: string | null;
  excerpt_kz: string | null;
  excerpt_ru: string | null;
  body_kz: string | null;
  body_ru: string | null;
  cover_url: string | null;
  published_at: string | null;
};
export type ProjectItem = Row & { slug: string; title_kz: string; summary_kz: string | null; cover_url: string | null };
export type EventItem = Row & {
  title_kz: string;
  description_kz: string | null;
  place_kz: string | null;
  district_id: string | null;
  starts_at: string;
  ends_at: string | null;
  registration_open: boolean;
  cover_url: string | null;
};
export type OpportunityItem = Row & { category: string; title_kz: string; body_kz: string | null; link_url: string | null; deadline: string | null };
export type PrideItem = Row & { category: string; name_kz: string; achievement_kz: string; photo_url: string | null };
export type MediaItem = Row & { kind: "photo" | "video"; title_kz: string | null; url: string; thumb_url: string | null };
export type StatItem = { key: string; label_kz: string; label_ru: string; value: number | null };
export type DistrictItem = {
  id: string;
  name_kz: string;
  name_ru: string;
  address_kz: string | null;
  address_ru: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
};
export type Contacts = {
  instagram: string | null;
  address_kz: string | null;
  address_ru: string | null;
  phone: string | null;
  email: string | null;
  hours_kz: string | null;
  hours_ru: string | null;
};
export type PageItem = Row & {
  slug: string;
  title_kz: string;
  title_ru: string | null;
  blocks: unknown[];
  seo_title_kz: string | null;
  seo_title_ru: string | null;
  seo_description_kz: string | null;
  seo_description_ru: string | null;
};

type SelectOpts = { order?: string; ascending?: boolean; limit?: number };

async function select<T>(table: string, opts: SelectOpts = {}): Promise<T[]> {
  const sb = createPublicClient();
  if (!sb) return [];
  let q = sb.from(table).select("*").eq("status", "published");
  if (opts.order) q = q.order(opts.order, { ascending: opts.ascending ?? true, nullsFirst: false });
  if (opts.limit) q = q.limit(opts.limit);
  const { data, error } = await q;
  if (error) {
    console.error(`[data] ${table}:`, error.message);
    return [];
  }
  return (data ?? []) as T[];
}

export async function getNews(limit?: number) {
  return select<NewsItem>("news", { order: "published_at", ascending: false, limit });
}

/* ---------------- Жаңалықтар таспасы: өз жаңалықтарымыз + агрегатор ---------------- */


/** Таспадағы бір жаңалық: өзіміздікі (сайт ішіндегі бет) немесе сыртқы (түпнұсқа сайтқа сілтеме). */
export type FeedItem = {
  id: string;
  kind: "own" | "external";
  href: string;
  title: string;
  excerpt: string | null;
  image: string | null;
  published_at: string | null;
  source: string | null;
  lang: Locale | null;
  /** Агрегатор санаты (тақырыптық мұқаба үшін); өз жаңалықтарымызда — null. */
  category: NewsCategory | null;
};

type ExternalRow = {
  id: string;
  url: string;
  title: string;
  excerpt: string | null;
  image_url: string | null;
  published_at: string;
  lang: Locale;
  category: NewsCategory | null;
  news_sources: { name: string; images_allowed: boolean } | null;
};

const DEMO_FILE = process.env.NEWS_DEMO_FILE;

async function getExternalNews(limit: number, f: NewsFilters): Promise<FeedItem[]> {
  let rows: ExternalRow[] = [];
  if (DEMO_FILE && process.env.NODE_ENV !== "production") {
    // Тек жергілікті тексеру үшін: агрегатордың сынақ жүгірісінің нәтижесі (базасыз)
    const { readFile } = await import("node:fs/promises");
    type Demo = { source: { name: string; images_allowed?: boolean }; items: (Omit<ExternalRow, "id" | "news_sources"> & { region: NewsRegion; category: NewsCategory; filtered?: boolean })[] }[];
    const demo = JSON.parse(await readFile(DEMO_FILE, "utf8")) as Demo;
    rows = demo
      .flatMap((d) => d.items.filter((i) => !i.filtered).map((i) => ({ ...i, id: i.url, news_sources: { name: d.source.name, images_allowed: d.source.images_allowed === true } })))
      .filter((i) => {
        const x = i as unknown as { region: string; category: string };
        return (!f.region || x.region === f.region) && (!f.category || x.category === f.category) && (!f.lang || i.lang === f.lang);
      })
      .sort((a, b) => b.published_at.localeCompare(a.published_at))
      .slice(0, limit);
  } else {
    const sb = createPublicClient();
    if (!sb) return [];
    let q = sb
      .from("news_external")
      .select("id,url,title,excerpt,image_url,published_at,lang,category,news_sources(name,images_allowed)")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(limit);
    if (f.region) q = q.eq("region", f.region);
    if (f.category) q = q.eq("category", f.category);
    if (f.lang) q = q.eq("lang", f.lang);
    const { data, error } = await q;
    if (error) {
      // Агрегатор кестелері әлі жасалмаған болса — сайт бұрынғыдай тек өз жаңалықтарын көрсетеді
      if (error.code !== "42P01" && error.code !== "PGRST205") console.error("[data] news_external:", error.message);
      return [];
    }
    rows = (data ?? []) as unknown as ExternalRow[];
  }
  return rows.map((r) => ({
    id: `x-${r.id}`,
    kind: "external",
    href: r.url,
    title: r.title,
    excerpt: r.excerpt,
    image: r.news_sources?.images_allowed && r.image_url?.startsWith("https://") ? r.image_url : null,
    published_at: r.published_at,
    source: r.news_sources?.name ?? null,
    lang: r.lang,
    category: r.category ?? null,
  }));
}

/**
 * Жаңалықтар бөлімі мен басты беттегі блок үшін ортақ таспа: күні бойынша араласады.
 * Санат таңдалса — тек агрегатор жаңалықтары (өз жаңалықтарымызда санат жоқ).
 * Өңір «Бүкіл Қазақстан» болса — өз жаңалықтарымыз (облыстық) көрсетілмейді.
 */
export async function getNewsFeed(lang: Locale, limit: number, f: NewsFilters = {}): Promise<FeedItem[]> {
  const wantOwn = !f.category && f.region !== "kz";
  const [own, ext] = await Promise.all([wantOwn ? getNews(limit) : Promise.resolve([]), getExternalNews(limit, f)]);
  const ownItems: FeedItem[] = own.map((n) => ({
    id: n.id,
    kind: "own",
    href: `/${lang}/news/${n.slug}`,
    title: pick(n, "title", lang),
    excerpt: pick(n, "excerpt", lang) || null,
    image: n.cover_url,
    published_at: n.published_at,
    source: null,
    lang: null,
    category: null,
  }));
  return [...ownItems, ...ext]
    .sort((a, b) => (b.published_at ? Date.parse(b.published_at) : 0) - (a.published_at ? Date.parse(a.published_at) : 0))
    .slice(0, limit);
}

export async function getNewsBySlug(slug: string): Promise<NewsItem | null> {
  const sb = createPublicClient();
  if (!sb) return null;
  const { data } = await sb.from("news").select("*").eq("status", "published").eq("slug", slug).maybeSingle();
  return (data as NewsItem) ?? null;
}

export async function getProjects() {
  return select<ProjectItem>("projects", { order: "sort" });
}

export async function getEvents() {
  return select<EventItem>("events", { order: "starts_at" });
}

export async function getEventById(id: string): Promise<EventItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sb = createPublicClient();
  if (!sb) return null;
  const { data } = await sb.from("events").select("*").eq("status", "published").eq("id", id).maybeSingle();
  return (data as EventItem) ?? null;
}

export async function getOpportunities() {
  return select<OpportunityItem>("opportunities", { order: "deadline" });
}

export async function getPrides() {
  return select<PrideItem>("prides", { order: "sort" });
}

export async function getMedia() {
  return select<MediaItem>("media_items", { order: "sort" });
}

export async function getStats(): Promise<StatItem[]> {
  const rows = await select<StatItem>("stats", { order: "sort" });
  return rows.filter((r) => r.value !== null);
}

export async function getDistricts(): Promise<DistrictItem[]> {
  return select<DistrictItem>("districts", { order: "sort" });
}

export async function getPage(slug: string): Promise<PageItem | null> {
  const sb = createPublicClient();
  if (!sb) return null;
  const { data } = await sb.from("pages").select("*").eq("status", "published").eq("slug", slug).maybeSingle();
  return (data as PageItem) ?? null;
}

async function getSetting<T>(key: string): Promise<T | null> {
  const sb = createPublicClient();
  if (!sb) return null;
  const { data } = await sb.from("site_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? null;
}

export async function getContacts(): Promise<Contacts> {
  const fromDb = await getSetting<Partial<Contacts>>("contacts");
  return {
    instagram: fromDb?.instagram ?? verifiedContacts.instagram,
    address_kz: fromDb?.address_kz ?? null,
    address_ru: fromDb?.address_ru ?? null,
    phone: fromDb?.phone ?? null,
    email: fromDb?.email ?? null,
    hours_kz: fromDb?.hours_kz ?? null,
    hours_ru: fromDb?.hours_ru ?? null,
  };
}

/** AI тек екі шарт орындалса ғана қосылады: серверде кілт бар және админ қосқан. */
export async function isAiEnabled(): Promise<boolean> {
  if (!process.env.AI_API_KEY) return false;
  const s = await getSetting<{ enabled?: boolean }>("ai");
  return s?.enabled === true;
}

export async function getSeo(): Promise<Record<string, string> | null> {
  return getSetting<Record<string, string>>("seo");
}

/** Басшылық: база қосылса — базадан, әйтпесе берілген ресми мәтіннен. */
export async function getLeaders(): Promise<{ head: Leader; departments: Leader[] }> {
  const rows = await select<Row & Record<string, string | null>>("leaders", { order: "sort" });
  if (!rows.length) return { head: staticHead, departments: departmentHeads };
  const toLeader = (r: Record<string, string | null>): Leader => {
    const fallback = [staticHead, ...departmentHeads].find((l) => l.id === r.slug);
    return {
      id: String(r.slug),
      kind: r.kind === "head" ? "head" : "department",
      name: { kz: r.name_kz ?? "", ru: r.name_ru || r.name_kz || "" },
      position: { kz: r.position_kz ?? "", ru: r.position_ru || r.position_kz || "" },
      bio: { kz: r.bio_kz ?? "", ru: r.bio_ru || r.bio_kz || "" },
      photo: r.photo_url || fallback?.photo || "",
      photoAlt: fallback?.photoAlt ?? { kz: r.name_kz ?? "", ru: r.name_ru || r.name_kz || "" },
    };
  };
  const all = rows.map(toLeader);
  return {
    head: all.find((l) => l.kind === "head") ?? staticHead,
    departments: all.filter((l) => l.kind === "department"),
  };
}

export async function getAbout(): Promise<{ kz: string; ru: string }> {
  const s = await getSetting<{ kz?: string; ru?: string }>("about");
  return { kz: s?.kz || staticAbout.kz, ru: s?.ru || s?.kz || staticAbout.ru };
}

export async function getHeroImage(): Promise<string> {
  const d = await getSetting<{ hero_image?: string | null }>("design");
  const url = d?.hero_image;
  return url && /^(\/|https:\/\/)/.test(url) ? url : "/img/building.webp";
}

/* ---------- «Мүмкіндіктер» карточкалары: сурет, атау, сипаттама ---------- */
export type OpportunityCard = { image: string; title: string; description: string };

/** Админ «Дизайн» бөлімінде өзгерткен мән, әйтпесе әдепкі сурет пен мәтін. */
export async function getOpportunityCards(lang: Locale): Promise<Record<OpportunityCategory, OpportunityCard>> {
  const s = (await getSetting<Record<string, string | null>>("opportunity_cards")) ?? {};
  const t = getDict(lang);
  const val = (k: string) => (typeof s[k] === "string" ? (s[k] as string).trim() : "");
  const local = (c: string, f: string) => val(`${c}_${f}_${lang}`) || val(`${c}_${f}_kz`);
  return Object.fromEntries(
    opportunityCategories.map((c) => {
      const img = val(`${c}_image`);
      return [
        c,
        {
          image: /^(\/|https:\/\/)/.test(img) ? img : `/img/opportunities/${c}.webp`,
          title: local(c, "title") || t.categories[c],
          description: local(c, "desc") || t.categoryDescriptions[c],
        },
      ];
    }),
  ) as Record<OpportunityCategory, OpportunityCard>;
}

/* ---------- Беттің фондық суреттері ---------- */
export type BackgroundPhoto = { id: string; url: string };

/**
 * Админ «Дизайн» бөлімінде жүктеген суреттер, ретімен.
 * Бос болса — медиатекадағы жарияланған фотолар, олар да жоқ болса — орталық ғимаратының суреті.
 */
export async function getBackgroundPhotos(): Promise<{ url: string }[]> {
  const s = await getSetting<{ photos?: BackgroundPhoto[] }>("background_photos");
  const own = (s?.photos ?? []).filter((p) => typeof p?.url === "string" && /^(\/|https:\/\/)/.test(p.url));
  if (own.length) return own.map((p) => ({ url: p.url }));
  const media = (await getMedia()).filter((m) => m.kind === "photo" && /^(\/|https:\/\/)/.test(m.url)).slice(0, 8);
  if (media.length) return media.map((m) => ({ url: m.url }));
  return [{ url: "/img/building.webp" }];
}
