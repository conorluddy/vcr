#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { applyCaptureSetup, formatCaptureSetupPlan, planCaptureSetup, runCapture } from "./capture.js";
import { parsePreviewOptions, runPreview } from "./preview.js";
import { COMMANDS, findCommand, findCommandGroup, formatCommandHelp, formatGlobalUsage, GLOBAL_FLAGS } from "./commands.js";
import { DEFAULT_STUDIO_PORT, launchStudio } from "./studio.js";
import { addStudioReference, annotateStudioReference, parseReferenceRole } from "./studio-references.js";
import { pickStudioVariant } from "./studio-pick.js";
import { checkSessionId, DEFAULT_FEEDBACK_TIMEOUT_SECONDS, FEEDBACK_TIMEOUT_EXIT_CODE, newRound, readFeedback, readyRound } from "./studio-rounds.js";
import { buildCatalogIndex, formatToolStatusTable, writeCatalogIndex } from "./catalog.js";
import { filterPillarRules, findPillarRule, formatPillarRule, formatPillarRuleList, loadPillarRules, loadPillars, readKnowledgeBaseSection, renderReferencesIndex, writeReferencesIndex } from "./references.js";
import { checkLintSampleFlags, DEFAULT_LINT_SAMPLES, formatLintReport, parseSampleTimes, runLint } from "./lint.js";
import { disclosureReport, formatDisclosureReport } from "./disclosure.js";
import { formatDoctorTable, runDoctor } from "./doctor.js";
import { assessReadiness, loadMachineRecord } from "./evidence.js";
import { createExample } from "./examples.js";
import { logEvent, startTimer } from "./log.js";
import { buildPlugin, pluginDiagnostics, readHarnessVersion } from "./plugin.js";
import { requireDevMode, requireWorkspace, resolveRoots, type Roots } from "./roots.js";
import { filterTools, findTool, formatExamplesForTool, formatToolCard, formatToolTable, loadExamples, loadTools, readToolGuide } from "./tools.js";
import { filterTechniques, findTechnique, formatTechniqueCard, formatTechniqueList, formatTechniqueRoutes, loadTechniques, resolveTechnique, summariseTechnique, TECHNIQUE_VOCABULARY_PATH, techniqueFilterTerms, writeTechniquesIndex, type TechniqueVocabulary } from "./techniques.js";
import { beatSheetSchemaDiagnostics, hasErrors, validateRepository, validateWorkspace } from "./validate.js";
import { ensureWorkspace, loadAgentModels, type AgentModels } from "./workspace.js";
import { ensureVideo, resolveVideo, type VideoLocation } from "./video.js";
import { writeLintFindings } from "./lint-findings.js";
import { writeReviewSummary } from "./review-summary.js";
import { latestManifest, readVideoReview, sha256Hex, type RenderManifest } from "./review.js";
import { BEAT_SHEET_FILE, checkPlan, defaultPlanThresholds, planMarkers, type BeatSheet, type PlanFinding, type PlanThresholds, type ReadTimeModel } from "./plan-check.js";
import { SERIES_BRIEF_FILE, type SeriesBrief } from "./brief.js";
import { readJsonFile } from "./repository.js";
import { TYPOGRAPHY_RULES_PATH, writeTypographyTable, type TypographyRules } from "./typography-rules.js";
import { fail, ok, type Result } from "./result.types.js";
import { stagingDirectoryFor, writeRender } from "./render-manifest.js";
import { runFindingsCommand, runReviewDecision } from "./review-commands.js";
import { runInspirationCommand } from "./inspiration-commands.js";
import { briefStatus, formatBriefStatus } from "./status.js";
import { applyPlan, formatPlan, formatStorageReport, loadBudgets, planClear, planDiscardRender, planPruneEvidence, storageReport } from "./storage.js";
import type { TerminalIo } from "./approvals.js";
import { createInterface } from "node:readline/promises";


// === ENTRY ===

const argv = process.argv.slice(2);
const parsed = parseArguments(argv);
const { flags, positional } = parsed;
const elapsed = startTimer();
const resolvedRoots = resolveRoots({ cwd: process.cwd(), env: process.env, workspaceFlag: text(flags["workspace"]) });

const exitCode = resolvedRoots.ok ? await dispatch(positional, flags, resolvedRoots.value) : failWith(resolvedRoots.error, flags["json"] === true);
logEvent("command.finished", { command: positional.join(" ") || "help", duration_ms: elapsed(), exit_code: exitCode });
process.exitCode = exitCode;

// === COMMANDS ===

async function dispatch(args: string[], options: Record<string, string | true>, roots: Roots): Promise<number> {
  const [command, subcommand, target] = args;
  const asJson = options["json"] === true;
  if (options["help"] === true) return printHelp(args, asJson);
  if (parsed.error) {
    print(asJson ? { error: { code: "INVALID_ARGUMENT", message: parsed.error, retryable: false } } : `${parsed.error}\n\n${formatGlobalUsage()}`);
    return 2;
  }

  const repositoryRoot = roots.harness;
  const harnessVersion = readHarnessVersion(roots.harness);
  if (!harnessVersion.ok) return failWith(harnessVersion.error, asJson);

  if (command === "studio" && (subcommand === "feedback" || (subcommand === "round" && (target === "new" || target === "ready")))) {
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const session = checkSessionId(text(options.session));
    if (!session.ok) return failWith(session.error, asJson, 2);
    const context = { harnessRoot: repositoryRoot, workspaceRoot: workspace.value, now: new Date() };
    let outcome;
    if (subcommand === "feedback") {
      const timeout = options.timeout === undefined ? DEFAULT_FEEDBACK_TIMEOUT_SECONDS : Number(text(options.timeout));
      if (!Number.isFinite(timeout) || timeout <= 0) return failWith({ code: "INVALID_ARGUMENT", message: "--timeout must be a positive number of seconds." }, asJson, 2);
      outcome = await readFeedback(context, session.value, { wait: options.wait === true, timeoutSeconds: timeout });
    } else outcome = target === "new" ? newRound(context, session.value) : await readyRound(context, session.value, text(options.summary));
    if (!outcome.ok) return failWith(outcome.error, asJson, outcome.error.code === "INVALID_ARGUMENT" ? 2 : outcome.error.code === "STUDIO_FEEDBACK_TIMEOUT" ? FEEDBACK_TIMEOUT_EXIT_CODE : 1);
    print(asJson || subcommand === "feedback" ? outcome.value.json : outcome.value.text);
    return 0;
  }

  if (command === "studio" && subcommand === "pick") {
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const session = checkSessionId(text(options.session));
    if (!session.ok) return failWith(session.error, asJson, 2);
    const variant = text(options.variant);
    const videoId = text(options.video);
    if (!variant || !videoId || options.round === undefined) return failWith({ code: "INVALID_ARGUMENT", message: "Usage: vcr studio pick --session <s> --round <n> --variant <id> --video <project>/<video>." }, asJson, 2);
    const outcome = pickStudioVariant({ harnessRoot: repositoryRoot, workspaceRoot: workspace.value, now: new Date() }, { session: session.value, round: Number(text(options.round)), variant, videoId });
    if (!outcome.ok) return failWith(outcome.error, asJson, outcome.error.code === "INVALID_ARGUMENT" ? 2 : 1);
    print(asJson ? outcome.value.json : outcome.value.text);
    return 0;
  }

  if (command === "studio" && subcommand === "reference" && (target === "add" || target === "annotate")) {
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const session = checkSessionId(text(options.session));
    if (!session.ok) return failWith(session.error, asJson, 2);
    const note = text(options.note);
    if (target === "annotate") {
      const referenceId = positional[3];
      if (!referenceId || note === undefined) return failWith({ code: "INVALID_ARGUMENT", message: "Usage: vcr studio reference annotate --session <s> <reference-id> --note <text>." }, asJson, 2);
      const annotated = annotateStudioReference({ harnessRoot: repositoryRoot, workspaceRoot: workspace.value, now: new Date() }, session.value, referenceId, note);
      if (!annotated.ok) return failWith(annotated.error, asJson, 1);
      print(asJson ? annotated.value.json : annotated.value.text);
      return 0;
    }
    const role = parseReferenceRole(text(options.role));
    if (!role.ok) return failWith(role.error, asJson, 2);
    const outcome = addStudioReference({ harnessRoot: repositoryRoot, workspaceRoot: workspace.value, now: new Date() }, session.value, { ...(text(options.file) ? { file: text(options.file)! } : {}), ...(text(options.inspiration) ? { inspirationId: text(options.inspiration)! } : {}), role: role.value, ...(note ? { note } : {}) });
    if (!outcome.ok) return failWith(outcome.error, asJson, outcome.error.code === "INVALID_ARGUMENT" ? 2 : 1);
    print(asJson ? outcome.value.json : outcome.value.text);
    return 0;
  }

  if (command === "studio" && !subcommand) {
    const port = options.port === undefined ? DEFAULT_STUDIO_PORT : Number(text(options.port));
    if (!Number.isInteger(port) || port < 1024 || port > 65535) return failWith({ code: "INVALID_ARGUMENT", message: "--port must be a whole number from 1024 to 65535.", retryable: false }, asJson);
    const result = await launchStudio(repositoryRoot, { session: text(options.session), input: text(options.input), references: repeatedValues(argv, "reference"), inspirations: repeatedValues(argv, "inspiration"), role: text(options.role), urlOnly: options["print-url"] === true, rebuild: options.rebuild === true, port, serve: options.serve === true, ...(roots.workspace && existsSync(join(roots.workspace, "vcr.json")) ? { workspaceRoot: roots.workspace } : {}) });
    if (!result.ok) return failWith(result.error, asJson);
    print(asJson ? result.value : result.value.url);
    return 0;
  }

  if (command === "status" && options["brief"] === true) {
    const storageWarnings = roots.workspace ? storageReport({ workspace: roots.workspace, machine: roots.machine }, loadBudgets(roots.workspace)).warnings : [];
    const status = briefStatus(roots.workspace, harnessVersion.value, storageWarnings.slice(0, 1));
    print(asJson ? status : formatBriefStatus(status));
    return 0;
  }

  if (command === "status") {
    const models = loadAgentModels(roots.workspace);
    print(asJson ? { ...roots, harness_version: harnessVersion.value, models } : formatRoots(roots, harnessVersion.value, models));
    return 0;
  }

  if (command === "workspace" && subcommand === "init") {
    const target = roots.workspace ?? process.cwd();
    const outcome = ensureWorkspace(target, harnessVersion.value);
    print(asJson ? outcome : outcome.changes.length > 0 ? `initialised ${target}: wrote ${outcome.changes.join(", ")}` : `${target} is already a workspace; nothing changed`);
    return 0;
  }

  if (command === "video" && subcommand === "init" && target) {
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const outcome = ensureVideo(workspace.value, target);
    if (!outcome.ok) return failWith(outcome.error, asJson, 2);
    print(asJson ? outcome.value : outcome.value.changes.length > 0 ? `created ${outcome.value.videoId}: ${outcome.value.changes.join(", ")}` : `${outcome.value.videoId} already exists; nothing changed`);
    return 0;
  }

  if ((command === "findings" || command === "review") && subcommand && target) {
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const outcome = command === "findings"
      ? runFindingsCommand(workspace.value, subcommand, target, args[3], options, new Date())
      : await runReviewDecision(workspace.value, subcommand, target, args[3], options, terminalIo(), new Date());
    if (!outcome.ok) return failWith(outcome.error, asJson, outcome.error.code === "INVALID_ARGUMENT" ? 2 : 1);
    print(asJson ? outcome.value.json : outcome.value.text);
    return 0;
  }

  if (command === "inspiration" && subcommand) {
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const outcome = await runInspirationCommand(subcommand, args.slice(2), options, { workspaceRoot: workspace.value, cwd: process.cwd(), harnessVersion: harnessVersion.value, now: new Date(), io: terminalIo() });
    if (!outcome.ok) return failWith(outcome.error, asJson, outcome.error.code === "INVALID_ARGUMENT" ? 2 : 1);
    print(asJson ? outcome.value.json : outcome.value.text);
    return 0;
  }

  if (command === "storage") {
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const storageRoots = { workspace: workspace.value, machine: roots.machine };
    const count = (name: string) => (options[name] === undefined ? undefined : Number(options[name]));
    const counts = { limit: count("limit") ?? 50, offset: count("offset") ?? 0, olderThan: count("older-than"), keepLatest: count("keep-latest"), keep: count("keep") };
    if (Object.values(counts).some((value) => value !== undefined && (!Number.isInteger(value) || value < 0))) return failWith({ code: "INVALID_ARGUMENT", message: "--limit, --offset, --older-than, --keep-latest and --keep must be whole numbers of 0 or more" }, asJson, 2);
    if (!subcommand) {
      const report = storageReport(storageRoots, loadBudgets(workspace.value), text(options["video"]));
      print(asJson ? { ...report, total: report.entries.length, offset: counts.offset, limit: counts.limit, entries: report.entries.slice(counts.offset, counts.offset + counts.limit) } : formatStorageReport(report, counts.offset, counts.limit));
      return 0;
    }
    let plan;
    if (subcommand === "clear" && target) plan = planClear(storageRoots, target, { videoId: text(options["video"]), renderId: text(options["render"]), olderThanDays: counts.olderThan, keepLatest: counts.keepLatest, now: new Date() });
    else if (subcommand === "prune" && target === "evidence") {
      const videoId = text(options["video"]);
      if (!videoId || counts.keep === undefined) return failWith({ code: "INVALID_ARGUMENT", message: "storage prune evidence needs --video <project>/<video> and --keep <n>" }, asJson, 2);
      plan = planPruneEvidence(storageRoots, videoId, counts.keep);
    } else if (subcommand === "discard" && target) {
      const renderId = text(options["render"]);
      if (!renderId) return failWith({ code: "INVALID_ARGUMENT", message: "storage discard needs <project>/<video> and --render <id>" }, asJson, 2);
      plan = planDiscardRender(storageRoots, target, renderId);
    } else return failWith({ code: "INVALID_ARGUMENT", message: "Use vcr storage, vcr storage clear <class>, vcr storage prune evidence or vcr storage discard <project>/<video> --render <id>." }, asJson, 2);
    if (!plan.ok) return failWith(plan.error, asJson, plan.error.code === "INVALID_ARGUMENT" ? 2 : 1);
    const isApplying = options["yes"] === true;
    const result = isApplying ? applyPlan(plan.value) : plan.value;
    print(asJson ? { applied: isApplying, ...result } : formatPlan(result, isApplying, workspace.value));
    return 0;
  }

  if (command === "validate") {
    let report;
    if (roots.isDevMode) {
      report = validateRepository(repositoryRoot);
      report.diagnostics.push(...pluginDiagnostics(repositoryRoot));
    }
    else {
      const workspace = requireWorkspace(roots);
      if (!workspace.ok) return failWith(workspace.error, asJson);
      report = validateWorkspace(repositoryRoot, workspace.value);
    }
    if (asJson) print(report);
    else {
      for (const diagnostic of report.diagnostics) {
        print(`${diagnostic.severity.toUpperCase()}${diagnostic.code ? ` ${diagnostic.code}` : ""} ${diagnostic.file}${diagnostic.path}: ${diagnostic.message}${diagnostic.suggestion ? ` (${diagnostic.suggestion})` : ""}`);
      }
      print(`${report.filesChecked} files checked, ${report.diagnostics.length} diagnostics`);
    }
    return hasErrors(report) ? 1 : 0;
  }

  if (command === "tools") {
    const tools = loadTools(repositoryRoot);
    if (!tools.ok) return failWith(tools.error, asJson);
    if (subcommand === "list") {
      const matching = filterTools(tools.value, { capability: text(options["capability"]), tier: text(options["tier"]), category: text(options["category"]) });
      print(asJson ? matching : formatToolTable(matching));
      return 0;
    }
    if (subcommand === "status") {
      const index = buildCatalogIndex(repositoryRoot);
      if (!index.ok) return failWith(index.error, asJson);
      const matching = index.value.resources.filter((tool) =>
        (!text(options["tier"]) || tool.tier === text(options["tier"])) &&
        (!text(options["validation"]) || tool.validation.status === text(options["validation"])) &&
        (!text(options["documentation"]) || tool.documentation_status === text(options["documentation"])) &&
        (!text(options["adapter"]) || tool.adapter_maturity === text(options["adapter"])),
      );
      const machine = loadMachineRecord(roots.machine);
      print(asJson ? matching.map((tool) => ({ id: tool.id, tier: tool.tier, documentation_status: tool.documentation_status, installation: assessReadiness(tool.id, machine), validation: tool.validation, adapter_maturity: tool.adapter_maturity })) : formatToolStatusTable({ ...index.value, resources: matching }, machine));
      return 0;
    }
    const examples = loadExamples(repositoryRoot);
    if (!examples.ok) return failWith(examples.error, asJson);
    if (subcommand === "info" && target) {
      const tool = findTool(tools.value, target);
      if (!tool.ok) return failWith(tool.error, asJson);
      if (asJson) {
        print(tool.value);
        return 0;
      }
      const card = formatToolCard(tool.value, examples.value, repositoryRoot, loadMachineRecord(roots.machine), { cwd: process.cwd(), stopAt: roots.workspace ?? undefined });
      if (options["full"] !== true) {
        print(card);
        return 0;
      }
      const guide = readToolGuide(tool.value, repositoryRoot);
      if (!guide.ok) return failWith(guide.error, asJson);
      print(`${card}\n\n---\n\n${guide.value}`);
      return 0;
    }
    if (subcommand === "examples" && target) {
      const tool = findTool(tools.value, target);
      if (!tool.ok) return failWith(tool.error, asJson);
      const own = examples.value.filter((example) => example.tools.includes(tool.value.id));
      print(asJson ? own : formatExamplesForTool(tool.value, examples.value));
      return 0;
    }
  }

  if (command === "techniques") {
    const techniques = loadTechniques(repositoryRoot);
    if (!techniques.ok) return failWith(techniques.error, asJson);
    if (subcommand === "list") {
      const limit = optionalPositive(options["limit"]) ?? 50;
      const offset = options["offset"] === undefined ? 0 : Number(options["offset"]);
      if (Number.isNaN(limit) || !Number.isInteger(offset) || offset < 0) return failWith({ code: "INVALID_ARGUMENT", message: "--limit must be a positive number and --offset a whole number of 0 or more." }, asJson, 2);
      const matching = filterTechniques(techniques.value, { purpose: text(options["purpose"]), mechanism: text(options["mechanism"]), pillar: text(options["pillar"]), capability: text(options["capability"]), tool: text(options["tool"]) });
      const page = matching.slice(offset, offset + limit);
      const vocabulary = readJsonFile<TechniqueVocabulary>(join(repositoryRoot, TECHNIQUE_VOCABULARY_PATH));
      // A miss says which terms the filters accept, so the vocabulary is discoverable without opening a file.
      const allTerms = techniqueFilterTerms(techniques.value, vocabulary.ok ? vocabulary.value : { purposes: [], mechanisms: [] });
      const usedTerms = Object.fromEntries(Object.entries(allTerms).filter(([flag]) => options[flag] !== undefined));
      const terms = matching.length === 0 ? usedTerms : undefined;
      print(asJson ? { total: matching.length, offset, limit, techniques: page.map(summariseTechnique), ...(terms ? { filter_terms: terms } : {}) } : formatTechniqueList(page, matching.length, offset, terms));
      return 0;
    }
    if (subcommand === "info" && target) {
      const technique = findTechnique(techniques.value, target);
      if (!technique.ok) return failWith(technique.error, asJson);
      const tools = loadTools(repositoryRoot);
      if (!tools.ok) return failWith(tools.error, asJson);
      const examples = loadExamples(repositoryRoot);
      if (!examples.ok) return failWith(examples.error, asJson);
      const pillars = loadPillars(repositoryRoot);
      const craft = pillars.ok ? { harnessRoot: repositoryRoot, pillars: pillars.value, rules: loadPillarRules(repositoryRoot, pillars.value) } : undefined;
      const context = { harnessRoot: repositoryRoot, tools: tools.value, examples: examples.value, machine: loadMachineRecord(roots.machine), project: { cwd: process.cwd(), stopAt: roots.workspace ?? undefined }, craft };
      if (asJson) {
        print(resolveTechnique(technique.value, context));
        return 0;
      }
      const card = formatTechniqueCard(technique.value, examples.value, repositoryRoot, craft);
      print(options["full"] === true && technique.value.routes.length > 0 ? `${card}\n\n---\n\n${formatTechniqueRoutes(technique.value, context)}` : card);
      return 0;
    }
  }

  if (command === "example" && subcommand === "create" && target) {
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const outcome = createExample(repositoryRoot, workspace.value, target, cliInvocation(roots));
    if (!outcome.ok) return failWith(outcome.error, asJson);
    const { directory, isCreated, nextSteps } = outcome.value;
    print(asJson ? outcome.value : `${isCreated ? "created" : "already exists, nothing written:"} ${directory}\n\nnext, from ${workspace.value}:\n${nextSteps.map((step) => `  ${step}`).join("\n")}`);
    return 0;
  }

  if (command === "setup" && subcommand === "capture") {
    const plan = planCaptureSetup(roots);
    const shouldApply = options["yes"] === true && plan.steps.length > 0;
    if (!shouldApply) {
      print(asJson ? plan : formatCaptureSetupPlan(plan, false));
      return 0;
    }
    const applied = applyCaptureSetup(plan, roots.isCodexSandbox);
    if (!applied.ok) return failWith(applied.error, asJson);
    print(asJson ? { applied: applied.value, remaining: planCaptureSetup(roots).steps } : formatCaptureSetupPlan(applied.value, true));
    return 0;
  }

  if (command === "preview") {
    const unsupported = Object.keys(options).find((name) => !["json", "workspace", "width", "height", "fps", "at", "marker", "neighbors", "serve-root", "verify"].includes(name));
    if (unsupported || target) {
      const message = unsupported ? `preview does not accept --${unsupported}.` : "preview takes one scene.html.";
      return failWith({ code: "INVALID_ARGUMENT", message }, asJson, 2);
    }
    const previewOptions = parsePreviewOptions(subcommand, options);
    if (!previewOptions.ok) return failWith(previewOptions.error, asJson, 2);
    const preview = await runPreview(roots, previewOptions.value);
    if (!preview.ok) return failWith(preview.error, asJson);
    const { contactSheet, frames, verification } = preview.value;
    const verdict = verification && !verification.isDeterministic ? `; NOT deterministic, frames differ: ${verification.mismatchedFrames.join(", ")}` : verification ? "; deterministic" : "";
    print(asJson ? preview.value : `Previewed ${frames.length} ${frames.length === 1 ? "frame" : "frames"}: ${contactSheet}${verdict}`);
    return verification && !verification.isDeterministic ? 1 : 0;
  }

  if (command === "capture" && subcommand) {
    const dimensions = { width: Number(options["width"]), height: Number(options["height"]), fps: Number(options["fps"]) };
    if (!Object.values(dimensions).every((value) => Number.isFinite(value) && value > 0)) {
      return failWith({ code: "INVALID_ARGUMENT", message: "capture needs positive --width, --height and --fps" }, asJson, 2);
    }
    const sceneFile = resolve(subcommand);
    const videoId = text(options["video"]);
    if (videoId && options["out"] !== undefined) return failWith({ code: "INVALID_ARGUMENT", message: "--out and --video do not combine: a video's render always goes to output/<video>/<render_id>/" }, asJson, 2);
    const workspace = videoId ? requireWorkspace(roots) : undefined;
    if (workspace && !workspace.ok) return failWith(workspace.error, asJson);
    const video = workspace?.ok && videoId ? resolveVideo(workspace.value, videoId) : undefined;
    if (video && !video.ok) return failWith(video.error, asJson);
    const startedAt = new Date();
    const outputDirectory = video?.ok && workspace?.ok ? stagingDirectoryFor(workspace.value, video.value.videoId, startedAt) : resolve(text(options["out"]) ?? join(dirname(sceneFile), "output"));
    const report = await runCapture(roots, { sceneFile, outputDirectory, verifyDeterminism: options["verify"] === true, ...dimensions });
    if (!report.ok) return failWith(report.error, asJson);
    const render = video?.ok && workspace?.ok
      ? writeRender({ workspaceRoot: workspace.value, videoId: video.value.videoId, videoDirectory: video.value.directory, sceneFile, stagingDirectory: outputDirectory, report: report.value, createdAt: startedAt, machineRecord: loadMachineRecord(roots.machine) })
      : undefined;
    if (render?.reviewSummary === "preserved" && video?.ok) process.stderr.write(`${JSON.stringify({ event: "review.summary.preserved", path: join(video.value.directory, "review", "REVIEW.md"), message: "REVIEW.md already differed from generated review state and was preserved. Save any hand edits before a findings or review write regenerates it." })}\n`);
    const { frames, frames_per_second, shuffled_matches_sequential, mismatched_frames } = report.value;
    if (shuffled_matches_sequential === false) {
      const firstMismatches = mismatched_frames.slice(0, 5).join(", ") + (mismatched_frames.length > 5 ? ", …" : "");
      process.stderr.write(`${mismatched_frames.length} frames differ between sequential and shuffled order (${firstMismatches}). If the DOM matches in both orders, suspect compositor layering (pin animated elements with will-change); if not, the scene carries state between seeks. See references/determinism.md in the start skill.\n`);
    }
    const writtenTo = render?.renderDirectory ?? outputDirectory;
    const renderFields = render ? { render_id: render.manifest.render_id, video_id: render.manifest.video_id, manifest: render.retainedManifestPath, manifest_sha256: render.manifestSha256 } : {};
    const renderLine = render ? `\nrender ${render.manifest.render_id} of ${render.manifest.video_id}; manifest retained at ${render.retainedManifestPath}` : "";
    print(asJson ? { outputDirectory: writtenTo, frames, frames_per_second, shuffled_matches_sequential, mismatched_frames, ...renderFields } : `captured ${frames} frames to ${writtenTo}/frames (${frames_per_second} fps)${shuffled_matches_sequential === null ? "" : `; shuffled matches sequential: ${shuffled_matches_sequential}`}${renderLine}`);
    return shuffled_matches_sequential === false ? 1 : 0;
  }

  if (command === "lint" && subcommand) {
    const safeZoneName = text(options["safe-zone"]);
    if (!safeZoneName) return failWith({ code: "INVALID_ARGUMENT", message: "lint needs --safe-zone <preset|none>; presets are in references/typography/rules.json" }, asJson, 2);
    const sampleChoice = checkLintSampleFlags({ hasSamples: options["samples"] !== undefined, hasAt: options["at"] !== undefined, hasMarkers: options["markers"] === true });
    if (!sampleChoice.ok) return failWith(sampleChoice.error, asJson, 2);
    const times = parseSampleTimes(text(options["at"]));
    if (!times.ok) return failWith(times.error, asJson, 2);
    const target = await lintTarget(roots, text(options["video"]), text(options["render"]));
    if (!target.ok) return failWith(target.error, asJson);
    const numbers = { width: optionalPositive(options["width"]), height: optionalPositive(options["height"]), samples: optionalPositive(options["samples"]) ?? DEFAULT_LINT_SAMPLES, minInsetPx: optionalNonNegative(options["min-inset"]), fps: optionalPositive(options["fps"]) ?? target.value?.manifest.fps ?? 30 };
    if (Object.values(numbers).some(Number.isNaN)) return failWith({ code: "INVALID_ARGUMENT", message: "lint's --width, --height, --samples and --fps must be positive numbers, and --min-inset zero or more pixels" }, asJson, 2);
    const linted = await runLint(roots, { target: subcommand, safeZoneName, times: times.value, useMarkers: options["markers"] === true, ...numbers });
    if (!linted.ok) return failWith(linted.error, asJson);
    const { report, safeZone } = linted.value;
    if (!target.value) {
      print(asJson ? report : formatLintReport(report, options["report-insets"] === true));
      return report.findings.length > 0 ? 1 : 0;
    }
    const { workspace, video, manifest } = target.value;
    const filed = writeLintFindings(video.directory, workspace, report, manifest, safeZone, harnessVersion.value, new Date());
    writeReviewSummary(video.directory, video.videoId, readVideoReview(video.directory, workspace));
    const filedLine = `findings on ${video.videoId} ${manifest.render_id}: ${filed.created.length} new${filed.created.length > 0 ? ` (${filed.created.join(", ")})` : ""}, ${filed.unchanged.length} already filed${filed.skipped.length > 0 ? `, ${filed.skipped.length} skipped: ${filed.skipped.map((entry) => entry.reason).join("; ")}` : ""}`;
    print(asJson ? { ...report, filed: { render_id: manifest.render_id, created: filed.created, unchanged: filed.unchanged, skipped: filed.skipped.map((entry) => ({ selector: entry.finding.selector, rule: entry.finding.rule, reason: entry.reason })) } } : `${formatLintReport(report, options["report-insets"] === true)}\n${filedLine}`);
    return report.findings.length > 0 ? 1 : 0;
  }

  if (command === "plan" && (subcommand === "check" || subcommand === "markers")) {
    const videoId = text(options["video"]);
    if (!videoId) return failWith({ code: "INVALID_ARGUMENT", message: `plan ${subcommand} needs --video <project>/<video>` }, asJson, 2);
    const workspace = requireWorkspace(roots);
    if (!workspace.ok) return failWith(workspace.error, asJson);
    const plan = readPlan(repositoryRoot, workspace.value, videoId);
    if (!plan.ok) return failWith(plan.error, asJson, plan.error.code === "INVALID_ARGUMENT" ? 2 : 1);
    if (subcommand === "markers") {
      print(planMarkers(plan.value.sheet));
      return 0;
    }
    const findings = checkPlan(plan.value.sheet, plan.value.seriesBrief, plan.value.thresholds, plan.value.sha256);
    print(asJson ? findings : formatPlanFindings(videoId, findings));
    return findings.some((finding) => finding.severity === "blocker" || finding.severity === "major") ? 1 : 0;
  }

  if (command === "refs" || command === "rules") {
    const pillars = loadPillars(repositoryRoot);
    if (!pillars.ok) return failWith(pillars.error, asJson);
    const rules = loadPillarRules(repositoryRoot, pillars.value);
    if (command === "refs" && subcommand === "list") {
      print(asJson ? pillars.value.map((pillar) => ({ ...pillar, ruleCount: rules.filter((rule) => rule.pillar === pillar.slug).length })) : renderReferencesIndex(pillars.value, rules).trimEnd());
      return 0;
    }
    if (command === "refs" && subcommand === "section" && target && args[3]) {
      const section = readKnowledgeBaseSection(repositoryRoot, pillars.value, target, args[3]);
      if (!section.ok) return failWith(section.error, asJson);
      print(asJson ? { pillar: target, section: args[3], markdown: section.value } : section.value);
      return 0;
    }
    if (command === "rules" && subcommand === "info" && target) {
      const rule = findPillarRule(rules, target);
      if (!rule.ok) return failWith(rule.error, asJson);
      print(asJson ? rule.value : formatPillarRule(rule.value));
      return 0;
    }
    if (command === "rules" && subcommand === "list") {
      const limit = optionalPositive(options["limit"]) ?? 50;
      const offset = options["offset"] === undefined ? 0 : Number(options["offset"]);
      if (Number.isNaN(limit) || !Number.isInteger(offset) || offset < 0) return failWith({ code: "INVALID_ARGUMENT", message: "--limit must be a positive number and --offset a whole number of 0 or more." }, asJson, 2);
      const matching = filterPillarRules(rules, { pillar: text(options["pillar"]), tier: text(options["tier"]), appliesTo: text(options["applies-to"]) });
      const page = matching.slice(offset, offset + limit);
      print(asJson ? { total: matching.length, offset, limit, rules: page } : formatPillarRuleList(page, matching.length, offset));
      return 0;
    }
  }

  if (command === "catalog" && subcommand === "build") {
    const checkOnly = options["check"] === true;
    const devMode = requireDevMode(roots, "catalog build");
    if (!checkOnly && !devMode.ok) return failWith(devMode.error, asJson);
    const outcome = writeCatalogIndex(repositoryRoot, checkOnly);
    if (!outcome.ok) return failWith(outcome.error, asJson);
    const table = writeTypographyTable(repositoryRoot, checkOnly);
    if (!table.ok) return failWith(table.error, asJson);
    const referencesIndex = writeReferencesIndex(repositoryRoot, checkOnly);
    if (!referencesIndex.ok) return failWith(referencesIndex.error, asJson);
    const techniquesIndex = writeTechniquesIndex(repositoryRoot, checkOnly);
    if (!techniquesIndex.ok) return failWith(techniquesIndex.error, asJson);
    const { recordCount } = outcome.value;
    const staleFiles = [...outcome.value.staleFiles, ...table.value.staleFiles, ...referencesIndex.value.staleFiles, ...techniquesIndex.value.staleFiles];
    const wasStale = staleFiles.length > 0;
    const built = buildCatalogIndex(repositoryRoot);
    const manifests = loadExamples(repositoryRoot);
    const techniques = loadTechniques(repositoryRoot);
    const pillars = loadPillars(repositoryRoot);
    const craft = pillars.ok ? { harnessRoot: repositoryRoot, pillars: pillars.value, rules: loadPillarRules(repositoryRoot, pillars.value) } : undefined;
    const disclosure = built.ok && manifests.ok ? disclosureReport(repositoryRoot, built.value, manifests.value, techniques.ok ? techniques.value : [], craft) : undefined;
    const summary = `${recordCount} records; ${wasStale ? `${checkOnly ? "stale" : "rewrote"}: ${staleFiles.join(", ")}` : "index up to date"}`;
    print(asJson ? { ...outcome.value, wasStale, staleFiles, disclosure } : disclosure ? `${summary}\n${formatDisclosureReport(disclosure)}` : summary);
    return checkOnly && wasStale ? 1 : 0;
  }

  if (command === "site" && subcommand === "build") {
    const devMode = requireDevMode(roots, "site build");
    if (!devMode.ok) return failWith(devMode.error, asJson);
    // A computed specifier keeps esbuild from bundling the site into the plugin; it only runs in dev mode.
    const siteModule = new URL("./site.js", import.meta.url).href;
    const { buildSite } = (await import(siteModule)) as typeof import("./site.js");
    const outcome = buildSite(repositoryRoot);
    if (!outcome.ok) return failWith(outcome.error, asJson);
    const { directory, pageCount, toolPages, techniquePages } = outcome.value;
    print(asJson ? outcome.value : `built ${directory}: ${pageCount} pages (${toolPages} tools, ${techniquePages} techniques)`);
    return 0;
  }

  if (command === "plugin" && subcommand === "build") {
    const devMode = requireDevMode(roots, "plugin build");
    if (!devMode.ok) return failWith(devMode.error, asJson);
    const outcome = buildPlugin(repositoryRoot);
    if (!outcome.ok) return failWith(outcome.error, asJson);
    const { directory, version, fileCount, totalBytes, pillarBytes } = outcome.value;
    const pillarKilobytes = Object.values(pillarBytes).reduce((sum, bytes) => sum + bytes, 0) / 1024;
    print(asJson ? outcome.value : `built ${directory} v${version}: ${fileCount} files, ${(totalBytes / 1024).toFixed(0)} KB (pillar references ${pillarKilobytes.toFixed(0)} KB across ${Object.keys(pillarBytes).length}; --json for each)`);
    return 0;
  }

  if (command === "doctor") {
    const shouldRecord = options["record"] === true;
    const devMode = requireDevMode(roots, "doctor --record");
    if (shouldRecord && !devMode.ok) return failWith(devMode.error, asJson);
    const record = await runDoctor();
    const outputDirectories = [join(roots.machine, "environment"), ...(shouldRecord ? [join(repositoryRoot, "environment")] : [])];
    const writtenPaths = outputDirectories.map((directory) => writeEnvironmentRecord(directory, record));
    print(asJson ? record : `${formatDoctorTable(record)}\n\nwritten ${writtenPaths.join(", ")}`);
    return 0;
  }

  print(formatGlobalUsage());
  return command ? 2 : 0;
}

/** `--help` always exits 0: the command's own help, a group's commands, or global usage. */
function printHelp(args: string[], asJson: boolean): number {
  const command = findCommand(args);
  const group = findCommandGroup(args[0]);
  if (command) print(asJson ? command : formatCommandHelp(command));
  else if (group.length > 0) print(asJson ? group : group.map(formatCommandHelp).join("\n\n---\n\n"));
  else print(asJson ? { commands: COMMANDS, global_flags: GLOBAL_FLAGS } : formatGlobalUsage());
  return 0;
}

// === HELPERS ===

/** A video's beat sheet, schema-checked, with its hash, series brief and the owners' thresholds. */
function readPlan(harnessRoot: string, workspaceRoot: string, videoId: string): Result<{ sheet: BeatSheet; sha256: string; seriesBrief: SeriesBrief | undefined; thresholds: PlanThresholds }> {
  const video = resolveVideo(workspaceRoot, videoId);
  if (!video.ok) return video;
  const sheetPath = join(video.value.directory, BEAT_SHEET_FILE);
  if (!existsSync(sheetPath)) return fail("PLAN_NOT_FOUND", `${videoId} has no ${BEAT_SHEET_FILE}. Write the beat sheet beside brief.md (schema: catalog/schemas/beat-sheet.schema.json).`);
  const sheet = readJsonFile<BeatSheet>(sheetPath);
  if (!sheet.ok) return sheet;
  const problems = beatSheetSchemaDiagnostics(harnessRoot, sheet.value, BEAT_SHEET_FILE);
  if (problems.length > 0) return fail("INVALID_PLAN", `${BEAT_SHEET_FILE} does not match its schema: ${problems.map((problem) => `${problem.path} ${problem.message}`).join("; ")}. Run \`vcr validate\` for suggestions.`);
  const seriesPath = join(workspaceRoot, "projects", videoId.split("/")[0]!, SERIES_BRIEF_FILE);
  const seriesBrief = existsSync(seriesPath) ? readJsonFile<SeriesBrief>(seriesPath) : ok(undefined);
  if (!seriesBrief.ok) return seriesBrief;
  const typography = readJsonFile<TypographyRules>(join(harnessRoot, TYPOGRAPHY_RULES_PATH));
  if (!typography.ok) return typography;
  const hold = typography.value.rules.find((rule) => rule.id === "TYPO-HOLD")?.values as ReadTimeModel | undefined;
  if (!hold) return fail("RULE_NOT_FOUND", `TYPO-HOLD has no values in ${TYPOGRAPHY_RULES_PATH}; STORY-TEXT-READTIME reads its reading-time model from there.`);
  return ok({ sheet: sheet.value, sha256: sha256Hex(readFileSync(sheetPath)), seriesBrief: seriesBrief.value, thresholds: defaultPlanThresholds(hold) });
}

function formatPlanFindings(videoId: string, findings: PlanFinding[]): string {
  if (findings.length === 0) return `${videoId}: plan checks pass`;
  return [...findings.map((finding) => `${finding.severity.padEnd(7)} ${finding.rule_id}  ${finding.text}`), `${videoId}: ${findings.length} plan finding${findings.length === 1 ? "" : "s"}`].join("\n");
}

/** With --video, the workspace, video and retained render that lint files findings on; undefined without it. */
async function lintTarget(roots: Roots, videoId: string | undefined, renderId: string | undefined): Promise<Result<{ workspace: string; video: VideoLocation; manifest: RenderManifest } | undefined>> {
  if (!videoId) return renderId ? fail("INVALID_ARGUMENT", "--render needs --video <project>/<video>.") : ok(undefined);
  const workspace = requireWorkspace(roots);
  if (!workspace.ok) return workspace;
  const video = resolveVideo(workspace.value, videoId);
  if (!video.ok) return video;
  const review = readVideoReview(video.value.directory, workspace.value);
  const manifest = renderId ? review.manifests.find((entry) => entry.manifest.render_id === renderId)?.manifest : latestManifest(review);
  if (!manifest) return fail("RENDER_NOT_FOUND", renderId ? `No retained render ${renderId} for ${videoId}.` : `${videoId} has no retained render. Capture one first: vcr capture <scene.html> --width … --height … --fps … --video ${videoId}`);
  return ok({ workspace: workspace.value, video: video.value, manifest });
}

function parseArguments(args: string[]): { flags: Record<string, string | true>; positional: string[]; error?: string } {
  const flags: Record<string, string | true> = {};
  const positional: string[] = [];
  const allFlags = [...GLOBAL_FLAGS, ...COMMANDS.flatMap((command) => command.flags)];
  const booleanFlags = new Set(allFlags.filter((flag) => !flag.value).map((flag) => flag.name));
  const valueFlags = new Set(allFlags.filter((flag) => flag.value).map((flag) => flag.name));
  let error: string | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (argument === "-h") { flags["help"] = true; continue; }
    if (!argument.startsWith("--")) { positional.push(argument); continue; }
    const name = argument.slice(2);
    if (booleanFlags.has(name)) flags[name] = true;
    else if (valueFlags.has(name)) {
      const next = args[index + 1];
      if (!next || next.startsWith("--")) error ??= `--${name} requires a value`;
      else { flags[name] = next; index += 1; }
    } else error ??= `Unknown option ${argument}`;
  }
  return { flags, positional, ...(error ? { error } : {}) };
}

/** Every value of a repeatable flag, in order: `--reference a.png --reference b.png`. */
function repeatedValues(args: string[], name: string): string[] {
  return args.flatMap((argument, index) => (argument === `--${name}` && args[index + 1] !== undefined ? [args[index + 1]!] : []));
}

/** How a human or skill should call this CLI again: the bundle path when installed, the pnpm script in the repository. */
function cliInvocation(roots: Roots): string {
  return roots.isDevMode ? "pnpm vcr" : `node ${process.argv[1]}`;
}

function writeEnvironmentRecord(directory: string, record: { hostname: string }): string {
  mkdirSync(directory, { recursive: true });
  const outputPath = join(directory, `${record.hostname}.json`);
  writeFileSync(outputPath, `${JSON.stringify(record, null, 2)}\n`);
  return outputPath;
}

function formatRoots(roots: Roots, harnessVersion: string, models: AgentModels): string {
  const modelRows = Object.entries(models).map(([agent, model]) => `model      ${agent}: ${typeof model === "string" ? model : Object.entries(model).map(([host, name]) => `${host}=${name}`).join(", ")}`);
  return [
    `harness    ${roots.harness}`,
    `workspace  ${roots.workspace ?? "none (run vcr workspace init)"}`,
    `machine    ${roots.machine}`,
    `machine    from ${roots.machineSource}${roots.isCodexSandbox ? " (Codex sandbox: capture uses --single-process)" : ""}`,
    `mode       ${roots.isDevMode ? "dev (harness repository)" : "user"}`,
    `version    ${harnessVersion}`,
    ...modelRows,
  ].join("\n");
}

function text(value: string | true | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** A numeric flag: undefined when absent, NaN when present but not zero or a positive number. */
function optionalNonNegative(value: string | true | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number.NaN;
}

/** A numeric flag: undefined when absent, NaN when present but not a positive number. */
function optionalPositive(value: string | true | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : Number.NaN;
}

function print(value: unknown): void {
  process.stdout.write(`${typeof value === "string" ? value : JSON.stringify(value, null, 2)}\n`);
}

/** Every error leaves as { code, message, retryable } (ADR 0004); retryable defaults to false. */
function failWith(error: { code: string; message: string; retryable?: boolean }, asJson: boolean, exitCode = 1): number {
  const shaped = { code: error.code, message: error.message, retryable: error.retryable ?? false };
  print(asJson ? { error: shaped } : `${shaped.code}: ${shaped.message}`);
  return exitCode;
}

/** The human channel: both ends must be a terminal, which agent hosts never provide. */
function terminalIo(): TerminalIo {
  return {
    isInteractive: process.stdin.isTTY === true && process.stdout.isTTY === true,
    ask: async (prompt) => {
      const readline = createInterface({ input: process.stdin, output: process.stdout });
      try {
        return await readline.question(prompt);
      } finally {
        readline.close();
      }
    },
  };
}
