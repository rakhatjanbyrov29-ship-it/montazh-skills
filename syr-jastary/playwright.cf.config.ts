import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Сол e2e тестері, бірақ Cloudflare Workers жергілікті ортасында (workerd).
// Алдымен: npm run cf:build
export default defineConfig({
  ...base,
  webServer: {
    command: "npx wrangler dev --port 3200 --ip 127.0.0.1",
    url: "http://localhost:3200/kz",
    reuseExistingServer: false,
    timeout: 90_000,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
});
