import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { devSessionServer } from "./devSessionServer.ts";

export default defineConfig({
  plugins: [react(), devSessionServer()],
  server: { port: 5173 },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    setupFiles: ["vitest.setup.ts"],
    css: { modules: { classNameStrategy: "non-scoped" } },
  },
});
