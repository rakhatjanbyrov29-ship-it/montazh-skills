import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

/** Сборка не пройдёт, если в публичный ключ по ошибке вписали секретный service_role: он попал бы в код сайта. */
function forbidSecretKey(mode: string) {
  const key = loadEnv(mode, process.cwd(), "VITE_").VITE_SUPABASE_ANON_KEY ?? "";
  let role = "";
  try {
    role = JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString()).role ?? "";
  } catch {
    /* не JWT */
  }
  if (key.startsWith("sb_secret_") || role === "service_role")
    throw new Error("VITE_SUPABASE_ANON_KEY содержит СЕКРЕТНЫЙ ключ. Впишите публичный ключ anon (publishable).");
}

// base "./" — сборку можно открыть из любой папки (превью, Netlify, архив)
export default defineConfig(({ mode }) => {
  forbidSecretKey(mode);
  return {
    base: "./",
    plugins: [react()],
    build: {
      chunkSizeWarningLimit: 1800,
      rollupOptions: {
        // три страницы: сайт, админ-панель (/admin) и контроль входа (/control). Админка и контроль не загружают 3D.
        input: { main: "index.html", admin: "admin.html", control: "control.html" },
        output: {
          manualChunks: (id: string) => (id.includes("node_modules/three/") ? "three" : id.includes("@react-three") ? "r3f" : undefined),
        },
      },
    },
  };
});
