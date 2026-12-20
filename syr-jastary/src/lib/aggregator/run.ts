/**
 * Бір дереккөзден жаңалықтарды жинау: RSS / sitemap / HTML тізім.
 * Ережелер: robots.txt сақталады, бір жүгірісте мақала беттерін аз ашамыз,
 * толық мәтін алынбайды, сурет тек дереккөзге рұқсат болса сақталады.
 */
import { categoryOf, isYouth, langOf, regionOf, titleKey, type Category, type Lang, type Region } from "./classify.ts";
import {
  clip,
  dateFromUrl,
  extractLinks,
  parseArticleMeta,
  parseFeed,
  parseSitemap,
  pickPostsSitemap,
  robotsAllows,
  type FeedEntry,
} from "./parse.ts";

export const USER_AGENT = "SyrJastaryNewsBot/1.0 (+https://syr-jastary.netlify.app)";
export const MAX_AGE_DAYS = 120;

export type Source = {
  id: string;
  name: string;
  site_url: string;
  kind: "rss" | "sitemap" | "html";
  feed_url: string;
  lang: Lang;
  region: Region;
  youth_only: boolean;
  images_allowed: boolean;
};

export type Item = {
  url: string;
  title: string;
  excerpt: string;
  image_url: string | null;
  published_at: string;
  lang: Lang;
  region: Region;
  category: Category;
  title_key: string;
  /** Жастар сүзгісінен өтпеген: базада жасырын сақталады, бет қайта ашылмас үшін. */
  filtered?: boolean;
};

export type SourceResult = {
  status: "ok" | "empty" | "error";
  error: string | null;
  items: Item[];
  fetched: number;
};

export type RunOptions = {
  /** Базада бар сілтемелер: олардың беті қайта ашылмайды. */
  known?: Set<string>;
  /** Бір жүгірісте ашылатын мақала беттерінің шегі. */
  maxArticles?: number;
  timeoutMs?: number;
  now?: Date;
  /** Осы уақыттан (ms) кейін жаңа бет ашылмайды — функцияның уақыт шегі үшін. */
  deadline?: number;
  fetchImpl?: typeof fetch;
};

const MAX_BYTES = 4_000_000;

async function getText(url: string, opts: RunOptions): Promise<string> {
  const f = opts.fetchImpl ?? fetch;
  const res = await f(url, {
    headers: { "user-agent": USER_AGENT, accept: "application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.5" },
    redirect: "follow",
    signal: AbortSignal.timeout(
      Math.max(1000, Math.min(opts.timeoutMs ?? 8000, opts.deadline ? opts.deadline - Date.now() : Infinity)),
    ),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${new URL(url).pathname}`);
  const text = await res.text();
  return text.length > MAX_BYTES ? text.slice(0, MAX_BYTES) : text;
}

function makeRobots(opts: RunOptions) {
  let rules: Promise<string> | null = null;
  return async (url: string) => {
    const u = new URL(url);
    if (!rules) rules = getText(`${u.origin}/robots.txt`, opts).catch(() => "");
    return robotsAllows(await rules, u.pathname + u.search);
  };
}

function toItem(src: Source, e: FeedEntry, now: Date, keepFiltered: boolean): Item | null {
  if (!e.published) return null;
  const t = Date.parse(e.published);
  if (t > now.getTime() + 86_400_000 || t < now.getTime() - MAX_AGE_DAYS * 86_400_000) return null;
  const title = clip(e.title, 380);
  const key = titleKey(title);
  if (title.length < 5 || !key) return null;
  // Сипаттама тақырыпты қайталаса — көрсетпейміз
  // Кейбір сайттар сипаттаманы өз атауымен бастайды («Kyzylorda-news.kz Бүгін…») — алып тастаймыз
  const own = e.excerpt.toLowerCase().startsWith(src.name.toLowerCase()) ? e.excerpt.slice(src.name.length).trim() : e.excerpt;
  const excerpt = titleKey(own).startsWith(key.slice(0, 60)) ? "" : own;
  const filtered = !src.youth_only && !isYouth(title, e.excerpt);
  if (filtered && !keepFiltered) return null;
  return {
    ...(filtered ? { filtered: true } : {}),
    url: e.url,
    title,
    excerpt: clip(excerpt, 280),
    image_url: !filtered && src.images_allowed && e.image?.startsWith("https://") ? e.image : null,
    published_at: new Date(t).toISOString(),
    lang: langOf(`${title} ${e.excerpt}`, src.lang),
    region: regionOf(title, e.excerpt, src.region),
    category: categoryOf(title, e.excerpt),
    title_key: key,
  };
}

/** Мақала беттерінен мета-деректер (шектеулі санмен, біртіндеп). */
async function enrich(
  urls: { url: string; lastmod?: string | null }[],
  allowed: (u: string) => Promise<boolean>,
  opts: RunOptions,
): Promise<{ entries: FeedEntry[]; fetched: number }> {
  const known = opts.known ?? new Set<string>();
  const todo = urls.filter((u) => !known.has(u.url)).slice(0, opts.maxArticles ?? 8);
  const entries: FeedEntry[] = [];
  let fetched = 0;
  for (const u of todo) {
    if (opts.deadline && Date.now() > opts.deadline - 1500) break;
    if (!(await allowed(u.url))) continue;
    try {
      const html = await getText(u.url, opts);
      fetched++;
      const m = parseArticleMeta(html, u.url);
      if (!m.title) continue;
      entries.push({
        url: u.url,
        title: m.title,
        excerpt: m.excerpt ?? "",
        image: m.image,
        published: m.published ?? dateFromUrl(u.url) ?? u.lastmod ?? null,
      });
    } catch {
      // бір мақала ашылмаса — қалғанын жалғастырамыз
    }
  }
  return { entries, fetched };
}

export async function collectSource(src: Source, opts: RunOptions = {}): Promise<SourceResult> {
  const now = opts.now ?? new Date();
  const allowed = makeRobots(opts);
  let fetched = 0;
  try {
    if (!(await allowed(src.feed_url))) throw new Error("robots.txt бұл бетке рұқсат бермейді");
    const body = await getText(src.feed_url, opts);
    fetched++;
    let entries: FeedEntry[] = [];

    if (src.kind === "rss") {
      entries = parseFeed(body, src.feed_url);
      // Күні жоқ жазбаларға ғана мақала бетін ашамыз
      const noDate = entries.filter((e) => !e.published);
      if (noDate.length) {
        const extra = await enrich(noDate.map((e) => ({ url: e.url })), allowed, opts);
        fetched += extra.fetched;
        const byUrl = new Map(extra.entries.map((e) => [e.url, e]));
        entries = entries.map((e) => (e.published ? e : { ...e, published: byUrl.get(e.url)?.published ?? null }));
      }
    } else if (src.kind === "sitemap") {
      let map = parseSitemap(body, src.feed_url);
      if (map.index) {
        const posts = pickPostsSitemap(map.entries);
        if (!posts) throw new Error("sitemap ішінен жаңалықтар бөлігі табылмады");
        if (!(await allowed(posts))) throw new Error("robots.txt бұл бетке рұқсат бермейді");
        map = parseSitemap(await getText(posts, opts), posts);
        fetched++;
      }
      const urls = map.entries
        .filter((e) => {
          const p = new URL(e.url).pathname;
          return p.length > 1 && !/\/(tag|category|author|page)\//i.test(p);
        })
        .map((e, i) => ({ ...e, i }))
        // Жаңалары алдымен; lastmod болмаса — sitemap соңындағылар жаңа деп есептейміз
        .sort((a, b) => (b.lastmod ? Date.parse(b.lastmod) : 0) - (a.lastmod ? Date.parse(a.lastmod) : 0) || b.i - a.i)
        .filter((e) => !e.lastmod || Date.parse(e.lastmod) > now.getTime() - MAX_AGE_DAYS * 86_400_000)
        // Жаңалықтар картасында тақырып бар: жастарға қатысы жоғын бетін ашпай-ақ өткіземіз
        .filter((e) => src.youth_only || !e.title || isYouth(e.title))
        .slice(0, 40);
      const extra = await enrich(urls, allowed, opts);
      fetched += extra.fetched;
      entries = extra.entries;
    } else {
      const links = extractLinks(body, src.feed_url);
      const extra = await enrich(links.map((url) => ({ url })), allowed, opts);
      fetched += extra.fetched;
      entries = extra.entries;
    }

    const seen = new Set<string>();
    const items: Item[] = [];
    for (const e of entries) {
      if (seen.has(e.url) || opts.known?.has(e.url)) continue;
      seen.add(e.url);
      // Бетін ашқан дереккөздерде сүзгіден өтпегенін де белгілеп сақтаймыз
      const it = toItem(src, e, now, src.kind !== "rss");
      if (it) items.push(it);
    }
    const shown = items.filter((i) => !i.filtered).length;
    return { status: shown ? "ok" : "empty", error: null, items: items.slice(0, 200), fetched };
  } catch (err) {
    const msg = err instanceof Error ? (err.name === "TimeoutError" ? "Уақыт бітті (8 с)" : err.message) : String(err);
    return { status: "error", error: msg.slice(0, 300), items: [], fetched };
  }
}
