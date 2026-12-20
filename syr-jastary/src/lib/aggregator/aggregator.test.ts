import { afterEach, describe, expect, it, vi } from "vitest";
import { categoryOf, isYouth, langOf, regionOf, titleKey } from "./classify.ts";
import { runIngest, supabaseHeaders } from "./ingest.ts";
import { absUrl, dateFromUrl, parseArticleMeta, parseFeed, parseSitemap, pickPostsSitemap, robotsAllows } from "./parse.ts";
import { collectSource, type Source } from "./run.ts";

const NOW = new Date("2026-12-20T10:00:00Z");

describe("classify", () => {
  it("жастар тақырыбын таниды", () => {
    expect(isYouth("Студенттерге арналған жаңа грант")).toBe(true);
    expect(isYouth("Молодёжный форум прошёл в Астане")).toBe(true);
    expect(isYouth("Сербия тергеуге сарапшыларды тартпақ")).toBe(false);
  });
  it("тілді сөздердің үлесі бойынша анықтайды", () => {
    expect(langOf("При какой температуре школьники Жетісу будут учиться дистанционно", "kz")).toBe("ru");
    expect(langOf("Қаңтар ҰБТ-сына тіркелу жалғасады", "ru")).toBe("kz");
    expect(langOf("SADIBEKCUP 2026", "kz")).toBe("kz");
  });
  it("санат пен өңір", () => {
    expect(categoryOf("Дзюдодан турнир: қола жеңді")).toBe("sport");
    expect(categoryOf("«Болашақ» стипендиясының иегерлері")).toBe("grants");
    expect(categoryOf("Еріктілер қайырымдылық акциясын өткізді")).toBe("volunteer");
    expect(regionOf("Арал ауданында жастар форумы", "", "kz")).toBe("qyzylorda");
    expect(regionOf("Аралық емтихан нәтижелері", "", "kz")).toBe("kz");
    expect(regionOf("Шиелі жастары", "", "kz")).toBe("qyzylorda");
  });
  it("тақырып кілті тыныс белгісіз", () => {
    expect(titleKey("«Жастар» — форумы!")).toBe(titleKey("Жастар форумы"));
  });
});

describe("parse", () => {
  it("RSS: CDATA, entity, enclosure сурет", () => {
    const xml = `<rss><channel><item><title><![CDATA[Жастар &amp; грант]]></title><link>https://a.kz/n/1</link>
      <description>&lt;p&gt;Қысқа &lt;b&gt;мәтін&lt;/b&gt;&lt;/p&gt;</description><pubDate>Sat, 19 Dec 2026 10:00:00 +0500</pubDate>
      <enclosure url="https://a.kz/i.jpg" type="image/jpeg"/></item></channel></rss>`;
    const [e] = parseFeed(xml, "https://a.kz/rss");
    expect(e).toMatchObject({ url: "https://a.kz/n/1", title: "Жастар & грант", excerpt: "Қысқа мәтін", image: "https://a.kz/i.jpg" });
    expect(e.published).toBe("2026-12-19T05:00:00.000Z");
  });
  it("Atom арнасы", () => {
    const xml = `<feed><entry><title>Студенттер</title><link rel="alternate" href="/x"/><updated>2026-12-18T00:00:00Z</updated><summary>S</summary></entry></feed>`;
    expect(parseFeed(xml, "https://b.kz/feed")[0]).toMatchObject({ url: "https://b.kz/x", title: "Студенттер" });
  });
  it("sitemap index: ең соңғы посттар бөлігі таңдалады", () => {
    const xml = `<sitemapindex><sitemap><loc>https://c.kz/wp-sitemap-posts-post-1.xml</loc></sitemap><sitemap><loc>https://c.kz/wp-sitemap-posts-post-12.xml</loc></sitemap>
      <sitemap><loc>https://c.kz/wp-sitemap-posts-page-1.xml</loc></sitemap><sitemap><loc>https://c.kz/wp-sitemap-taxonomies-post_tag-1.xml</loc></sitemap></sitemapindex>`;
    const m = parseSitemap(xml, "https://c.kz/wp-sitemap.xml");
    expect(m.index).toBe(true);
    expect(pickPostsSitemap(m.entries)).toBe("https://c.kz/wp-sitemap-posts-post-12.xml");
  });
  it("мақала мета-деректері мен JSON-LD күні", () => {
    const html = `<html><head><meta property="og:title" content="Жастар форумы &laquo;Сыр&raquo;"><meta name="description" content="Сипаттама">
      <meta property="og:image" content="/img.jpg"><script type="application/ld+json">{"datePublished":"2026-12-17T09:00:00+05:00"}</script></head></html>`;
    expect(parseArticleMeta(html, "https://d.kz/a")).toEqual({
      title: "Жастар форумы «Сыр»",
      excerpt: "Сипаттама",
      image: "https://d.kz/img.jpg",
      published: "2026-12-17T04:00:00.000Z",
    });
  });
  it("қауіпті сілтемелер мен robots.txt", () => {
    expect(absUrl("javascript:alert(1)", "https://e.kz")).toBeNull();
    const robots = "User-agent: *\nDisallow: /wp-json/\nDisallow: /search\n\nUser-agent: GPTBot\nDisallow: /";
    expect(robotsAllows(robots, "/news/1")).toBe(true);
    expect(robotsAllows(robots, "/wp-json/wp/v2")).toBe(false);
    expect(robotsAllows("User-agent: SyrJastaryNewsBot\nDisallow: /", "/x")).toBe(false);
  });
  it("сілтемедегі күн", () => {
    expect(dateFromUrl("https://f.kz/kogam/zhana-kopir-18-12-2026")).toBe("2026-12-18T07:00:00.000Z");
    expect(dateFromUrl("https://f.kz/2026/12/05/post")).toBe("2026-12-05T07:00:00.000Z");
    expect(dateFromUrl("https://f.kz/news/12345")).toBeNull();
  });
});

const base: Source = {
  id: "t", name: "Test", site_url: "https://t.kz", kind: "rss", feed_url: "https://t.kz/rss",
  lang: "kz", region: "kz", youth_only: false, images_allowed: false,
};

function fakeFetch(pages: Record<string, string>) {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = pages[url];
    return new Response(body ?? "not found", { status: body === undefined ? 404 : 200 });
  }) as typeof fetch;
}

describe("collectSource", () => {
  it("RSS: жастарға қатыссызы өткізіледі, сурет рұқсатсыз алынбайды", async () => {
    const rss = `<rss><item><title>Жастар форумы өтті</title><link>https://t.kz/1</link><pubDate>2026-12-19T10:00:00Z</pubDate><enclosure url="https://t.kz/1.jpg" type="image/jpeg"/></item>
      <item><title>Ауа райы суытады</title><link>https://t.kz/2</link><pubDate>2026-12-19T10:00:00Z</pubDate></item>
      <item><title>Ескі студент жаңалығы</title><link>https://t.kz/3</link><pubDate>2025-01-01T10:00:00Z</pubDate></item></rss>`;
    const r = await collectSource(base, { now: NOW, fetchImpl: fakeFetch({ "https://t.kz/rss": rss, "https://t.kz/robots.txt": "" }) });
    expect(r.status).toBe("ok");
    expect(r.items.map((i) => i.url)).toEqual(["https://t.kz/1"]);
    expect(r.items[0].image_url).toBeNull();
  });
  it("sitemap: сүзгіден өтпегені белгіленіп сақталады, белгілі беттер ашылмайды", async () => {
    const pages: Record<string, string> = {
      "https://t.kz/robots.txt": "User-agent: *\nDisallow: /private/",
      "https://t.kz/sitemap.xml": `<urlset><url><loc>https://t.kz/a</loc><lastmod>2026-12-19</lastmod></url><url><loc>https://t.kz/b</loc><lastmod>2026-12-18</lastmod></url>
        <url><loc>https://t.kz/private/c</loc><lastmod>2026-12-19</lastmod></url><url><loc>https://t.kz/known</loc><lastmod>2026-12-19</lastmod></url></urlset>`,
      "https://t.kz/a": `<meta property="og:title" content="Студенттерге грант"><meta property="article:published_time" content="2026-12-19T08:00:00Z">`,
      "https://t.kz/b": `<meta property="og:title" content="Жол жөндеу жұмыстары"><meta property="article:published_time" content="2026-12-18T08:00:00Z">`,
    };
    const opened: string[] = [];
    const f = fakeFetch(pages);
    const r = await collectSource(
      { ...base, kind: "sitemap", feed_url: "https://t.kz/sitemap.xml", images_allowed: true },
      { now: NOW, known: new Set(["https://t.kz/known"]), fetchImpl: (async (u: RequestInfo | URL) => (opened.push(String(u)), f(u))) as typeof fetch },
    );
    expect(r.items).toHaveLength(2);
    expect(r.items.find((i) => i.url === "https://t.kz/a")?.filtered).toBeUndefined();
    expect(r.items.find((i) => i.url === "https://t.kz/b")?.filtered).toBe(true);
    expect(opened).not.toContain("https://t.kz/private/c");
    expect(opened).not.toContain("https://t.kz/known");
  });
  it("robots.txt тыйым салса — қате", async () => {
    const r = await collectSource(base, { now: NOW, fetchImpl: fakeFetch({ "https://t.kz/robots.txt": "User-agent: *\nDisallow: /", "https://t.kz/rss": "<rss/>" }) });
    expect(r.status).toBe("error");
  });
});

describe("Supabase кілттері", () => {
  it("жаңа publishable кілт тек apikey тақырыбында", () => {
    const h = supabaseHeaders("sb_publishable_AbC123-xyz_9");
    expect(h.apikey).toBe("sb_publishable_AbC123-xyz_9");
    expect(h.authorization).toBeUndefined();
  });
  it("ескі anon JWT кілт Authorization-да да жіберіледі", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.c2lnbmF0dXJl";
    expect(supabaseHeaders(jwt)).toMatchObject({ apikey: jwt, authorization: `Bearer ${jwt}` });
  });
});

describe("runIngest", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("RPC-ге кілтпен жазады, кілт қате мәтініне шықпайды", async () => {
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (url.includes("/rest/v1/news_sources")) return Response.json([{ ...base, feed_url: "https://t.kz/rss" }]);
      if (url.endsWith("/rpc/ingest_known_urls")) return Response.json([]);
      if (url.endsWith("/rpc/ingest_news")) return new Response('{"message":"invalid ingest token"}', { status: 403 });
      if (url === "https://t.kz/rss") return new Response(`<rss><item><title>Жастар күні</title><link>https://t.kz/9</link><pubDate>${new Date().toISOString()}</pubDate></item></rss>`);
      return new Response("", { status: 404 });
    });
    const report = await runIngest({ supabaseUrl: "https://x.supabase.co", anonKey: "anon", ingestToken: "secret-token-value-0123456789abcdef" });
    expect(report[0].status).toBe("error");
    expect(report[0].error).not.toContain("secret-token");
    const ingest = calls.find((c) => c.url.endsWith("/rpc/ingest_news"))?.body as { p_items: unknown[]; p_token: string };
    expect(ingest.p_items).toHaveLength(1);
  });
});
