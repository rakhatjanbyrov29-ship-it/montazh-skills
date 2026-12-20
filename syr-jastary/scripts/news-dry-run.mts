/**
 * Агрегаторды базасыз сынау: миграциядағы дереккөздерден жаңалықтарды жинап,
 * нәтижені JSON-ға жазады. Ештеңе базаға жазылмайды.
 *   npx tsx scripts/news-dry-run.mts [out.json] [--all] [--only=id1,id2]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { collectSource, type Source } from "../src/lib/aggregator/run.ts";

const sql = readFileSync(new URL("../supabase/migrations/20261220000000_news_aggregator.sql", import.meta.url), "utf8");
const row = /\('([a-z0-9-]+)', '((?:[^']|'')*)', '([^']+)', '(rss|sitemap|html)', (?:'([^']+)'|null), '(kz|ru)', '(kz|qyzylorda)', (true|false), (true|false),/g;
const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith("--"));
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const sources: (Source & { enabled: boolean })[] = [];
for (const m of sql.matchAll(row)) {
  if (!m[5]) continue;
  sources.push({
    id: m[1], name: m[2].replace(/''/g, "'"), site_url: m[3], kind: m[4] as Source["kind"], feed_url: m[5],
    lang: m[6] as Source["lang"], region: m[7] as Source["region"], youth_only: m[8] === "true",
    images_allowed: false, enabled: m[9] === "true",
  });
}
const list = sources.filter((s) => (only ? only.includes(s.id) : args.includes("--all") || s.enabled));
const t0 = Date.now();
const results = await Promise.all(
  list.map(async (s) => ({ source: s, ...(await collectSource(s, { maxArticles: 8 })), ms: 0 })),
);
for (const r of results) {
  console.log(`${r.source.id.padEnd(18)} ${r.status.padEnd(5)} items=${String(r.items.filter((i) => !i.filtered).length).padStart(3)} filtered=${r.items.filter((i) => i.filtered).length} pages=${r.fetched}${r.error ? "  " + r.error : ""}`);
}
console.log(`total ${results.reduce((n, r) => n + r.items.length, 0)} items in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (out) writeFileSync(out, JSON.stringify(results.map((r) => ({ source: r.source, status: r.status, error: r.error, items: r.items })), null, 1));
