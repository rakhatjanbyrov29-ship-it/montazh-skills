/**
 * Жаңалық агрегаторы: RSS/Atom, sitemap және мақала бетінің мета-деректерін оқу.
 * Сыртқы кітапханасыз (Netlify функциясында да, сайтта да жұмыс істейді).
 * Толық мәтін көшірілмейді: тек тақырып, қысқа сипаттама, сурет сілтемесі, күн.
 */

export type FeedEntry = {
  url: string;
  title: string;
  excerpt: string;
  image: string | null;
  published: string | null;
};

export type SitemapEntry = { url: string; lastmod: string | null; title?: string | null };

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»",
  ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bull: "•",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

/** HTML тегтерін алып, бос орындарды біріктіреді. */
export function stripHtml(s: string): string {
  return decodeEntities(
    s
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/p>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** Сөз ортасынан үзбей, «…» қосып қысқартады. */
export function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}

function unCdata(s: string): string {
  const m = s.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return m ? m[1] : s;
}

function tag(block: string, name: string): string | null {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i");
  const m = block.match(re);
  return m ? unCdata(m[1]).trim() : null;
}

function attr(tagText: string, name: string): string | null {
  const re = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = tagText.match(re);
  if (!m) return null;
  return decodeEntities(m[2] ?? m[3] ?? m[4] ?? "").trim();
}

/** Салыстырмалы сілтемені толық https сілтемеге айналдырады; басқа схемалар (javascript: т.б.) — null. */
export function absUrl(href: string | null | undefined, base: string): string | null {
  if (!href) return null;
  try {
    const u = new URL(decodeEntities(href.trim()), base);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** Күнді ISO-ға келтіреді; оқылмаса — null. */
export function toIso(s: string | null | undefined): string | null {
  if (!s) return null;
  const t = Date.parse(s.trim());
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function firstImg(html: string, base: string): string | null {
  const m = html.match(/<img\b[^>]*>/i);
  return m ? absUrl(attr(m[0], "src"), base) : null;
}

/** RSS 2.0 және Atom арналарын оқиды. */
export function parseFeed(xml: string, base: string): FeedEntry[] {
  const out: FeedEntry[] = [];
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const b of blocks) {
    let link: string | null = null;
    if (isAtom) {
      const links = b.match(/<link\b[^>]*>/gi) ?? [];
      const alt = links.find((l) => !/rel\s*=/.test(l) || /rel\s*=\s*["']alternate["']/i.test(l));
      link = alt ? attr(alt, "href") : null;
    } else {
      link = tag(b, "link") ?? tag(b, "guid");
    }
    const url = absUrl(link, base);
    const title = stripHtml(tag(b, "title") ?? "");
    if (!url || !title) continue;
    const descHtml = tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content") ?? "";
    let image: string | null = null;
    const enc = b.match(/<enclosure\b[^>]*>/i);
    if (enc && /image\//i.test(attr(enc[0], "type") ?? "image/")) image = absUrl(attr(enc[0], "url"), base);
    if (!image) {
      const media = b.match(/<media:(?:content|thumbnail)\b[^>]*>/i);
      if (media) image = absUrl(attr(media[0], "url"), base);
    }
    if (!image) image = firstImg(decodeEntities(descHtml), base) ?? firstImg(tag(b, "content:encoded") ?? "", base);
    out.push({
      url,
      title,
      excerpt: clip(stripHtml(decodeEntities(descHtml)), 280),
      image,
      published: toIso(tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date")),
    });
  }
  return out;
}

/** Sitemap немесе sitemapindex: сілтемелер мен lastmod. */
export function parseSitemap(xml: string, base: string): { index: boolean; entries: SitemapEntry[] } {
  const index = /<sitemapindex[\s>]/i.test(xml);
  const blocks = xml.match(index ? /<sitemap>[\s\S]*?<\/sitemap>/gi : /<url>[\s\S]*?<\/url>/gi) ?? [];
  const entries: SitemapEntry[] = [];
  for (const b of blocks) {
    const url = absUrl(tag(b, "loc"), base);
    if (!url) continue;
    const t = tag(b, "news:title");
    entries.push({
      url,
      lastmod: toIso(tag(b, "news:publication_date") ?? tag(b, "lastmod")),
      title: t ? stripHtml(t) : null,
    });
  }
  return { index, entries };
}

/**
 * Sitemap index ішінен жаңалықтар бетін таңдайды. WordPress-те посттар бөлігі
 * ескіден жаңаға қарай нөмірленеді, сондықтан ең үлкен нөмірлісі алынады.
 */
export function pickPostsSitemap(entries: SitemapEntry[]): string | null {
  const posts = entries.filter((e) => /post|news|article/i.test(e.url) && !/post_tag|category|author|page-sitemap|-pages?-/i.test(e.url));
  const list = posts.length ? posts : entries;
  if (!list.length) return null;
  const num = (u: string) => Number(u.match(/(\d+)(?:\.xml)?(?:[?#].*)?$/)?.[1] ?? 0);
  return [...list].sort((a, b) => {
    const la = a.lastmod ? Date.parse(a.lastmod) : 0;
    const lb = b.lastmod ? Date.parse(b.lastmod) : 0;
    return lb - la || num(b.url) - num(a.url);
  })[0].url;
}

export type ArticleMeta = {
  title: string | null;
  excerpt: string | null;
  image: string | null;
  published: string | null;
};

function meta(html: string, key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const t of tags) {
    const k = attr(t, "property") ?? attr(t, "name") ?? attr(t, "itemprop");
    if (k && k.toLowerCase() === key) {
      const c = attr(t, "content");
      if (c) return c;
    }
  }
  return null;
}

/** Мақала бетінен og:/article: мета-деректерін және JSON-LD күнін алады. */
export function parseArticleMeta(html: string, url: string): ArticleMeta {
  const head = html.slice(0, 200_000);
  let published =
    meta(head, "article:published_time") ?? meta(head, "datepublished") ?? meta(head, "pubdate") ?? meta(head, "date");
  if (!published) {
    const ld = head.match(/"datePublished"\s*:\s*"([^"]+)"/);
    if (ld) published = ld[1];
  }
  if (!published) {
    const t = head.match(/<time\b[^>]*datetime\s*=\s*["']([^"']+)["']/i);
    if (t) published = t[1];
  }
  const title = meta(head, "og:title") ?? (tag(head, "title") ? stripHtml(tag(head, "title")!) : null);
  const desc = meta(head, "og:description") ?? meta(head, "description");
  const image = absUrl(meta(head, "og:image") ?? meta(head, "twitter:image"), url);
  return {
    title: title ? stripHtml(title) : null,
    excerpt: desc ? clip(stripHtml(desc), 280) : null,
    image,
    published: toIso(published),
  };
}

/**
 * HTML тізім бетінен мақала сілтемелерін жинайды: сол сайттағы, үлгіге сай сілтемелер.
 * Үлгі берілмесе — сөз-сөз ұзын жолдары бар сілтемелер (мақалаға ұқсайтын).
 */
export function extractLinks(html: string, base: string, pattern?: RegExp, limit = 30): string[] {
  const host = new URL(base).hostname.replace(/^www\./, "");
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
    const u = absUrl(m[2] ?? m[3], base);
    if (!u) continue;
    const parsed = new URL(u);
    if (parsed.hostname.replace(/^www\./, "") !== host) continue;
    const path = parsed.pathname;
    const ok = pattern ? pattern.test(path) : /\/[^/]*[a-z0-9]+-[a-z0-9]+-[a-z0-9-]+[^/]*\/?$/i.test(path) && path.split("/").length >= 2;
    if (!ok || seen.has(u)) continue;
    seen.add(u);
    out.push(u);
    if (out.length >= limit) break;
  }
  return out;
}

/** robots.txt: «*» немесе біздің бот үшін тыйым салынған жолдарды тексереді. */
export function robotsAllows(robots: string, path: string, agent = "syrjastarynewsbot"): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (key === "allow" || key === "disallow") && val) cur.rules.push({ allow: key === "allow", path: val });
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.includes(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    const re = new RegExp(
      `^${r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$")}`,
    );
    if (re.test(path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) {
      best = { allow: r.allow, len: r.path.length };
    }
  }
  return best ? best.allow : true;
}

/** Сілтемедегі күн: …-18-12-2026, /2026/12/18/, 2026-12-18. Табылмаса — null. */
export function dateFromUrl(url: string): string | null {
  const p = new URL(url).pathname;
  let m = p.match(/(?:^|[^\d])(\d{1,2})[-.](\d{1,2})[-.](20\d{2})(?:[^\d]|$)/);
  if (m) return isoDay(+m[3], +m[2], +m[1]);
  m = p.match(/(?:^|[^\d])(20\d{2})[/-](\d{1,2})[/-](\d{1,2})(?:[^\d]|$)/);
  if (m) return isoDay(+m[1], +m[2], +m[3]);
  return null;
}

function isoDay(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  // Тек күні белгілі: Қызылорда уақытымен түскі 12:00 деп аламыз
  const t = Date.UTC(y, mo - 1, d, 7, 0, 0);
  return new Date(t).getUTCDate() === d ? new Date(t).toISOString() : null;
}
