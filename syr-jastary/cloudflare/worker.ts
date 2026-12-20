/**
 * Cloudflare Workers кіру нүктесі: OpenNext жинаған Next.js серверін
 * жария беттерге арналған edge-кэшпен орайды (src/lib/edge-cache.ts).
 * Әкімшілік, API, кіру және 2FA кэшке ешқашан түспейді.
 */
// `.open-next/worker.js` файлын `opennextjs-cloudflare build` жасайды (жинаққа дейін жоқ).
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import openNext from "../.open-next/worker.js";
import { fromCacheEntry, isFresh, isStorable, planEdgeCache, toCacheEntry, touchEntry } from "../src/lib/edge-cache";

type Ctx = { waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void };
type Handler = { fetch(request: Request, env: unknown, ctx: Ctx): Promise<Response> };
type Env = { CF_VERSION_METADATA?: { id?: string } };

const next = openNext as Handler;

/** Next.js-тен жаңа жауап алып, кэшке салу. Браузерге берілетін көшірмені қайтарады. */
async function renderAndStore(request: Request, key: Request, cache: Cache, env: unknown, ctx: Ctx) {
  const response = await next.fetch(request, env, ctx);
  if (!isStorable(response)) return response;
  const [forClient, forCache] = response.body!.tee();
  const init = { status: response.status, statusText: response.statusText };
  const stored = toCacheEntry(new Response(forCache, { ...init, headers: response.headers }));
  ctx.waitUntil(cache.put(key, stored).catch(() => {}));
  const headers = new Headers(response.headers);
  headers.set("x-edge-cache", "MISS");
  return new Response(forClient, { ...init, headers });
}

const worker = {
  async fetch(request: Request, env: unknown, ctx: Ctx): Promise<Response> {
    // Әр жариялаудың өз кэші: ескі нұсқаның беттері жаңа сайтта көрінбейді
    const plan = planEdgeCache(request, (env as Env)?.CF_VERSION_METADATA?.id ?? "");
    if (!plan) return next.fetch(request, env, ctx);

    const cache = (globalThis.caches as unknown as { default: Cache }).default;
    const key = new Request(plan.key, { method: "GET" });
    const cached = await cache.match(key);
    if (!cached) return renderAndStore(request, key, cache, env, ctx);
    if (isFresh(cached, plan.ttl)) return fromCacheEntry(cached);

    // Ескі көшірмені бірден береміз, жаңасын фонда саламыз (ISR сияқты).
    // Алдымен көшірмені «жаңа» деп белгілейміз: қатар келген сұраныстар
    // бетті қайта салмайды, CPU бір ғана жаңартуға жұмсалады.
    await cache.put(key, touchEntry(cached.clone())).catch(() => {});
    ctx.waitUntil(
      renderAndStore(new Request(request.url, { headers: request.headers }), key, cache, env, ctx)
        .then((r) => r.body?.cancel())
        .catch(() => {}),
    );
    return fromCacheEntry(cached, "STALE");
  },
};

export default worker;
