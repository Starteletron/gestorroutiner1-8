import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

/**
 * Build do aplicativo desktop (Electron): somente Login + PDV.
 * Sem PWA e sem as rotas/páginas do restante do sistema, para que o
 * código-fonte dos demais módulos não seja distribuído no instalador.
 */
export default defineConfig({
  base: "./",
  build: {
    target: "esnext",
    outDir: "dist-desktop",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(__dirname, "desktop.html"),
    },
  },
  optimizeDeps: {
    esbuildOptions: { target: "esnext" },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
