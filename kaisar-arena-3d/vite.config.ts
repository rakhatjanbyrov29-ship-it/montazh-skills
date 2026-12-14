import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" — сборку можно открыть из любой папки (превью, Netlify, архив)
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks: (id: string) => (id.includes("node_modules/three/") ? "three" : id.includes("@react-three") ? "r3f" : undefined),
      },
    },
  },
});
