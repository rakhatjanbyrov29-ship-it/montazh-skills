import { defineConfig } from "vitest/config";

// Тек модульдік тесттер (src/**/*.test.ts). Playwright тесттері — tests/ ішінде, бөлек іске қосылады.
export default defineConfig({
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
