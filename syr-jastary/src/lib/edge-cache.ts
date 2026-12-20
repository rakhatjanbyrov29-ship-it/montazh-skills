/**
 * Cloudflare Workers үшін жария беттердің қысқа edge-кэші.
 *
 * Тегін тарифта бір сұранысқа 10 мс CPU беріледі. Next.js бетін әр
 * сұраныста қайта салу осы шектен асып кетуі мүмкін, сондықтан дайын
 * жария бетті Cloudflare Cache API-де сақтаймыз. Netlify-дағы ISR сияқты
 * (`revalidate = 60`): 60 секундтан ескі бет бірден беріледі, ал жаңасы
 * фонда салынады (stale-while-revalidate). Әкімшілік, API, server action және cookie
 * орнататын жауаптар ешқашан кэштелмейді.
 *
 * Модуль Cloudflare-ға тәуелсіз: тек стандартты Request/Response.
 */

/** Бет осынша секунд «жаңа» саналады, кейін фонда жаңартылады. */
export const PAGE_TTL_SECONDS = 60;
export const IMAGE_TTL_SECONDS = 86_400;
/** Ескі көшірме кэште осынша уақыт сақталады (жаңарту сәтсіз болса да бет ашылады). */
export const KEEP_SECONDS = 86_400;

const PUBLIC_PAGE = /^\/(kz|ru)(\/|$)/;
const PUBLIC_FILES = new Set(["/sitemap.xml", "/robots.txt"]);
const IMAGE_PATH = "/_next/image";

/** Next.js клиенттік навигациясының тақырыптары (RSC). */
const ROUTER_HEADERS = ["rsc", "next-router-prefetch", "next-router-state-tree", "next-router-segment-prefetch"];

export type CachePlan = { key: string; ttl: number };

/**
 * Сұраныс кэштеледі ме және қай кілтпен. `null` — кэшсіз, тікелей Next.js-ке.
 * `version` — Worker нұсқасы: жаңа жариялаудан кейін ескі беттер (ескі CSS/JS
 * файлдарына сілтейтін) кэштен берілмейді.
 */
export function planEdgeCache(request: Request, version = ""): CachePlan | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);

  // Server action немесе draft/preview режимі — әрқашан жаңа жауап.
  if (request.headers.has("next-action")) return null;
  const cookie = request.headers.get("cookie") ?? "";
  if (/(^|;\s*)__prerender_bypass=/.test(cookie)) return null;

  if (url.pathname === IMAGE_PATH) {
    return { key: withVersion(url, version), ttl: IMAGE_TTL_SECONDS };
  }

  const isPage = PUBLIC_PAGE.test(url.pathname);
  if (!isPage && !PUBLIC_FILES.has(url.pathname)) return null;

  // RSC сұранысы тақырыптарға қарай өзгереді. Next.js олардың хэшін `_rsc`
  // параметріне жазады, сондықтан тек `_rsc` бар болса ғана кэштейміз.
  const hasRouterHeaders = ROUTER_HEADERS.some((h) => request.headers.has(h));
  if (hasRouterHeaders && !url.searchParams.has("_rsc")) return null;
  if (!hasRouterHeaders && url.searchParams.has("_rsc")) return null;

  return { key: withVersion(url, version), ttl: PAGE_TTL_SECONDS };
}

/** Кэш кілтіне нұсқаны қосу (сұраныстың өзі өзгермейді). */
function withVersion(url: URL, version: string): string {
  if (!version) return url.toString();
  const key = new URL(url);
  key.searchParams.set("__sjv", version);
  return key.toString();
}

/** Жауапты кэшке салуға бола ма. */
export function isStorable(response: Response): boolean {
  if (response.status !== 200 && response.status !== 404) return false;
  // Cookie орнататын жауап жеке болуы мүмкін — ортақ кэшке салмаймыз.
  // Жария беттер (/kz, /ru) cookie мен тақырыптарды оқымайды, сондықтан
  // Next.js «no-store» десе де, олардың мазмұны барлық келушіге бірдей.
  if (response.headers.has("set-cookie")) return false;
  return response.body !== null;
}

export const ORIGINAL_CC_HEADER = "x-sj-origin-cache-control";
export const STORED_AT_HEADER = "x-sj-stored-at";

/** Кэшке салынатын көшірме: сақтау мерзімін біз береміз, браузердің тақырыбын сақтаймыз. */
export function toCacheEntry(response: Response, now: number = Date.now()): Response {
  const headers = new Headers(response.headers);
  headers.set(ORIGINAL_CC_HEADER, response.headers.get("cache-control") ?? "");
  headers.set(STORED_AT_HEADER, String(now));
  headers.set("cache-control", `public, max-age=${KEEP_SECONDS}`);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** Кэштегі көшірме әлі жаңа ма (жоқ болса — фонда жаңарту керек). */
export function isFresh(cached: Response, ttl: number, now: number = Date.now()): boolean {
  const stored = Number(cached.headers.get(STORED_AT_HEADER));
  return Number.isFinite(stored) && stored > 0 && now - stored < ttl * 1000;
}

/**
 * Ескі көшірменің уақытын жаңарту. Фондық жаңарту жүріп жатқанда келген
 * басқа сұраныстар бетті қайта салмауы үшін (бір бет — бір жаңарту).
 */
export function touchEntry(cached: Response, now: number = Date.now()): Response {
  const headers = new Headers(cached.headers);
  headers.set(STORED_AT_HEADER, String(now));
  return new Response(cached.body, { status: cached.status, statusText: cached.statusText, headers });
}

/** Кэштен алынған жауапты браузерге қайтару: бастапқы Cache-Control қалпына келеді. */
export function fromCacheEntry(cached: Response, state: "HIT" | "STALE" = "HIT"): Response {
  const headers = new Headers(cached.headers);
  const original = headers.get(ORIGINAL_CC_HEADER);
  headers.delete(ORIGINAL_CC_HEADER);
  headers.delete(STORED_AT_HEADER);
  if (original) headers.set("cache-control", original);
  else headers.delete("cache-control");
  headers.set("x-edge-cache", state);
  return new Response(cached.body, { status: cached.status, statusText: cached.statusText, headers });
}
