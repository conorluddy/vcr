import { existsSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, watch, type FSWatcher } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { basename, extname, join, sep } from "node:path";
import { ensureJudgmentsEditable, lockJudgments, markRoundJudged, emptyJudgments, ROUND_DIRECTORY_PATTERN, SESSION_ID_PATTERN, SESSION_PATHS, type JudgmentsRecord, type ReferenceManifest, type RoundRecord, type SessionBrief, type VariantRecord } from "@vcr/studio-session";
import { readJson, sessionDirectoryFor, writeJson } from "./studio-rounds.js";
import { listStudioSessionDirectories } from "./studio-session.js";
import { validateStudioSession } from "./validate.js";

// Session endpoints of the studio server (PRD-0002 §2): read the session folder, stream changes, record the
// person's judgments. The agent writes variants; this only reads them and writes judgments.json and round.json.

// === TYPES ===

export interface StudioApiContext {
  harnessRoot: string;
  workspaceRoot: string;
}

const MAX_BODY_BYTES = 5 * 1024 * 1024;
const SSE_DEBOUNCE_MS = 150;
const fileTypes: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml" };
const SAFE_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

// === PUBLIC API ===

/** Handles /__vcr/sessions and /__vcr/sessions/... requests. Returns false when the path is not a session path. */
export function handleSessionRequest(context: StudioApiContext, request: IncomingMessage, response: ServerResponse, path: string): boolean {
  const segments = path.split("/").filter(Boolean);
  if (segments[0] !== "__vcr" || segments[1] !== "sessions") return false;
  const send = (status: number, body: unknown) => { response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }); response.end(JSON.stringify(body)); };
  const problem = (status: number, code: string, message: string, retryable = false) => send(status, { error: { code, message, retryable } });
  if (segments.length === 2) {
    if ((request.method ?? "GET") !== "GET") { problem(405, "METHOD_NOT_ALLOWED", "Use GET."); return true; }
    send(200, { sessions: listSessions(context.workspaceRoot) });
    return true;
  }
  const session = segments[2];
  if (!session || !SESSION_ID_PATTERN.test(session)) { problem(400, "INVALID_ARGUMENT", "Invalid session name."); return true; }
  const directory = sessionDirectoryFor(context.workspaceRoot, session);
  if (!existsSync(join(directory, SESSION_PATHS.brief))) { problem(404, "STUDIO_BRIEF_MISSING", `No session ${session} in this workspace.`); return true; }
  const rest = segments.slice(3);
  const method = request.method ?? "GET";

  if (rest.length === 0 && method === "GET") { send(200, describeSession(directory, session)); return true; }
  if (rest[0] === "events" && rest.length === 1 && method === "GET") { streamEvents(directory, session, request, response); return true; }
  if (rest[0] === "references" && rest.length === 2 && method === "GET") { serveFile(response, directory, [SESSION_PATHS.references, rest[1]!], problem); return true; }
  if (rest[0] !== "rounds" || !rest[1] || !ROUND_DIRECTORY_PATTERN.test(rest[1])) { problem(404, "NOT_FOUND", "Unknown session path."); return true; }
  const roundName = rest[1];
  const roundDirectory = join(directory, SESSION_PATHS.rounds, roundName);
  const round = readJson<RoundRecord>(join(roundDirectory, SESSION_PATHS.roundFile));
  if (!round) { problem(404, "STUDIO_ROUND_MISSING", `No round ${roundName} in session ${session}.`); return true; }

  if (rest.length === 2 && method === "GET") { send(200, describeRound(roundDirectory, round)); return true; }
  if (rest[2] === SESSION_PATHS.variants && rest.length === 4 && method === "GET") { serveFile(response, directory, [SESSION_PATHS.rounds, roundName, SESSION_PATHS.variants, rest[3]!], problem); return true; }
  const isWrite = (rest[2] === "judgments" || rest[2] === "judge") && rest.length === 3;
  if (!isWrite) { problem(404, "NOT_FOUND", "Unknown session path."); return true; }
  const expectedMethod = rest[2] === "judgments" ? "PUT" : "POST";
  if (method !== expectedMethod) { problem(405, "METHOD_NOT_ALLOWED", `Use ${expectedMethod}.`); return true; }
  // The custom header forces a CORS preflight, so a web page cannot write judgments.
  if (request.headers["x-vcr-studio"] !== "1") { problem(403, "FORBIDDEN", "Missing x-vcr-studio: 1 header."); return true; }
  readBody(request, (body) => {
    if (body === undefined) return problem(413, "INVALID_ARGUMENT", "Request body too large.");
    let parsed: unknown;
    try { parsed = JSON.parse(body); } catch { return problem(400, "INVALID_ARGUMENT", "The body must be JSON."); }
    if (rest[2] === "judgments") return putJudgments(context, directory, roundDirectory, round, parsed, send, problem);
    return judgeRound(context, directory, roundDirectory, round, parsed, send, problem);
  });
  return true;
}

// === PRIVATE HELPERS ===

type Send = (status: number, body: unknown) => void;
type Problem = (status: number, code: string, message: string, retryable?: boolean) => void;

/** Every session with a brief, newest activity first, for home's recent sessions. */
function listSessions(workspaceRoot: string) {
  const summaries = listStudioSessionDirectories(workspaceRoot).flatMap((directory) => {
    const session = basename(directory);
    const brief = readJson<SessionBrief>(join(directory, SESSION_PATHS.brief));
    if (!SESSION_ID_PATTERN.test(session) || !brief) return [];
    const roundsDirectory = join(directory, SESSION_PATHS.rounds);
    const names = existsSync(roundsDirectory) ? readdirSync(roundsDirectory).filter((name) => ROUND_DIRECTORY_PATTERN.test(name)).sort() : [];
    const rounds = names.flatMap((name) => { const round = readJson<RoundRecord>(join(roundsDirectory, name, SESSION_PATHS.roundFile)); return round ? [{ name, round }] : []; });
    const latest = rounds.at(-1);
    const timestamps = [brief.created_at, ...rounds.flatMap(({ round }) => Object.entries(round).filter(([key, value]) => key.endsWith("_at") && typeof value === "string").map(([, value]) => value as string))];
    return [{ session, title: brief.title, rounds: rounds.length, latest_round: latest?.name ?? null, latest_round_status: latest?.round.status ?? null, updated_at: timestamps.sort().at(-1)! }];
  });
  return summaries.sort((first, second) => second.updated_at.localeCompare(first.updated_at) || first.session.localeCompare(second.session));
}

function describeSession(directory: string, session: string) {
  const roundsDirectory = join(directory, SESSION_PATHS.rounds);
  const names = existsSync(roundsDirectory) ? readdirSync(roundsDirectory).filter((name) => ROUND_DIRECTORY_PATTERN.test(name)).sort() : [];
  const rounds = names.flatMap((name) => { const round = readJson<RoundRecord>(join(roundsDirectory, name, SESSION_PATHS.roundFile)); return round ? [round] : []; });
  return { session, brief: readJson<SessionBrief>(join(directory, SESSION_PATHS.brief)) ?? null, references: readJson<ReferenceManifest>(join(directory, SESSION_PATHS.referenceManifest)) ?? null, rounds };
}

function describeRound(roundDirectory: string, round: RoundRecord) {
  const variantsDirectory = join(roundDirectory, SESSION_PATHS.variants);
  const names = existsSync(variantsDirectory) ? readdirSync(variantsDirectory).filter((name) => name.endsWith(".json")).sort() : [];
  const variants = names.flatMap((name) => { const variant = readJson<VariantRecord>(join(variantsDirectory, name)); return variant ? [variant] : []; });
  return { round, variants, judgments: readJson<JudgmentsRecord>(join(roundDirectory, SESSION_PATHS.judgmentsFile)) ?? null };
}

function putJudgments(context: StudioApiContext, directory: string, roundDirectory: string, round: RoundRecord, body: unknown, send: Send, problem: Problem): void {
  const editable = ensureJudgmentsEditable(round);
  if (!editable.ok) return problem(409, editable.error.code, editable.error.message, editable.error.retryable);
  const judgments = body as JudgmentsRecord | null;
  if (!judgments || typeof judgments !== "object" || judgments.round !== round.number) return problem(400, "STUDIO_JUDGMENTS_ROUND", `judgments.round must be ${round.number}.`);
  if (judgments.locked !== false) return problem(400, "STUDIO_JUDGMENTS_LOCK", "Judgments stay unlocked until the round is judged; send locked: false.");
  const path = join(roundDirectory, SESSION_PATHS.judgmentsFile);
  const previous = readJson<JudgmentsRecord>(path);
  writeJson(path, judgments);
  const issues = validateStudioSession(context.harnessRoot, directory);
  if (issues.length > 0) {
    if (previous) writeJson(path, previous); else rmSync(path, { force: true });
    return send(422, { error: { code: issues[0]!.code, message: `Judgments rejected: ${issues[0]!.message}`, retryable: false }, issues });
  }
  send(200, { judgments });
}

function judgeRound(context: StudioApiContext, directory: string, roundDirectory: string, round: RoundRecord, body: unknown, send: Send, problem: Problem): void {
  const note = (body as { person_note?: unknown } | null)?.person_note;
  if (note !== undefined && note !== null && typeof note !== "string") return problem(400, "INVALID_ARGUMENT", "person_note must be a string or null.");
  const judged = markRoundJudged(round, { personNote: note && note.trim() !== "" ? note : null, at: new Date().toISOString() });
  if (!judged.ok) return problem(409, judged.error.code, judged.error.message, judged.error.retryable);
  const roundPath = join(roundDirectory, SESSION_PATHS.roundFile);
  const judgmentsPath = join(roundDirectory, SESSION_PATHS.judgmentsFile);
  const previousJudgments = readJson<JudgmentsRecord>(judgmentsPath);
  writeJson(judgmentsPath, lockJudgments(previousJudgments ?? emptyJudgments(round.number)));
  writeJson(roundPath, judged.value);
  const issues = validateStudioSession(context.harnessRoot, directory);
  if (issues.length > 0) {
    writeJson(roundPath, round);
    if (previousJudgments) writeJson(judgmentsPath, previousJudgments); else rmSync(judgmentsPath, { force: true });
    return send(422, { error: { code: issues[0]!.code, message: `Round not sent: ${issues[0]!.message}`, retryable: false }, issues });
  }
  send(200, describeRound(roundDirectory, judged.value));
}

/** Serves one image from the session. Each segment is checked by name and the real path must stay inside the session. */
function serveFile(response: ServerResponse, sessionDirectory: string, segments: string[], problem: Problem): void {
  const [, ...tail] = segments;
  const isSafe = segments.every((segment) => segment !== ".." && !segment.includes("/") && !segment.includes("\\")) && SAFE_FILE_NAME.test(segments.at(-1)!) && tail.length > 0;
  const type = fileTypes[extname(segments.at(-1)!).toLowerCase()];
  if (!isSafe || !type) return problem(404, "NOT_FOUND", "Not an image in this session.");
  const file = join(sessionDirectory, ...segments);
  try {
    const real = realpathSync(file);
    const root = realpathSync(sessionDirectory);
    if (!real.startsWith(root + sep) || !statSync(real).isFile()) return problem(404, "NOT_FOUND", "Not an image in this session.");
    response.writeHead(200, { "content-type": type, "cache-control": "no-store" });
    response.end(readFileSync(real));
  } catch { problem(404, "NOT_FOUND", "Not an image in this session."); }
}

/** Server-sent events: one `change` event per burst of file changes under the session folder. */
function streamEvents(directory: string, session: string, request: IncomingMessage, response: ServerResponse): void {
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
  response.write(`event: open\ndata: ${JSON.stringify({ session })}\n\n`);
  let timer: NodeJS.Timeout | undefined;
  let watcher: FSWatcher | undefined;
  try {
    watcher = watch(directory, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => response.write(`event: change\ndata: ${JSON.stringify({ session })}\n\n`), SSE_DEBOUNCE_MS);
    });
  } catch { response.write(`event: error\ndata: ${JSON.stringify({ code: "STUDIO_WATCH_FAILED", message: "Could not watch the session folder; reload to refresh.", retryable: true })}\n\n`); }
  request.on("close", () => { clearTimeout(timer); watcher?.close(); });
}

function readBody(request: IncomingMessage, done: (body: string | undefined) => void): void {
  const chunks: Buffer[] = [];
  let size = 0;
  let isTooLarge = false;
  request.on("data", (chunk: Buffer) => { size += chunk.length; if (size > MAX_BODY_BYTES) isTooLarge = true; else chunks.push(chunk); });
  request.on("end", () => done(isTooLarge ? undefined : Buffer.concat(chunks).toString("utf8")));
}
