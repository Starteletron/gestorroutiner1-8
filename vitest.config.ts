import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.vitest.{ts,tsx}", "src/lib/__tests__/lavajato-rules.test.ts", "src/lib/__tests__/payroll-rules.test.ts"],
    setupFiles: ["src/test/setup.ts"],
    maxWorkers: 2,
  },
});
