/**
 * Netlify Scheduled Function: әр 15 минут сайын жастар жаңалықтарын жинайды.
 * Қажетті айнымалылар (Netlify → Site configuration → Environment variables):
 *   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY — сайтта бұрыннан бар;
 *   NEWS_INGEST_TOKEN — әкімшілік панельде (Жаңалық агрегаторы) жасалған кілт.
 * Кесте тек production жариялымында іске қосылады (Netlify ережесі).
 */
import { runIngest } from "../../src/lib/aggregator/ingest";

export default async function handler(): Promise<Response> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const ingestToken = process.env.NEWS_INGEST_TOKEN;
  if (!supabaseUrl || !anonKey || !ingestToken) {
    console.log("news-aggregator: айнымалылар бапталмаған (NEWS_INGEST_TOKEN немесе Supabase), жинау өткізілді");
    return new Response("not configured", { status: 200 });
  }
  try {
    const report = await runIngest({ supabaseUrl, anonKey, ingestToken });
    for (const r of report) {
      console.log(`news-aggregator ${r.source}: ${r.status}, жаңа ${r.added} / табылды ${r.found}${r.error ? ` — ${r.error}` : ""}`);
    }
    return Response.json({ ok: true, added: report.reduce((n, r) => n + r.added, 0) });
  } catch (e) {
    console.log("news-aggregator: қате —", e instanceof Error ? e.message : String(e));
    return new Response("error", { status: 500 });
  }
}

export const config = { schedule: "*/15 * * * *" };
