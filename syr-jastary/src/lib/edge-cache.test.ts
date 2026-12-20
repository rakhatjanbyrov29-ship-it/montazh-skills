import { describe, expect, it } from "vitest";
import { fromCacheEntry, isFresh, isStorable, planEdgeCache, toCacheEntry, touchEntry } from "./edge-cache";

const req = (path: string, init: RequestInit = {}) => new Request(`https://syr.example.workers.dev${path}`, init);

describe("planEdgeCache", () => {
  it("жария беттерді 60 с кэштейді", () => {
    for (const p of ["/kz", "/ru", "/kz/news", "/ru/news?region=kyzylorda", "/kz/events/1", "/sitemap.xml"]) {
      expect(planEdgeCache(req(p))?.ttl, p).toBe(60);
    }
  });

  it("әкімшілік, API, түбір және басқа жолдарды кэштемейді", () => {
    for (const p of ["/", "/admin", "/admin/login", "/admin/mfa", "/api/ai", "/kzx", "/news", "/_next/data/x.json"]) {
      expect(planEdgeCache(req(p)), p).toBeNull();
    }
  });

  it("GET-тен басқа әдістерді және server action-ды кэштемейді", () => {
    expect(planEdgeCache(req("/kz", { method: "POST" }))).toBeNull();
    expect(planEdgeCache(req("/kz", { headers: { "next-action": "abc" } }))).toBeNull();
  });

  it("draft режимін кэштемейді", () => {
    expect(planEdgeCache(req("/kz", { headers: { cookie: "a=1; __prerender_bypass=x" } }))).toBeNull();
  });

  it("RSC сұранысын тек _rsc параметрімен кэштейді", () => {
    expect(planEdgeCache(req("/kz/news", { headers: { rsc: "1" } }))).toBeNull();
    expect(planEdgeCache(req("/kz/news?_rsc=abc"))).toBeNull();
    const plan = planEdgeCache(req("/kz/news?_rsc=abc", { headers: { rsc: "1" } }));
    expect(plan?.key).toContain("_rsc=abc");
  });

  it("суреттерді бір тәулік кэштейді", () => {
    expect(planEdgeCache(req("/_next/image?url=%2Fimg%2Flogo.jpg&w=64&q=75"))?.ttl).toBe(86_400);
  });
});

describe("isStorable", () => {
  it("cookie орнататын жауапты сақтамайды", () => {
    expect(isStorable(new Response("x", { headers: { "set-cookie": "sb=1" } }))).toBe(false);
  });
  it("қате мен бағыттауды сақтамайды", () => {
    expect(isStorable(new Response("x", { status: 500 }))).toBe(false);
    expect(isStorable(new Response(null, { status: 307, headers: { location: "/kz" } }))).toBe(false);
  });
  it("200 және 404 сақталады", () => {
    expect(isStorable(new Response("ok"))).toBe(true);
    expect(isStorable(new Response("nf", { status: 404 }))).toBe(true);
  });
});

describe("кэш жазбасы", () => {
  it("TTL береді және браузерге бастапқы Cache-Control қайтарады", async () => {
    const original = new Response("<html>", { headers: { "cache-control": "private, no-store", "content-type": "text/html" } });
    const entry = toCacheEntry(original, 1_000_000);
    expect(entry.headers.get("cache-control")).toBe("public, max-age=86400");
    expect(isFresh(entry, 60, 1_000_000 + 59_000)).toBe(true);
    expect(isFresh(entry, 60, 1_000_000 + 61_000)).toBe(false);
    const back = fromCacheEntry(entry);
    expect(back.headers.get("cache-control")).toBe("private, no-store");
    expect(back.headers.get("x-edge-cache")).toBe("HIT");
    expect(back.headers.get("x-sj-stored-at")).toBeNull();
    expect(await back.text()).toBe("<html>");
    expect(fromCacheEntry(toCacheEntry(new Response("a")), "STALE").headers.get("x-edge-cache")).toBe("STALE");
  });
});

describe("фондық жаңарту", () => {
  it("ескі көшірмені уақытша жаңа деп белгілейді, мазмұны мен тақырыптары сақталады", async () => {
    const entry = toCacheEntry(new Response("old", { headers: { "cache-control": "s-maxage=60" } }), 1_000);
    expect(isFresh(entry, 60, 100_000)).toBe(false);
    const touched = touchEntry(entry.clone(), 100_000);
    expect(isFresh(touched, 60, 100_000 + 30_000)).toBe(true);
    const back = fromCacheEntry(touched);
    expect(back.headers.get("cache-control")).toBe("s-maxage=60");
    expect(await back.text()).toBe("old");
  });
});

describe("жариялау нұсқасы", () => {
  it("әр нұсқаның кэш кілті бөлек", () => {
    const a = planEdgeCache(req("/kz/news?category=sport"), "v1")!.key;
    const b = planEdgeCache(req("/kz/news?category=sport"), "v2")!.key;
    expect(a).not.toBe(b);
    expect(a).toContain("category=sport");
    expect(planEdgeCache(req("/kz"))!.key).toBe("https://syr.example.workers.dev/kz");
  });
});
