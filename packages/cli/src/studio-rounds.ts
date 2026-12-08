import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";
import { join } from "node:path";
import { emptyJudgments, markRoundReady, ROUND_DIRECTORY_PATTERN, roundDirectoryName, SESSION_ID_PATTERN, SESSION_PATHS, SESSION_SCHEMA_VERSION, startRound, type JudgmentsRecord, type RoundRecord, type SessionBrief, type SessionIssue, type VariantRecord } from "@vcr/studio-session";
import { fail, ok, type Result } from "./result.types.js";
import type { CommandOutput } from "./review-commands.js";
import { checkSafeZoneName, checkVariantSafeZones, describeSafeZoneCheck } from "./studio-safe-zone.js";
import { validateStudioSession } from "./validate.js";

// `vcr studio` session commands: create a session folder, open and close rounds, read the person's feedback.
// The agent renders variants into the round folder itself; these commands only move the round through its states.

// === TYPES ===

export interface StudioCommandContext {
  harnessRoot: string;
  workspaceRoot: string;
  now: Date;
}

export interface StudioFeedback {
  session: string;
  round: number;
  summary: string;
  person_note: string | null;
  judged_at: string;
  judgments: JudgmentsRecord;
}

export const DEFAULT_FEEDBACK_TIMEOUT_SECONDS = 600;
const POLL_INTERVAL_MS = 500;

// === PUBLIC API ===

export function sessionDirectoryFor(workspaceRoot: string, session: string): string {
  return join(workspaceRoot, SESSION_PATHS.root, session);
}

export function checkSessionId(session: string | undefined): Result<string> {
  if (!session) return fail("INVALID_ARGUMENT", "Supply --session <name>.");
  if (!SESSION_ID_PATTERN.test(session)) return fail("INVALID_ARGUMENT", "Use a short lowercase session name with letters, digits, hyphens or underscores.");
  return ok(session);
}

/** Creates studio/<session>/brief.json. Rerunning with the same brief changes nothing; a different brief is an error. */
export function ensureStudioSession(context: StudioCommandContext, session: string, briefInput: unknown): Result<CommandOutput> {
  if (!briefInput || typeof briefInput !== "object" || Array.isArray(briefInput)) return fail("INVALID_ARGUMENT", "The brief must be a JSON object with title, direction, required_copy and canvas.");
  const directory = sessionDirectoryFor(context.workspaceRoot, session);
  const briefPath = join(directory, SESSION_PATHS.brief);
  const requested = briefInput as Record<string, unknown>;
  const safeZoneName = checkSafeZoneName(context.harnessRoot, requested.safe_zone);
  if (!safeZoneName.ok) return safeZoneName;
  if (existsSync(briefPath)) {
    const existing = readJson<Record<string, unknown>>(briefPath);
    if (!existing) return fail("STUDIO_BRIEF_CONFLICT", `${briefPath} is not valid JSON; fix or remove it.`);
    if (!sameBrief(existing, requested)) return fail("STUDIO_BRIEF_CONFLICT", `Session ${session} already has a different brief. Use a new --session name, or edit ${briefPath} by hand.`);
    return ok(output({ session, path: directory, created: false }, `session ${session} exists: ${directory}`));
  }
  const brief = { schema_version: SESSION_SCHEMA_VERSION, created_at: context.now.toISOString(), ...requested };
  mkdirSync(directory, { recursive: true });
  writeJson(briefPath, brief);
  const issues = validateStudioSession(context.harnessRoot, directory);
  if (issues.length > 0) {
    rmSync(briefPath);
    removeIfEmpty(directory);
    return failWithIssues("STUDIO_SCHEMA_INVALID", "The brief is invalid", issues);
  }
  return ok(output({ session, path: directory, created: true }, `created session ${session}: ${directory}`));
}

/** Creates the next round folder in `rendering`. The previous round must be judged. */
export function newRound(context: StudioCommandContext, session: string): Result<CommandOutput> {
  const found = loadSession(context, session);
  if (!found.ok) return found;
  const { directory, brief, rounds } = found.value;
  const latest = rounds.at(-1);
  if (latest && latest.round.status !== "judged") {
    return fail("STUDIO_ROUND_OPEN", `Round ${latest.round.number} is ${latest.round.status}, not judged. ${latest.round.status === "rendering" ? "Finish it with `vcr studio round ready`." : "Wait for the person with `vcr studio feedback --wait`."}`);
  }
  const number = (latest?.round.number ?? 0) + 1;
  const name = roundDirectoryName(number);
  const roundDirectory = join(directory, SESSION_PATHS.rounds, name);
  mkdirSync(join(roundDirectory, SESSION_PATHS.variants), { recursive: true });
  writeJson(join(roundDirectory, SESSION_PATHS.roundFile), startRound({ number, brief, at: context.now.toISOString() }));
  const variants = join(roundDirectory, SESSION_PATHS.variants);
  return ok(output({ session, round: number, path: roundDirectory, variants_path: variants }, roundDirectory));
}

/** rendering → ready: counts variants, checks the session and the brief's safe zone, writes round.json and an empty judgments.json. */
export async function readyRound(context: StudioCommandContext, session: string, summary: string | undefined): Promise<Result<CommandOutput>> {
  if (!summary || summary.trim() === "") return fail("STUDIO_ROUND_SUMMARY", "Supply --summary <text>: what changed since the last round and why.");
  const found = loadSession(context, session);
  if (!found.ok) return found;
  const latest = found.value.rounds.at(-1);
  if (!latest) return fail("STUDIO_ROUND_MISSING", `Session ${session} has no rounds; run \`vcr studio round new --session ${session}\`.`);
  const roundDirectory = join(found.value.directory, SESSION_PATHS.rounds, roundDirectoryName(latest.round.number));
  const variantsDirectory = join(roundDirectory, SESSION_PATHS.variants);
  const variantCount = countVariants(variantsDirectory);
  const ready = markRoundReady(latest.round, { variantCount, summary, at: context.now.toISOString() });
  if (!ready.ok) return fail(ready.error.code, ready.error.message, ready.error.retryable);
  // Measured before any write, so a measuring failure leaves the round untouched. Reported, not refused: the person may still want to judge a variant that crosses the zone.
  const safeZone = await checkVariantSafeZones(context.harnessRoot, found.value.brief, variantsDirectory, readVariants(variantsDirectory));
  if (!safeZone.ok) return safeZone;
  const roundPath = join(roundDirectory, SESSION_PATHS.roundFile);
  const judgmentsPath = join(roundDirectory, SESSION_PATHS.judgmentsFile);
  writeJson(roundPath, ready.value);
  writeJson(judgmentsPath, emptyJudgments(latest.round.number));
  const issues = validateStudioSession(context.harnessRoot, found.value.directory);
  if (issues.length > 0) {
    writeJson(roundPath, latest.round);
    rmSync(judgmentsPath, { force: true });
    return failWithIssues("STUDIO_ROUND_INVALID", `Round ${latest.round.number} is not ready`, issues);
  }
  const summaryLine = `round ${latest.round.number} ready with ${variantCount} variants`;
  const text = safeZone.value ? `${summaryLine}\n${describeSafeZoneCheck(safeZone.value)}` : summaryLine;
  return ok(output({ session, round: latest.round.number, status: "ready", variant_count: variantCount, safe_zone: safeZone.value }, text));
}

/** Exit code of `studio feedback --wait` when nobody has judged yet: not a failure, just run it again (0 ok, 1 failed, 2 bad arguments). */
export const FEEDBACK_TIMEOUT_EXIT_CODE = 3;

/** The latest round's feedback; with `wait`, blocks until a ready round is judged. */
export async function readFeedback(context: StudioCommandContext, session: string, options: { wait: boolean; timeoutSeconds: number }): Promise<Result<CommandOutput>> {
  const read = (): Result<StudioFeedback | "pending"> => {
    const found = loadSession(context, session);
    if (!found.ok) return found;
    const latest = found.value.rounds.at(-1);
    if (!latest) return fail("STUDIO_ROUND_MISSING", `Session ${session} has no rounds yet.`);
    if (latest.round.status === "rendering") return fail("STUDIO_ROUND_OPEN", `Round ${latest.round.number} is still rendering; mark it ready with \`vcr studio round ready\` before asking for feedback.`);
    if (latest.round.status === "ready") return ok("pending");
    const judgments = readJson<JudgmentsRecord>(join(found.value.directory, SESSION_PATHS.rounds, roundDirectoryName(latest.round.number), SESSION_PATHS.judgmentsFile));
    if (!judgments) return fail("STUDIO_JUDGMENTS_MISSING", `Round ${latest.round.number} is judged but judgments.json is missing or unreadable.`);
    return ok({ session, round: latest.round.number, summary: latest.round.summary, person_note: latest.round.person_note, judged_at: latest.round.judged_at, judgments });
  };
  const render = (feedback: StudioFeedback): CommandOutput => output(feedback, `round ${feedback.round}: ${feedback.judgments.judgments.length} judgments${feedback.person_note ? `\nnote: ${feedback.person_note}` : ""}`);
  let current = read();
  if (!current.ok) return current;
  if (current.value !== "pending") return ok(render(current.value));
  if (!options.wait) return fail("STUDIO_FEEDBACK_PENDING", `Round is ready but not yet judged. Run again with --wait to block until the person sends it.`, true);
  const deadline = Date.now() + options.timeoutSeconds * 1000;
  const roundsDirectory = join(sessionDirectoryFor(context.workspaceRoot, session), SESSION_PATHS.rounds);
  while (current.ok && current.value === "pending") {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return fail("STUDIO_FEEDBACK_TIMEOUT", `No judgment arrived within ${options.timeoutSeconds}s. Run \`vcr studio feedback --wait\` again.`, true);
    await waitForChange(roundsDirectory, Math.min(POLL_INTERVAL_MS, remaining));
    current = read();
  }
  if (!current.ok) return current;
  return ok(render(current.value as StudioFeedback));
}

// === PRIVATE HELPERS ===

interface LoadedRoundRecord { round: RoundRecord }

function loadSession(context: StudioCommandContext, session: string): Result<{ directory: string; brief: SessionBrief; rounds: LoadedRoundRecord[] }> {
  const directory = sessionDirectoryFor(context.workspaceRoot, session);
  const brief = readJson<SessionBrief>(join(directory, SESSION_PATHS.brief));
  if (!brief) return fail("STUDIO_BRIEF_MISSING", `No session ${session} in this workspace. Run \`vcr studio --session ${session} --input <brief>\` first.`);
  const roundsDirectory = join(directory, SESSION_PATHS.rounds);
  const names = existsSync(roundsDirectory) ? readdirSync(roundsDirectory).filter((name) => ROUND_DIRECTORY_PATTERN.test(name)).sort() : [];
  const rounds: LoadedRoundRecord[] = [];
  for (const name of names) {
    const round = readJson<RoundRecord>(join(roundsDirectory, name, SESSION_PATHS.roundFile));
    if (!round) return fail("STUDIO_ROUND_MISSING", `rounds/${name}/round.json is missing or unreadable.`);
    rounds.push({ round });
  }
  return ok({ directory, brief, rounds });
}

function countVariants(variantsDirectory: string): number {
  return existsSync(variantsDirectory) ? readdirSync(variantsDirectory).filter((name) => name.endsWith(".json")).length : 0;
}

function readVariants(variantsDirectory: string): VariantRecord[] {
  if (!existsSync(variantsDirectory)) return [];
  return readdirSync(variantsDirectory).filter((name) => name.endsWith(".json")).sort().flatMap((name) => readJson<VariantRecord>(join(variantsDirectory, name)) ?? []);
}

function sameBrief(existing: Record<string, unknown>, requested: Record<string, unknown>): boolean {
  const { created_at: _a, schema_version: _b, ...left } = existing;
  const { created_at: _c, schema_version: _d, ...right } = requested;
  return stable(left) === stable(right);
}

function stable(value: unknown): string {
  return JSON.stringify(value, (_key, nested) => (nested && typeof nested === "object" && !Array.isArray(nested) ? Object.fromEntries(Object.entries(nested).sort(([a], [b]) => a.localeCompare(b))) : nested));
}

/** Resolves on a folder change or after `ms`, whichever is first; the poll covers platforms where watching is unreliable. */
function waitForChange(directory: string, ms: number): Promise<void> {
  return new Promise((done) => {
    let watcher: ReturnType<typeof watch> | undefined;
    const finish = () => { clearTimeout(timer); watcher?.close(); done(); };
    const timer = setTimeout(finish, ms);
    try { watcher = watch(directory, { recursive: true }, finish); } catch { /* polling alone is enough */ }
  });
}

function failWithIssues(code: string, headline: string, issues: SessionIssue[]): Result<never> {
  const shown = issues.slice(0, 5).map((issue) => `${issue.file}${issue.path}: ${issue.message}${issue.suggestion ? ` (${issue.suggestion})` : ""}`).join("; ");
  return fail(code, `${headline}: ${issues.length} problem${issues.length === 1 ? "" : "s"}. ${shown}`);
}

function output(json: unknown, text: string): CommandOutput {
  return { json, text } as CommandOutput;
}

function removeIfEmpty(directory: string): void {
  if (existsSync(directory) && readdirSync(directory).length === 0) rmSync(directory, { recursive: true });
}

export function readJson<T>(path: string): T | undefined {
  try { return JSON.parse(readFileSync(path, "utf8")) as T; } catch { return undefined; }
}

export function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}
