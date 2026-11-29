import { defineConfig, devices } from "@playwright/test";

const PORT_NUMBER = 5320;
/** `pnpm e2e:watch` opens a visible browser and slows each action so a person can follow along. */
const isWatching = process.env.STUDIO_E2E_WATCH === "1";

/** Critical journeys only (PRD-0001 success criteria). Unit and screen behaviour live in Vitest. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  retries: 0,
  // The whole journey generates two rounds and exports, so it outlasts the 30s default.
  timeout: isWatching ? 600_000 : 120_000,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT_NUMBER}`,
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `pnpm dev --port ${PORT_NUMBER} --strictPort`,
    url: `http://localhost:${PORT_NUMBER}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
