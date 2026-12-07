import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { launchStudio, serveStudio } from "./studio.js";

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
