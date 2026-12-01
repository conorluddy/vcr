import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, linkSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { fail, ok } from "./result.types.js";

const imageTypes: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

function loadSeed(input: string | undefined) {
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
  return { id: randomUUID(), name: data.name, brief: data.brief, copy: data.copy, width: data.width, height: data.height, count: data.count, asset };
}

function sessionHtml(app: string, seed: ReturnType<typeof loadSeed>) {
  const read = (file: string) => readFileSync(join(app, file), "utf8");
  const css = read("studio.css").replace(/url\("(fonts\/[^"]+)"\)/g, (_, file: string) =>
    `url("data:font/woff2;base64,${readFileSync(join(app, file)).toString("base64")}")`);
  return read("index.html")
    .replace('<link rel="stylesheet" href="studio.css" />', () => `<style>${css}</style>`)
    .replace('<script src="art.js"></script>', () =>
      `<script type="application/json" id="launch-seed">${JSON.stringify(seed).replaceAll("<", "\\u003c")}</script>\n<script>${read("art.js")}</script>`)
    .replace('<script src="studio.js"></script>', () => `<script>${read("studio.js")}</script>`)
    .replace("</html>", () => `<!-- ${read("fonts/LICENSE-Geist.txt").replaceAll("--", "—")} -->\n</html>`);
}

export function launchStudio(harness: string, workspace: string | null | undefined, session: string | undefined, input: string | undefined, urlOnly: boolean) {
  const app = join(harness, "apps/design-studio");
  let file = join(app, "index.html");
  if (input && !session) return fail("INVALID_ARGUMENT", "Supply --session <name> with --input so retries reopen that session.");
  if (session) {
    if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(session)) return fail("INVALID_ARGUMENT", "Use a short lowercase session name with letters, digits, hyphens or underscores.");
    if (!workspace) return fail("WORKSPACE_REQUIRED", "Select a VCR workspace for the studio session.");
    file = join(workspace, "output", "design-studio", session + ".html");
    if (!existsSync(file)) {
      try {
        const html = sessionHtml(app, loadSeed(input));
        mkdirSync(dirname(file), { recursive: true });
        const temp = file + "." + randomUUID();
        writeFileSync(temp, html, { flag: "wx", mode: 0o600 });
        try { linkSync(temp, file); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
        finally { unlinkSync(temp); }
      } catch (error) { return fail("STUDIO_SESSION_FAILED", String(error)); }
    }
  }
  const url = pathToFileURL(file).href;
  if (!urlOnly) {
    const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer.exe" : "xdg-open";
    const result = spawnSync(opener, [file], { encoding: "utf8" });
    if (result.error || result.status !== 0) return fail("STUDIO_OPEN_FAILED", `Could not open ${file}: ${result.error?.message || result.stderr || result.status}. Use --print-url with a visible browser.`, true);
  }
  return ok({ url, file });
}
