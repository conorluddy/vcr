import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { handleSessionRequest } from "../../../packages/cli/src/studio-api.js";

// The session endpoints `vcr studio` serves, over a temporary workspace holding a copy of the contract's demo
// fixture as session "demo". Started by the Vite dev server (devSessionServer.ts); prints its port, then serves.
// Writes land in the copy, never in the fixture.

const DEMO_SESSION_ID = "demo";
const harnessRoot = resolve(import.meta.dirname, "../../..");
const workspaceRoot = mkdtempSync(join(tmpdir(), "vcr-studio-dev-"));
writeFileSync(join(workspaceRoot, "vcr.json"), "{}\n");
cpSync(
  join(harnessRoot, "packages/studio-session/fixtures/demo-session"),
  join(workspaceRoot, "studio", DEMO_SESSION_ID),
  { recursive: true },
);

const server = createServer((request, response) => {
  const path = decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/");
  if (path === "/__vcr/studio") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ app: "vcr-studio", workspace: workspaceRoot }));
    return;
  }
  if (!handleSessionRequest({ harnessRoot, workspaceRoot }, request, response, path)) {
    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { code: "NOT_FOUND", message: "Unknown path.", retryable: false } }));
  }
});
server.listen(0, "127.0.0.1", () => {
  const { port } = server.address() as AddressInfo;
  process.stdout.write(`${JSON.stringify({ port, workspaceRoot })}\n`);
});
