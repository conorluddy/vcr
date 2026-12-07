import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { dirname, basename, extname, join, normalize, resolve, sep } from "node:path";
import { fail, ok } from "./result.types.js";
import { handleSessionRequest } from "./studio-api.js";
import { ensureStudioSession, type StudioCommandContext } from "./studio-rounds.js";

const imageTypes: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

export function loadSeed(input: string | undefined) {
  const data = input ? JSON.parse(readFileSync(input, "utf8")) : {};
  if (!data || typeof data !== "object" || Array.isArray(data)) throw Error("The brief must be a JSON object.");
  for (const [field, limit] of [["name", 80], ["brief", Infinity], ["copy", 1200], ["image", Infinity]] as const) {
    if (data[field] !== undefined && (typeof data[field] !== "string" || data[field].length > limit))
      throw Error(`Invalid ${field}; use a string within the studio field limit.`);
  }
  for (const field of ["width", "height"]) {
    if (data[field] !== undefined && (!Number.isInteger(data[field]) || data[field] < 64 || data[field] > 4096))
      throw Error(`${field} must be a whole number between 64 and 4096.`);
  }
  if (data.count !== undefined && ![10, 20, 50, 100].includes(data.count)) throw Error("Choose 10, 20, 50 or 100 variants.");
  let asset;
  if (data.image) {
    const mime = imageTypes[extname(data.image).toLowerCase()];
    if (!mime) throw Error("Use a PNG, JPEG or WebP image.");
    asset = `data:${mime};base64,${readFileSync(resolve(dirname(input!), data.image)).toString("base64")}`;
  }
  return { name: data.name, brief: data.brief, copy: data.copy, width: data.width, height: data.height, count: data.count, image: asset && { fileName: basename(data.image), dataUrl: asset } };
}

export const DEFAULT_STUDIO_PORT = 5174;
const SESSION_PATTERN = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const mimeTypes: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".ico": "image/x-icon" };

/** Where the built app lives: `apps/studio/dist` in the harness checkout, the same path inside the plugin. */
export function studioDistDirectory(harness: string) {
  return join(harness, "apps/studio/dist");
}

/** Serves the built studio on loopback, plus the in-memory session seeds the CLI posts. Resolves once listening. */
export function serveStudio(dist: string, port: number, sessions?: { harnessRoot: string; workspaceRoot: string }): Promise<Server> {
  const seeds = new Map<string, string>();
  const server = createServer((request, response) => {
    const send = (status: number, body: string | Buffer, type = "text/plain; charset=utf-8") => { response.writeHead(status, { "content-type": type, "cache-control": "no-store" }); response.end(body); };
    // A page on another site cannot read this server by rebinding its hostname to loopback.
    if (!new Set([`127.0.0.1:${port}`, `localhost:${port}`]).has(request.headers.host ?? "")) return send(403, "Forbidden host");
    let path: string;
    try { path = decodeURIComponent(((request.url ?? "/").split("?")[0] ?? "/")); } catch { return send(400, "Bad path"); }
    if (path === "/__vcr/studio") return send(200, JSON.stringify({ app: "vcr-studio", workspace: sessions?.workspaceRoot ?? null }), mimeTypes[".json"]);
    if (path.startsWith("/__vcr/sessions/")) {
      if (!sessions) return send(404, JSON.stringify({ error: { code: "WORKSPACE_NOT_FOUND", message: "This studio server has no workspace; restart it from a VCR workspace.", retryable: false } }), mimeTypes[".json"]);
      if (handleSessionRequest(sessions, request, response, path)) return;
    }
    const seedSession = /^\/__vcr\/seeds\/([^/]+)$/.exec(path)?.[1];
    if (seedSession) {
      if (!SESSION_PATTERN.test(seedSession)) return send(400, "Invalid session");
      if (request.method === "GET") return seeds.has(seedSession) ? send(200, seeds.get(seedSession)!, mimeTypes[".json"]) : send(404, "No seed");
      // The custom header forces a CORS preflight, so a web page cannot post a seed.
      if (request.method !== "PUT" || request.headers["x-vcr-studio"] !== "1") return send(403, "Forbidden");
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => { seeds.set(seedSession, Buffer.concat(chunks).toString("utf8")); send(204, ""); });
      return;
    }
    const requested = normalize(join(dist, path));
    const isInside = requested === dist || requested.startsWith(dist + sep);
    // Unknown paths without an extension are studio routes (/w/...), which the app resolves itself.
    const file = isInside && existsSync(requested) && extname(requested) ? requested : extname(path) ? null : join(dist, "index.html");
    if (!file || !existsSync(file)) return send(404, "Not found");
    send(200, readFileSync(file), mimeTypes[extname(file)] ?? "application/octet-stream");
  });
  return new Promise((resolveListening, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolveListening(server));
  });
}

/** Builds the app when its dist is missing (harness checkout only; the plugin ships it built). */
export function ensureStudioBuild(harness: string, rebuild: boolean) {
  const dist = studioDistDirectory(harness);
  if (!rebuild && existsSync(join(dist, "index.html"))) return ok(dist);
  if (!existsSync(join(harness, "pnpm-workspace.yaml"))) return fail("STUDIO_BUILD_MISSING", `The studio is not built at ${dist}. Reinstall the VCR plugin.`);
  const build = spawnSync("pnpm", ["--filter", "@vcr/studio", "build"], { cwd: harness, encoding: "utf8" });
  if (build.status !== 0 || !existsSync(join(dist, "index.html"))) return fail("STUDIO_BUILD_FAILED", `pnpm --filter @vcr/studio build failed: ${build.stderr || build.stdout || build.error?.message}`);
  return ok(dist);
}

export async function launchStudio(harness: string, options: { session: string | undefined; input: string | undefined; urlOnly: boolean; rebuild: boolean; port: number; serve: boolean; workspaceRoot?: string }) {
  const { session, input, urlOnly, port } = options;
  if (input && !session) return fail("INVALID_ARGUMENT", "Supply --session <name> with --input so retries reopen that session.");
  if (session && !SESSION_PATTERN.test(session)) return fail("INVALID_ARGUMENT", "Use a short lowercase session name with letters, digits, hyphens or underscores.");
  const build = ensureStudioBuild(harness, options.rebuild);
  if (!build.ok) return build;
  if (options.serve) {
    try { await serveStudio(build.value, port, options.workspaceRoot ? { harnessRoot: harness, workspaceRoot: options.workspaceRoot } : undefined); } catch (error) { return fail("STUDIO_SERVE_FAILED", `Could not listen on port ${port}: ${error}`); }
    return new Promise<never>(() => undefined);
  }
  const origin = `http://127.0.0.1:${port}`;
  const isSessionBrief = input !== undefined && isSessionBriefFile(input);
  if (isSessionBrief && !options.workspaceRoot) return fail("WORKSPACE_NOT_FOUND", "A session brief is stored in a workspace. Run `vcr workspace init`, or pass --workspace <dir>.");
  const running = await studioInfo(origin);
  if (running && options.workspaceRoot && running.workspace !== options.workspaceRoot && session) {
    return fail("STUDIO_WORKSPACE_MISMATCH", `The studio on port ${port} serves ${running.workspace ?? "no workspace"}, not ${options.workspaceRoot}. Stop that server, or use --port <number> for this workspace.`);
  }
  if (!running) {
    const workspaceArguments = options.workspaceRoot ? ["--workspace", options.workspaceRoot] : [];
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1] ?? "", "studio", "--serve", "--port", String(port), ...workspaceArguments], { detached: true, stdio: "ignore" });
    child.unref();
    if (!(await waitForStudioServer(origin))) return fail("STUDIO_SERVE_FAILED", `The studio server did not start on port ${port}. Another program may hold it; try --port <number>.`, true);
  }
  if (isSessionBrief) {
    let brief: unknown;
    try { brief = JSON.parse(readFileSync(input!, "utf8")); } catch (error) { return fail("INVALID_ARGUMENT", `Could not read the brief ${input}: ${error}`); }
    const created = ensureStudioSession({ harnessRoot: harness, workspaceRoot: options.workspaceRoot!, now: new Date() } satisfies StudioCommandContext, session!, brief);
    if (!created.ok) return created;
  } else if (input) {
    let seed;
    try { seed = loadSeed(input); } catch (error) { return fail("STUDIO_SESSION_FAILED", String(error)); }
    const posted = await fetch(`${origin}/__vcr/seeds/${session}`, { method: "PUT", headers: { "x-vcr-studio": "1" }, body: JSON.stringify(seed) });
    if (!posted.ok) return fail("STUDIO_SESSION_FAILED", `The studio server refused the session seed (${posted.status}).`, true);
  }
  const url = session ? `${origin}/?session=${session}` : origin + "/";
  if (!urlOnly) {
    const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer.exe" : "xdg-open";
    const result = spawnSync(opener, [url], { encoding: "utf8" });
    if (result.error || result.status !== 0) return fail("STUDIO_OPEN_FAILED", `Could not open ${url}: ${result.error?.message || result.stderr || result.status}. Use --print-url with a visible browser.`, true);
  }
  return ok({ url });
}

async function studioInfo(origin: string): Promise<{ workspace: string | null } | undefined> {
  try {
    const info = (await (await fetch(`${origin}/__vcr/studio`)).json()) as { app?: string; workspace?: string | null };
    return info.app === "vcr-studio" ? { workspace: info.workspace ?? null } : undefined;
  } catch { return undefined; }
}

async function isStudioServer(origin: string) {
  return (await studioInfo(origin)) !== undefined;
}

/** A session brief names a title and direction; the older seed format names a brief and copy. */
function isSessionBriefFile(input: string): boolean {
  try { const data = JSON.parse(readFileSync(input, "utf8")); return Boolean(data) && typeof data === "object" && ("direction" in data || "title" in data); }
  catch { return false; }
}

async function waitForStudioServer(origin: string) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (await isStudioServer(origin)) return true;
    await new Promise((done) => setTimeout(done, 100));
  }
  return false;
}
