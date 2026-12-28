import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { BasicMIDI, SoundBankLoader, SpessaLog } from "spessasynth_core";
import { amplitude, cents, db, mono, onset, peak, pitch, readWav, rms, type Wav } from "./analyse.js";
import { buildBank } from "./bank.js";
import { exactArrayBuffer, render, wav, type RenderOptions } from "./render.js";
import { BEND_TICK, END_TICK, hertz, midi, NOTES, seconds, TEMPO_CHANGE_TICK, type MidiName, type Note } from "./score.js";

const RATE = 48_000;
const ONSET_TOLERANCE = 0.005;
const CENTS_TOLERANCE = 3;
const sha = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");
const round = (v: number, places = 3): number => Number(v.toFixed(places));

mkdirSync("output", { recursive: true });
writeFileSync("output/bank.sf2", buildBank());
writeFileSync("output/score.mid", midi.main());

const checks: Record<string, boolean> = {};
const measured: Record<string, unknown> = {};

async function wavOf(name: MidiName, options: RenderOptions = {}): Promise<Buffer> {
  const { audio, rate } = await render(midi[name](), options);
  return wav(audio, rate);
}

interface Row { id: string; expectedS: number; errorMs: number; expectedHz: number; hz: number; cents: number }
function noteTable(w: Wav, notes: Note[] = NOTES): Row[] {
  const x = mono(w);
  return notes.map((n) => {
    const at = seconds(n.tick);
    const off = seconds(n.id === "bend" ? BEND_TICK : n.tick + n.dur);
    const hz = pitch(x, w.rate, at + 0.06, off - 0.01);
    return {
      id: n.id, expectedS: round(at, 6), errorMs: round((onset(x, w.rate, at) - at) * 1000),
      expectedHz: round(hertz(n.key)), hz: round(hz), cents: round(cents(hz, hertz(n.key))),
    };
  });
}
const lateIds = (rows: Row[]): string[] => rows.filter((r) => !(Math.abs(r.errorMs) <= ONSET_TOLERANCE * 1000)).map((r) => r.id);
const offPitchIds = (rows: Row[]): string[] => rows.filter((r) => !(Math.abs(r.cents) <= CENTS_TOLERANCE)).map((r) => r.id);

const dryFile = await wavOf("main", { effects: false });
const wetFile = await wavOf("main");
writeFileSync("output/dry.wav", dryFile);
writeFileSync("output/wet.wav", wetFile);
const dry = readWav(dryFile), wet = readWav(wetFile);

// 1 format
const frames = Math.ceil(RATE * (seconds(END_TICK) + 2.5));
const peaks = [dry, wet].map((w) => Math.max(peak(w.data[0]), peak(w.data[1])));
checks["1 format, frame count and peak"] = [dry, wet].every((w) =>
  w.format === 1 && w.channels === 2 && w.bits === 16 && w.rate === RATE && w.frames === frames) &&
  peaks.every((p) => p > 0.01 && p < 0.99);
measured["format"] = { frames, expectedFrames: frames, dryFrames: dry.frames, peaks: peaks.map((p) => round(p, 4)) };

// 2, 3 onsets and pitch
const tables = { dry: noteTable(dry), wet: noteTable(wet) };
checks["2 onsets within 5 ms, dry and wet"] = [tables.dry, tables.wet].every((t) => lateIds(t).length === 0);
checks["3 pitch within 3 cents, dry and wet"] = [tables.dry, tables.wet].every((t) => offPitchIds(t).length === 0);
measured["notes"] = tables;

// 4 a map that ignores the tempo change must not fit
const x = mono(dry);
const misfit = NOTES.filter((n) => !(Math.abs(onset(x, RATE, seconds(n.tick)) - seconds(n.tick, true)) <= ONSET_TOLERANCE)).map((n) => n.id);
checks["4 wrong tempo map rejected"] = misfit.join() === NOTES.filter((n) => n.tick > TEMPO_CHANGE_TICK).map((n) => n.id).join();

// 5 deliberately wrong input
const wrong = noteTable(readWav(await wavOf("wrong", { effects: false })));
const wrongWet = noteTable(readWav(await wavOf("wrong")));
checks["5 wrong input fails exactly where it is wrong"] =
  [wrong, wrongWet].every((t) => offPitchIds(t).join() === "e4" && lateIds(t).join() === "v80");
measured["wrongInput"] = { offPitch: offPitchIds(wrong), late: lateIds(wrong), rows: wrong.filter((r) => ["e4", "v80"].includes(r.id)) };

// 6 velocity
const note = (id: string): Note => {
  const n = NOTES.find((v) => v.id === id);
  if (!n) throw new Error(id);
  return n;
};
const level = (channel: Float64Array, id: string): number => {
  const n = note(id);
  return rms(channel, RATE, seconds(n.tick) + 0.05, seconds(n.tick + n.dur) - 0.02);
};
const [v40, v80, v120] = [level(x, "v40"), level(x, "v80"), level(x, "v120")];
const steps = [db(v80 / v40), db(v120 / v80)];
const wanted = [40 * Math.log10(80 / 40), 40 * Math.log10(120 / 80)];
checks["6 velocity follows the SoundFont curve"] = v40 < v80 && v80 < v120 && steps.every((s, i) => Math.abs(s - (wanted[i] ?? 0)) <= 0.5);
measured["velocityStepsDb"] = { measured: steps.map((s) => round(s)), expected: wanted.map((s) => round(s)) };

// 7 pan
const [left, right] = dry.data;
const pan = {
  hardLeftDb: db(level(right, "left") / level(left, "left")),
  hardRightDb: db(level(left, "right") / level(right, "right")),
  centreDb: db(level(left, "c4") / level(right, "c4")),
};
checks["7 pan"] = pan.hardLeftDb <= -60 && pan.hardRightDb <= -60 && Math.abs(pan.centreDb) <= 0.1;
measured["panDb"] = Object.fromEntries(Object.entries(pan).map(([k, v]) => [k, v === -Infinity ? "silent" : round(v)]));

// 8 note-off: SoundFont release time is the time to fall 100 dB, and the bank asks for 0.2 s
const releases = NOTES.filter((n) => n.ch === 0).map((n) => {
  const on = seconds(n.tick), off = seconds(n.tick + n.dur), hz = hertz(n.key);
  const fall = db(amplitude(x, RATE, off + 0.045, off + 0.07, hz) / amplitude(x, RATE, off + 0.01, off + 0.035, hz));
  return { id: n.id, heldDb: round(db(rms(x, RATE, off - 0.05, off) / rms(x, RATE, on + 0.05, on + 0.1))), fallDbPerS: round(fall / 0.035, 1) };
});
const endDb = db(rms(x, RATE, seconds(END_TICK) + 0.2, seconds(END_TICK) + 0.225) / level(x, "a2-last"));
checks["8 held to note-off, then the bank's release rate"] = endDb <= -60 &&
  releases.every((r) => Math.abs(r.heldDb) <= 1 && Math.abs(r.fallDbPerS + 500) <= 50);
measured["releases"] = { rows: releases, lastNoteAfter200ms: endDb === -Infinity ? "digital silence" : round(endDb, 1) };

// 9 pitch bend
const bendEnd = note("bend").tick + note("bend").dur;
const bentHz = pitch(x, RATE, seconds(BEND_TICK) + 0.06, seconds(bendEnd) - 0.01);
const bentWanted = 440 * 2 ** ((2 * 8191) / 8192 / 12);
const flat = tables.dry.find((r) => r.id === "bend");
checks["9 pitch bend"] = Math.abs(cents(bentHz, bentWanted)) <= CENTS_TOLERANCE && Math.abs(flat?.cents ?? Infinity) <= CENTS_TOLERANCE;
measured["bend"] = { hz: round(bentHz), expectedHz: round(bentWanted), cents: round(cents(bentHz, bentWanted)) };

// 10 program change
const harmonics = (id: string): number => {
  const n = note(id), from = seconds(n.tick) + 0.06, to = seconds(n.tick + n.dur) - 0.01, hz = hertz(n.key);
  return db(amplitude(x, RATE, from, to, 3 * hz) / amplitude(x, RATE, from, to, 2 * hz));
};
const ratios = { program0: harmonics("v120"), program1: harmonics("program-1") };
checks["10 program change picks the other waveform"] = ratios.program0 <= -40 && ratios.program1 >= 40;
measured["harmonic3over2Db"] = { program0: round(ratios.program0, 1), program1: round(ratios.program1, 1) };

// 11 repeatability
const fresh = (name: MidiName, mode: string): string => {
  const out = `output/fresh-${name}-${mode}.wav`;
  execFileSync(process.execPath, ["--import", "tsx", "render.ts", name, mode, out], { stdio: ["ignore", "ignore", "inherit"] });
  return sha(readFileSync(out));
};
const hashes: Record<string, string[]> = {};
for (const mode of ["dry", "wet"]) {
  hashes[mode] = [sha(mode === "dry" ? dryFile : wetFile), sha(await wavOf("main", { effects: mode === "wet" })), fresh("main", mode), fresh("main", mode)];
}
const same = (h: string[] | undefined): boolean => new Set(h).size === 1;
checks["11 same bytes in one process and across processes, dry and wet"] = same(hashes["dry"]) && same(hashes["wet"]) && hashes["dry"]?.[0] !== hashes["wet"]?.[0];

// 12 another rate
const at441 = noteTable(readWav(await wavOf("main", { effects: false, rate: 44_100 })));
checks["12 onsets and pitch at 44 100 Hz"] = lateIds(at441).length === 0 && offPitchIds(at441).length === 0;

// Observations: what the library accepts silently
hashes["randomPan"] = [sha(await wavOf("randomPan")), sha(await wavOf("randomPan")), fresh("randomPan", "wet"), fresh("randomPan", "wet")];
const warnings: string[] = [];
SpessaLog.logFunctions.warn = (...data: unknown[]) => { warnings.push(String(data[0])); };
const attempt = async (name: MidiName, options: RenderOptions): Promise<{ w: Wav; warnings: string[]; midiDuration: number }> => {
  warnings.length = 0;
  const { audio, rate, midiDuration } = await render(midi[name](), { effects: false, ...options });
  return { w: readWav(wav(audio, rate)), warnings: [...new Set(warnings)], midiDuration };
};
const firstSound = (w: Wav): number => mono(w).findIndex((v) => Math.abs(v) > 0.01) / w.rate;
const top = (w: Wav): number => Math.max(peak(w.data[0]), peak(w.data[1]));

const skipped = await attempt("main", { skipToFirstNote: true });
const noBank = await attempt("main", { bank: false });
const missing = await attempt("missingProgram", {});
const present = await attempt("missingProgram", { awaitReady: false });
const missingWave = db(amplitude(mono(missing.w), RATE, 0.56, 0.86, 3 * hertz(57)) / amplitude(mono(missing.w), RATE, 0.56, 0.86, 2 * hertz(57)));
const presets = SoundBankLoader.fromArrayBuffer(exactArrayBuffer(buildBank())).presets.map((p) => p.program);
const cut = await attempt("main", { tail: 0 });
const cutWet = await attempt("main", { tail: 0, effects: true });
const errorsMs = (w: Wav): number[] => NOTES.map((n) => round((onset(mono(w), w.rate, seconds(n.tick)) - seconds(n.tick)) * 1000));
const bigBlock = errorsMs((await attempt("main", { block: 4096 })).w);
const normalised = await Promise.all((["quiet", "loud"] as const).map(async (name) => {
  const { audio, rate } = await render(midi[name](), { effects: false });
  return { off: top(readWav(wav(audio, rate))), on: top(readWav(wav(audio, rate, true))) };
}));
const overload = await render(midi.overload(), { effects: false });
const overloadWav = readWav(wav(overload.audio, overload.rate));
const floatPeak = Math.max(...overload.audio.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
const clipped = overloadWav.data.map((c) => c.filter((v) => Math.abs(v) >= 32_767 / 32_768).length);
const lastAudible = (w: Wav, floor: number): number => mono(w).reduce((last, v, i) => (Math.abs(v) > floor ? i : last), -1) / w.rate - seconds(END_TICK);
const pooled = Buffer.from(midi.quiet());
let pooledResult = "parsed";
try {
  BasicMIDI.fromArrayBuffer(pooled.buffer);
} catch {
  pooledResult = "threw"; // the message quotes whatever else is in the pool
}

const observations = {
  randomPan: { sameProcessEqual: hashes["randomPan"][0] === hashes["randomPan"][1], freshProcessesEqual: hashes["randomPan"][2] === hashes["randomPan"][3] },
  skipToFirstNoteOnDefault: { firstSoundAtS: round(firstSound(skipped.w), 1), withItOffS: round(firstSound(dry), 1) },
  noBank: { peak: top(noBank.w), warnings: noBank.warnings },
  missingProgram: { playedInstead: missingWave < 0 ? "program 0" : "program 1", programsInBank: presets, warnings: missing.warnings },
  notAwaitingReadyWithSf2Same: sha(Buffer.from(present.w.data[0].buffer)) === sha(Buffer.from(missing.w.data[0].buffer)),
  stopAtMidiDuration: { durationIsLastNoteOff: Math.abs(cut.midiDuration - seconds(END_TICK)) < 1e-6 },
  block4096LateNotes: bigBlock.some((ms) => ms > 20),
  normalizeDefaultPeaksEqual: Math.abs((normalised[0]?.on ?? 0) - (normalised[1]?.on ?? 1)) < 1e-6,
  overloadClipsSilently: clipped.some((n) => n > 0) && floatPeak > 1,
  pooledBuffer: pooledResult,
};
measured["observed"] = {
  tail: {
    endLevelDry: round(db(rms(mono(cut.w), RATE, cut.midiDuration - 0.02, cut.midiDuration) / level(x, "a2-last")), 2),
    endLevelWet: round(db(rms(mono(cutWet.w), RATE, cut.midiDuration - 0.02, cut.midiDuration) / level(mono(wet), "a2-last")), 2),
    secondsAfterLastNoteOffAbove60dBFS: { dry: round(lastAudible(dry, 0.001)), wet: round(lastAudible(wet, 0.001)) },
    secondsAfterLastNoteOffAnyNonZero: { dry: round(lastAudible(dry, 0)), wet: round(lastAudible(wet, 0)) },
  },
  block4096OnsetErrorsMs: bigBlock,
  peaksNormalisedOffOn: normalised.map((p) => [round(p.off, 4), round(p.on, 4)]),
  overload: { floatPeak: round(floatPeak), fullScaleSamples: clipped },
  notes44100: at441,
  worstOnsetMs: Math.max(...[tables.dry, tables.wet, at441].flat().map((r) => Math.abs(r.errorMs))),
  worstCents: Math.max(...[tables.dry, tables.wet, at441].flat().map((r) => Math.abs(r.cents))),
};
measured["hashes"] = hashes;

const packageDir = realpathSync("node_modules/spessasynth_core"); // pnpm puts its dependencies beside it
const installed = (dir: string): string => (JSON.parse(readFileSync(`${dir}/package.json`, "utf8")) as { version: string }).version;
const versions = { spessasynth_core: installed(packageDir), "stb-vorbis": installed(`${packageDir}/../stb-vorbis`), node: process.version };
writeFileSync("output/metrics.json", `${JSON.stringify({ versions, checks, observations, measured }, null, 2)}\n`);
writeFileSync("output/result.json", `${JSON.stringify({ spessasynth_core: versions.spessasynth_core, notes: NOTES.map((n) => [n.id, round(seconds(n.tick), 6), round(hertz(n.key))]), checks, observations }, null, 2)}\n`);
for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
if (Object.values(checks).includes(false)) process.exitCode = 1;
