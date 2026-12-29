import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/planejei/",
  plugins: [react()],
  server: { fs: { allow: [".."] } },
  test: { environment: "jsdom", setupFiles: "src/test-setup.ts" },
});
