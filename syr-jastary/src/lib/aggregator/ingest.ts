/**
 * Агрегатордың бір толық жүгірісі: қосулы дереккөздерді базадан алып, жаңалықтарды
 * жинап, ingest_news RPC арқылы жазады. Тек anon кілт + жеке ingest-кілт қолданылады
 * (service_role қажет емес). Кілттер логқа шығарылмайды.
 */
import { collectSource, type Source } from "./run.ts";

export type IngestEnv = {
  supabaseUrl: string;
  anonKey: string;
  ingestToken: string;
};

export type IngestReport = {
  source: string;
  status: "ok" | "empty" | "error";
  added: number;
  found: number;
  error: string | null;
};

/**
 * Supabase кілттері: ескі anon кілт — JWT (eyJ…), жаңа publishable кілт (sb_publishable_…) — JWT емес.
 * Жаңа кілт тек `apikey` тақырыбында жіберіледі; Authorization-ға тек JWT қойылады.
 */
export function supabaseHeaders(key: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key, "content-type": "application/json" };
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) h.authorization = `Bearer ${key}`;
  return h;
}

async function rest<T>(env: IngestEnv, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${env.supabaseUrl.replace(/\/$/, "")}/rest/v1/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: supabaseHeaders(env.anonKey),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    // Жауап мәтінін ғана қысқартып береміз; сұраныс тақырыптары (кілттер) шығарылмайды
    throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export async function runIngest(env: IngestEnv, budgetMs = 22_000): Promise<IngestReport[]> {
  const started = Date.now();
  const deadline = started + budgetMs;
  const sources = await rest<Source[]>(
    env,
    "news_sources?select=id,name,site_url,kind,feed_url,lang,region,youth_only,images_allowed&enabled=eq.true&feed_url=not.is.null&order=sort",
  );

  const settled = await Promise.allSettled(
    sources.map(async (src): Promise<IngestReport> => {
      const known = new Set(
        await rest<string[]>(env, "rpc/ingest_known_urls", { p_token: env.ingestToken, p_source: src.id }),
      );
      const r = await collectSource(src, { known, maxArticles: 8, deadline });
      const added = await rest<number>(env, "rpc/ingest_news", {
        p_token: env.ingestToken,
        p_source: src.id,
        p_status: r.status,
        p_error: r.error,
        p_items: r.items,
      });
      return {
        source: src.id,
        status: r.status,
        added,
        found: r.items.filter((i) => !i.filtered).length,
        error: r.error,
      };
    }),
  );

  return settled.map((s, i) =>
    s.status === "fulfilled"
      ? s.value
      : {
          source: sources[i].id,
          status: "error" as const,
          added: 0,
          found: 0,
          error: s.reason instanceof Error ? s.reason.message.slice(0, 300) : String(s.reason).slice(0, 300),
        },
  );
}
