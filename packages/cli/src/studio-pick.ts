import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { roundDirectoryName, SESSION_PATHS, VARIANT_ID_PATTERN, type JudgmentsRecord, type VariantRecord } from "@vcr/studio-session";
import { FRONT_MATTER, parseVideoBrief, VIDEO_BRIEF_FILE, type VideoBriefLook } from "./brief.js";
import { writeFileAtomic } from "./repository.js";
import { fail, ok, type Result } from "./result.types.js";
import type { CommandOutput } from "./review-commands.js";
import { readJson, sessionDirectoryFor, type StudioCommandContext } from "./studio-rounds.js";
import { resolveVideo } from "./video.js";

// `vcr studio pick`: the studio → video handoff. Records the variant the person chose as the video's
// look in brief.md front matter (ADR 0014), so the scene starts from that frame instead of a redraw.

export interface StudioPickRequest {
  session: string;
  round: number;
  variant: string;
  videoId: string;
}

// === PUBLIC API ===

/** Writes `look:` into the video's brief.md. Picking the same variant again changes nothing. */
export function pickStudioVariant(context: StudioCommandContext, request: StudioPickRequest): Result<CommandOutput> {
  const look = readLook(context.workspaceRoot, request);
  if (!look.ok) return look;
  const video = resolveVideo(context.workspaceRoot, request.videoId);
  if (!video.ok) return video;
  const briefPath = join(video.value.directory, VIDEO_BRIEF_FILE);
  if (!existsSync(briefPath)) return fail("VIDEO_BRIEF_MISSING", `${request.videoId} has no ${VIDEO_BRIEF_FILE}. Write the brief first (the brief skill), then pick.`);
  const markdown = readFileSync(briefPath, "utf8");
  const parsed = parseVideoBrief(markdown);
  if (!parsed.ok) return parsed;
  const line = `look: ${JSON.stringify(look.value)}`;
  const updated = replaceLookLine(markdown, line);
  const changed = updated !== markdown;
  if (changed) writeFileAtomic(briefPath, updated);
  const json = { video_id: request.videoId, brief: briefPath, look: look.value, changed };
  const text = `${changed ? "picked" : "already picked"} ${request.session} round ${request.round} ${request.variant} for ${request.videoId}`;
  return ok({ json, text } as CommandOutput);
}

// === PRIVATE HELPERS ===

function readLook(workspaceRoot: string, request: StudioPickRequest): Result<VideoBriefLook> {
  const { session, round, variant } = request;
  const sessionDirectory = sessionDirectoryFor(workspaceRoot, session);
  if (!existsSync(join(sessionDirectory, SESSION_PATHS.brief))) return fail("STUDIO_BRIEF_MISSING", `No session ${session} in this workspace; check \`ls studio/\`.`);
  if (!Number.isInteger(round) || round < 1) return fail("INVALID_ARGUMENT", "--round must be a whole number from 1.");
  const roundRelative = join(SESSION_PATHS.root, session, SESSION_PATHS.rounds, roundDirectoryName(round));
  if (!existsSync(join(workspaceRoot, roundRelative, SESSION_PATHS.roundFile))) return fail("STUDIO_ROUND_MISSING", `Session ${session} has no round ${round}.`);
  if (!VARIANT_ID_PATTERN.test(variant)) return fail("INVALID_ARGUMENT", `--variant ${variant} is not a variant id such as v03.`);
  const variantRelative = join(roundRelative, SESSION_PATHS.variants, `${variant}.json`);
  const record = readJson<VariantRecord>(join(workspaceRoot, variantRelative));
  if (!record) return fail("STUDIO_VARIANT_MISSING", `Round ${round} of ${session} has no variant ${variant} (${variantRelative}).`);
  const judgments = readJson<JudgmentsRecord>(join(workspaceRoot, roundRelative, SESSION_PATHS.judgmentsFile));
  const regionIds = new Set((judgments?.regions ?? []).filter((region) => region.variant_id === variant).map((region) => region.id));
  const judgmentIds = (judgments?.judgments ?? []).filter((judgment) => regionIds.has(judgment.region_id)).map((judgment) => judgment.id);
  return ok({ session, round, variant, path: variantRelative, image: join(roundRelative, record.image), tool: record.tool, judgments: judgmentIds });
}

/** Replaces an existing `look:` line in the front matter, or appends one before the closing `---`; keeps the file's line endings. */
function replaceLookLine(markdown: string, line: string): string {
  const match = FRONT_MATTER.exec(markdown);
  if (!match) return markdown;
  const newline = markdown.includes("\r\n") ? "\r\n" : "\n";
  const lines = match[1]!.split(/\r?\n/);
  const index = lines.findIndex((candidate) => /^look:/.test(candidate));
  if (index === -1) lines.push(line);
  else lines[index] = line;
  return `---${newline}${lines.join(newline)}${newline}---${newline}${match[2]}`;
}
