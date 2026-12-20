/**
 * Жаңалық агрегаторы: бір рет жинап, Supabase-ке жазады. GitHub Actions әр 15 минут сайын іске қосады.
 * Сыртқы пакетсіз жұмыс істейді: node --experimental-strip-types scripts/news-ingest.mts
 *
 * Айнымалылар (GitHub → Settings → Secrets and variables → Actions):
 *   SUPABASE_URL, SUPABASE_ANON_KEY, NEWS_INGEST_TOKEN
 * Кілттер логқа шығарылмайды.
 */
import { runIngest } from "../src/lib/aggregator/ingest.ts";

const supabaseUrl = process.env.SUPABASE_URL ?? "";
const anonKey = process.env.SUPABASE_ANON_KEY ?? "";
const ingestToken = process.env.NEWS_INGEST_TOKEN ?? "";

const missing = [
  !/^(https:\/\/[a-z0-9-]+\.supabase\.co|http:\/\/127\.0\.0\.1:\d+)\/?$/.test(supabaseUrl) && "SUPABASE_URL",
  !anonKey && "SUPABASE_ANON_KEY",
  ingestToken.length < 32 && "NEWS_INGEST_TOKEN",
].filter(Boolean);
if (missing.length) {
  console.error(`Бапталмаған айнымалылар: ${missing.join(", ")}`);
  process.exit(1);
}

const started = Date.now();
try {
  const report = await runIngest({ supabaseUrl, anonKey, ingestToken }, 45_000);
  for (const r of report) {
    console.log(`${r.source.padEnd(18)} ${r.status.padEnd(5)} жаңа ${String(r.added).padStart(3)} / табылды ${String(r.found).padStart(3)}${r.error ? `  — ${r.error}` : ""}`);
  }
  const added = report.reduce((n, r) => n + r.added, 0);
  const failed = report.filter((r) => r.status === "error").length;
  console.log(`Барлығы: жаңа ${added}, қате дереккөз ${failed}/${report.length}, ${((Date.now() - started) / 1000).toFixed(1)} с`);
  // Барлық дереккөз қате берсе (мысалы, кілт жарамсыз) — жүгіріс сәтсіз деп белгіленеді
  if (report.length > 0 && failed === report.length) process.exit(1);
} catch (e) {
  console.error("Жинау тоқтады:", e instanceof Error ? e.message : String(e));
  process.exit(1);
}
