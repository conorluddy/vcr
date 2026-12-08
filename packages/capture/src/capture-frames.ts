// Deterministic frame capture of a browser scene. Contract learned in
// specifications/spikes/browser-capture.md: the page exposes one paused scene with a pure
// seek, the harness owns frame production via beginFrame, and nothing returned from
// evaluate is a framework object.
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFile, unlinkSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { dirname, extname, join, normalize, relative, resolve, sep } from "node:path";
import { createRequire } from "node:module";
import type { Browser, CDPSession, Page } from "playwright";

// === TYPES ===

/** What a scene page must put on `window.__scene` before capture starts. */
export interface SceneContract {
  /** Seconds. The harness captures frames 0 .. round(duration * fps) - 1. */
  duration: number;
  /** Renders the scene at exactly this time. Must be pure: same t, same pixels. */
  seek: (seconds: number) => void;
}

export interface CaptureOptions {
  /** http(s):// URL of the scene page. Use `sceneFile` for a local page: file:// blocks ES module imports. */
  sceneUrl?: string | undefined;
  /** Absolute path to a local scene page; its directory (or `serveRoot`) is served over loopback HTTP for the run. */
  sceneFile?: string | undefined;
  /** Serve this ancestor directory instead of the scene's own, so scenes can reference shared assets and node_modules. */
  serveRoot?: string | undefined;
  /** Scripts to inject before the scene is built, e.g. a library's UMD bundle. */
  scripts?: Array<{ path: string } | { url: string }>;
  width: number;
  height: number;
  fps: number;
  /** Explicit frame list; defaults to the whole duration in order. */
  frames?: number[];
  /** Where PNGs go; omitted means hash only. Full renders replace frame-*.png; explicit frame lists update only those frames. */
  outputDirectory?: string | undefined;
  /** Capture every frame twice in a shuffled order and compare hashes. */
  verifyDeterminism?: boolean;
  /**
   * screenshot (default) settles two animation frames then captures; deterministic for DOM, 2D canvas and WebGL.
   * beginframe drives Chromium's frame production explicitly and is faster, but hangs on any page with a canvas.
   */
  captureMode?: CaptureMode | undefined;
  /** Directory whose `node_modules` holds Playwright (the installed plugin's runtime). Omitted means normal module resolution. */
  playwrightRuntimeDirectory?: string | undefined;
  /** Extra Chromium flags, e.g. `--single-process` inside the Codex sandbox. */
  chromiumArgs?: string[] | undefined;
}

export type CaptureMode = "beginframe" | "screenshot";

/** What opening a scene needs; frame-range and output options belong to capture alone. */
export type ScenePageOptions = Pick<CaptureOptions, "sceneUrl" | "sceneFile" | "serveRoot" | "scripts" | "width" | "height" | "captureMode" | "playwrightRuntimeDirectory" | "chromiumArgs">;

export interface OpenScenePage {
  page: Page;
  cdp: CDPSession;
  /** Seconds, from `window.__scene.duration`. */
  duration: number;
  close: () => Promise<void>;
}

export interface CaptureReport {
  width: number;
  height: number;
  fps: number;
  duration_s: number;
  frames: number;
  wall_ms: number;
  frames_per_second: number;
  hashes: string[];
  shuffled_matches_sequential: boolean | null;
  mismatched_frames: number[];
}

/** Chromium flags that keep compositing and rasterisation on one path regardless of frame order. */
export const DETERMINISTIC_CHROMIUM_ARGS = [
  "--disable-threaded-animation",
  "--disable-threaded-scrolling",
  "--disable-checker-imaging",
  // Reused raster tiles can differ by frame history for fractional SVG/DOM transforms.
  "--disable-partial-raster",
  "--disable-image-animation-resync",
  "--disable-lcd-text",
  "--force-device-scale-factor=1",
  "--font-render-hinting=none",
];

/** Extra flags for beginframe mode: the harness, not Chromium's scheduler, decides when a frame is produced. */
export const BEGIN_FRAME_CHROMIUM_ARGS = ["--deterministic-mode", "--enable-begin-frame-control", "--run-all-compositor-stages-before-draw", "--disable-new-content-rendering-timeout"];

// === PUBLIC API ===

export async function captureFrames(options: CaptureOptions): Promise<CaptureReport> {
  const captureMode: CaptureMode = options.captureMode ?? (process.env["VCR_CAPTURE_MODE"] as CaptureMode | undefined) ?? "screenshot";
  const scene = await openScenePage({ ...options, captureMode });
  try {
    const { page, cdp, duration } = scene;
    log("capture.mode", { captureMode });
    const totalFrames = Math.round(duration * options.fps);
    const frames = options.frames ?? Array.from({ length: totalFrames }, (_, index) => index);
    if (options.outputDirectory) {
      mkdirSync(options.outputDirectory, { recursive: true });
      if (options.frames === undefined) {
        for (const entry of readdirSync(options.outputDirectory, { withFileTypes: true })) {
          if (entry.isFile() && /^frame-\d+\.png$/.test(entry.name)) unlinkSync(join(options.outputDirectory, entry.name));
        }
      }
    }

    const startedAt = performance.now();
    const hashes = await captureInOrder(page, cdp, frames, options, captureMode);
    const wallMs = Math.round(performance.now() - startedAt);

    let mismatched: number[] = [];
    let verified: boolean | null = null;
    if (options.verifyDeterminism) {
      const shuffled = shuffle(frames, 0x5eed);
      const again = await captureInOrder(page, cdp, shuffled, { ...options, outputDirectory: undefined }, captureMode);
      mismatched = frames.filter((frame) => hashes[frame] !== again[frame]);
      verified = mismatched.length === 0;
    }
    return {
      width: options.width,
      height: options.height,
      fps: options.fps,
      duration_s: duration,
      frames: frames.length,
      wall_ms: wallMs,
      frames_per_second: Number((frames.length / (wallMs / 1000)).toFixed(2)),
      hashes: frames.map((frame) => hashes[frame]!),
      shuffled_matches_sequential: verified,
      mismatched_frames: mismatched,
    };
  } finally {
    await scene.close();
  }
}

/**
 * Serves the scene, launches deterministic Chromium and waits for `window.__scene`. Shared by capture and lint.
 * The caller owns the page and must call `close`, which shuts the browser and the loopback server.
 */
export async function openScenePage(options: ScenePageOptions): Promise<OpenScenePage> {
  // Resolved, so the server's path-traversal guard compares like with like.
  const root = options.sceneFile ? resolve(options.serveRoot ?? dirname(options.sceneFile)) : null;
  const served = root ? await serveDirectory(root) : null;
  const sceneUrl = served ? `${served.url}/${relative(root!, resolve(options.sceneFile!)).split(sep).map(encodeURIComponent).join("/")}` : options.sceneUrl;
  const closeServer = async (): Promise<void> => {
    if (served) await new Promise<void>((resolve, reject) => {
      served.server.close((error) => error ? reject(error) : resolve());
      served.server.closeAllConnections();
    });
  };
  if (!sceneUrl) {
    await closeServer();
    throw new Error("openScenePage needs sceneUrl or sceneFile");
  }
  log("capture.scene", { url: sceneUrl });
  const extraArgs = [...(options.chromiumArgs ?? []), ...(process.env["VCR_CHROMIUM_EXTRA_ARGS"] ?? "").split(" ").filter(Boolean)];
  let browser: Browser | undefined;
  const close = async (): Promise<void> => {
    try {
      await browser?.close();
    } finally {
      await closeServer();
    }
  };
  try {
    const { chromium } = await loadPlaywright(options.playwrightRuntimeDirectory);
    browser = await chromium.launch({ args: [...DETERMINISTIC_CHROMIUM_ARGS, ...(options.captureMode === "beginframe" ? BEGIN_FRAME_CHROMIUM_ARGS : []), ...extraArgs] });
    const page = await browser.newPage({ viewport: { width: options.width, height: options.height } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    const duration = await openScene(page, sceneUrl, options, root);
    log("capture.ready", { duration });
    return { page, cdp, duration, close };
  } catch (error) {
    await close();
    throw error;
  }
}

/** Lets a seek's scheduled render run and reach the compositor before anything reads pixels or layout. Not for beginframe mode. */
export async function settleFrame(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
}

// === PRIVATE HELPERS ===

function log(event: string, fields: Record<string, unknown> = {}): void {
  process.stderr.write(`${JSON.stringify({ time: new Date().toISOString(), event, ...fields })}\n`);
}

async function openScene(page: Page, sceneUrl: string, options: ScenePageOptions, servingRoot: string | null): Promise<number> {
  const diagnostics: string[] = [];
  const remember = (message: string): void => {
    if (diagnostics.length < 20 && !diagnostics.includes(message)) diagnostics.push(message);
  };
  page.on("response", (response) => {
    if (response.status() >= 400) remember(`HTTP ${response.status()} ${response.url()}`);
  });
  page.on("requestfailed", (request) => remember(`Request failed ${request.url()}: ${request.failure()?.errorText ?? "unknown network error"}`));
  page.on("pageerror", (error) => {
    remember(`Page error: ${error.message}`);
    process.stderr.write(`${JSON.stringify({ event: "page.error", message: error.message })}\n`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      remember(`Console error: ${message.text()}`);
      process.stderr.write(`${JSON.stringify({ event: "page.console.error", text: message.text() })}\n`);
    }
  });
  try {
    await page.goto(sceneUrl);
    for (const script of options.scripts ?? []) await page.addScriptTag(script);
    // Interval polling: under begin-frame control no animation frame fires until the harness asks for one.
    await page.waitForFunction(() => typeof (window as unknown as { __scene?: SceneContract }).__scene?.seek === "function", undefined, { timeout: 10_000, polling: 50 });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new Error([
      `Scene readiness failed: ${sceneUrl}`,
      `Serving root: ${servingRoot ?? "external URL (no local serving root)"}`,
      ...diagnostics,
      ...(diagnostics.length ? [] : ["No failed resource requests or page errors observed; scene did not become ready."]),
      `Cause: ${reason}`,
    ].join("\n"), { cause });
  }
  return page.evaluate(() => (window as unknown as { __scene: SceneContract }).__scene.duration);
}

async function captureInOrder(page: Page, cdp: CDPSession, frames: number[], options: CaptureOptions, captureMode: CaptureMode): Promise<string[]> {
  const hashes: string[] = [];
  for (const frame of frames) {
    const png = await captureSceneFrame({ page, cdp }, frame, options.fps, captureMode);
    hashes[frame] = createHash("sha256").update(png).digest("hex");
    if (frame === frames[0] || frame % 30 === 0) log("capture.frame", { frame, bytes: png.length });
    if (options.outputDirectory) writeFileSync(join(options.outputDirectory, frameFilename(frame)), png);
  }
  return hashes;
}

/** Seek on the delivery frame grid and capture the settled pixels. */
export async function captureSceneFrame({ page, cdp }: Pick<OpenScenePage, "page" | "cdp">, frame: number, fps: number, captureMode: CaptureMode = "screenshot"): Promise<Buffer> {
  await page.evaluate((seconds) => {
    (window as unknown as { __scene: SceneContract }).__scene.seek(seconds);
  }, frame / fps);
  if (captureMode === "beginframe") {
    const result = (await cdp.send("HeadlessExperimental.beginFrame", { screenshot: { format: "png" } })) as { screenshotData?: string };
    if (!result.screenshotData) throw new Error(`beginFrame produced no screenshot for frame ${frame}`);
    return Buffer.from(result.screenshotData, "base64");
  }
  await settleFrame(page);
  return page.screenshot({ type: "png" });
}

export function frameFilename(frame: number): string {
  return `frame-${String(frame).padStart(4, "0")}.png`;
}

/** Deterministic shuffle so a determinism failure reproduces. */
export function shuffle(frames: number[], seed: number): number[] {
  const out = [...frames];
  let state = seed;
  for (let index = out.length - 1; index > 0; index -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const swap = state % (index + 1);
    [out[index], out[swap]] = [out[swap]!, out[index]!];
  }
  return out;
}

const MEDIA_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

/** Loaded lazily so a bundled CLI starts without Playwright installed; only capture needs it. */
async function loadPlaywright(runtimeDirectory: string | undefined): Promise<typeof import("playwright")> {
  if (runtimeDirectory) return createRequire(join(runtimeDirectory, "/"))("playwright") as typeof import("playwright");
  return import("playwright");
}

/** Loopback static server for one scene directory. Symlinked node_modules resolve because readFile follows links. */
function serveDirectory(root: string): Promise<{ server: Server; url: string }> {
  const server = createServer((request, response) => {
    const requestPath = normalize(decodeURIComponent((request.url ?? "/").split("?")[0]!));
    const filePath = join(root, requestPath);
    if (!filePath.startsWith(root)) {
      response.writeHead(403).end();
      return;
    }
    readFile(filePath, (error, data) => {
      if (error) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { "content-type": MEDIA_TYPES[extname(filePath)] ?? "application/octet-stream" }).end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}
