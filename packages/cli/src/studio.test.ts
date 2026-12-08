import { existsSync, mkdtempSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { launchStudio, serveStudio } from "./studio.js";
import { createFixtureWorkspace, harnessRoot } from "./test-workspace.js";

const dist = mkdtempSync(join(tmpdir(), "studio-dist-"));
mkdirSync(join(dist, "assets"));
writeFileSync(join(dist, "index.html"), "<div id=root></div>");
writeFileSync(join(dist, "assets", "app.js"), "export {}");
let origin = "";
let close = () => {};

beforeAll(async () => {
  // Port 0 is not allowed by the Host check, so find a free port first.
  const probe = await serveStudio(dist, 0);
  const port = (probe.address() as AddressInfo).port;
  probe.close();
  const server = await serveStudio(dist, port);
  origin = `http://127.0.0.1:${port}`;
  close = () => server.close();
});
afterAll(() => close());

describe("studio server", () => {
  test("serves the app and falls back to index.html for studio routes", async () => {
    expect(await (await fetch(`${origin}/assets/app.js`)).text()).toBe("export {}");
    expect(await (await fetch(`${origin}/w/session-a/r/session-a-r1`)).text()).toBe("<div id=root></div>");
    expect((await fetch(`${origin}/assets/missing.js`)).status).toBe(404);
  });

  test("does not serve files outside dist", async () => {
    writeFileSync(join(dist, "..", "secret.json"), "{}");
    expect((await fetch(`${origin}/..%2Fsecret.json`)).status).toBe(404);
    expect(await (await fetch(`${origin}/..%2F..%2Fetc%2Fpasswd`)).text()).toBe("<div id=root></div>");
  });

  test("refuses a foreign Host header", async () => {
    const status = await new Promise<number | undefined>((done) => {
      request(`${origin}/`, { headers: { host: "evil.example" } }, (response) => { response.resume(); done(response.statusCode); }).end();
    });
    expect(status).toBe(403);
  });
});

describe("studio launch contract", () => {
  test("--input without --session is rejected", async () => {
    const result = await launchStudio(dist, { session: undefined, input: "brief.json", urlOnly: true, rebuild: false, port: 5999, serve: false });
    expect(result).toMatchObject({ ok: false, error: { code: "INVALID_ARGUMENT" } });
  });

  test("a session name must be a lowercase slug", async () => {
    const result = await launchStudio(dist, { session: "Bad Name", input: undefined, urlOnly: true, rebuild: false, port: 5999, serve: false });
    expect(result).toMatchObject({ ok: false, error: { code: "INVALID_ARGUMENT" } });
  });
});

describe("studio --serve with --input", () => {
  // A harness whose studio is prebuilt, so no pnpm build runs; every other entry points at the real one.
  function prebuiltHarness() {
    const harness = mkdtempSync(join(tmpdir(), "studio-harness-"));
    for (const entry of readdirSync(harnessRoot())) if (entry !== "apps" && entry !== "node_modules") symlinkSync(join(harnessRoot(), entry), join(harness, entry));
    mkdirSync(join(harness, "apps/studio"), { recursive: true });
    symlinkSync(dist, join(harness, "apps/studio/dist"));
    return harness;
  }
  const brief = { title: "Poster", direction: "Bold.", required_copy: ["Hi"], canvas: { width_px: 640, height_px: 400 } };

  test("the session is written before the server starts", async () => {
    const { root } = createFixtureWorkspace();
    const input = join(root, "brief.json");
    writeFileSync(input, JSON.stringify(brief));
    // The serve branch never resolves, so a result here would mean it failed instead.
    const outcome = await Promise.race([launchStudio(prebuiltHarness(), { session: "poster", input, urlOnly: true, rebuild: false, port: 5987, serve: true, workspaceRoot: root }), new Promise((done) => setTimeout(() => done("serving"), 1500))]);
    expect(outcome).toBe("serving");
    expect(existsSync(join(root, "studio/poster/brief.json"))).toBe(true);
  });

  test("an unreadable brief fails with a structured error before serving", async () => {
    const { root } = createFixtureWorkspace();
    const result = await launchStudio(prebuiltHarness(), { session: "poster", input: join(root, "missing.json"), urlOnly: true, rebuild: false, port: 5988, serve: true, workspaceRoot: root });
    expect(result).toMatchObject({ ok: false, error: { code: "INVALID_ARGUMENT", retryable: false } });
  });
});
