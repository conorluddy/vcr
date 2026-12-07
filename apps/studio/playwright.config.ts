import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT_NUMBER = 5320;
/** `pnpm e2e:watch` opens a visible browser and slows each action so a person can follow along. */
const isWatching = process.env.STUDIO_E2E_WATCH === "1";
const harnessRoot = resolve(import.meta.dirname, "../..");

/**
 * A fresh VCR workspace per run, served by the real `vcr studio` server over the built app. The spec plays the agent
 * with the same CLI commands, so the test covers app, server and session folder together (PRD-0002 §3).
 */
const workspaceRoot = process.env.STUDIO_E2E_WORKSPACE ?? mkdtempSync(join(tmpdir(), "vcr-studio-e2e-"));
writeFileSync(join(workspaceRoot, "vcr.json"), "{}\n");
process.env.STUDIO_E2E_WORKSPACE = workspaceRoot;
process.env.STUDIO_E2E_PORT = String(PORT_NUMBER);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  retries: 0,
  timeout: isWatching ? 600_000 : 120_000,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT_NUMBER}`,
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
    ...(isWatching ? { headless: false, launchOptions: { slowMo: 400 } } : {}),
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `pnpm build && node ${join(harnessRoot, "node_modules/tsx/dist/cli.mjs")} ${join(harnessRoot, "packages/cli/src/index.ts")} studio --serve --port ${PORT_NUMBER} --workspace ${workspaceRoot}`,
    url: `http://127.0.0.1:${PORT_NUMBER}/__vcr/studio`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
