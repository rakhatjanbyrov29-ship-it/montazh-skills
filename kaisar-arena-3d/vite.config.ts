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
      rolldownOptions: {
        // три страницы: сайт, админ-панель (/admin) и контроль входа (/control). Админка и контроль не загружают 3D.
        input: { main: "index.html", admin: "admin.html", control: "control.html", squad: "squad.html", match: "match.html", fan: "fan.html", vote: "vote.html", clubs: "clubs.html" },
        output: {
          // React — общий для всех страниц; база — отдельно; 3D (three, R3F) — только для сайта со стадионом;
          // постобработка — отдельно, грузится лишь при среднем и высоком качестве. Админка и контроль входа 3D не скачивают.
          codeSplitting: {
            includeDependenciesRecursively: false,
            groups: [
              { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 40 },
              { name: "supabase", test: /node_modules[\\/]@supabase[\\/]/, priority: 40 },
              { name: "effects", test: /node_modules[\\/](postprocessing|n8ao|@react-three[\\/]postprocessing)[\\/]/, priority: 30 },
              {
                name: "three",
                test: /node_modules[\\/](three|three-stdlib|@react-three[\\/](fiber|drei)|gsap|maath|@monogrid|its-fine|zustand|suspend-react|react-use-measure|use-sync-external-store|@babel)[\\/]/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
  };
});
