import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Тегін тариф: R2/KV/Durable Objects қолданылмайды.
// Жария беттердің кэші — cloudflare/worker.ts ішіндегі Cache API (60 с).
export default defineCloudflareConfig();
