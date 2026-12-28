import { execFileSync, spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import jsfxr from 'jsfxr';
import { NOISE, SAW, SINE, SQUARE, expected } from './expect.mjs';
import * as m from './measure.mjs';
import { complete, renderWav, seededRandom, toBytes, withSeed } from './render.mjs';

const { Params, SoundEffect, sfxr } = jsfxr;
const sounds = JSON.parse(readFileSync('sounds.json', 'utf8'));
const pkg = JSON.parse(readFileSync('node_modules/jsfxr/package.json', 'utf8'));
const round = (v, d = 3) => (Number.isFinite(v) ? Number(v.toFixed(d)) : v === null ? null : String(v));
mkdirSync('output/probe', { recursive: true });
const save = (name, bytes) => { const f = `output/probe/${name}.wav`; writeFileSync(f, bytes); return f; };

/** The main check: one file against the formulas for the parameters it should have been made from. */
function judge(file, p, clipped = 0) {
  const e = expected(p), { x, rate, codec, channels } = m.decode(file);
  const { a, s } = e.stages;
  const seen = { samples: x.length, expected_samples: e.samples, peak_dbfs: round(m.db(m.peak(x)), 2), expected_peak_dbfs: round(m.db(e.peak), 2) };
  const checks = {
    format: codec === 'pcm_s16le' && rate === 44100 && channels === 1,
    length: Math.abs(x.length - e.samples) <= 3,
  };
  const from = a + 8, to = e.arp ? Math.floor(e.arp.at) : a + s;
  if (p.wave_type === NOISE) {
    const hz = m.nullHz(x, rate, from, to, e.nullHz * 1.5);
    Object.assign(seen, { null_hz: round(hz, 0), expected_null_hz: round(e.nullHz, 0) });
    checks.shape = Math.abs(hz / e.nullHz - 1) <= 0.05;
    checks.peak = m.peak(x) <= e.peak * 1.0001 && m.db(m.peak(x) / e.peak) >= -1;
  } else {
    const pitch = (f, t, hz) => {
      const z = m.crossingHz(x, rate, f, t), q = m.fftHz(x, rate, f, t);
      return { hz: z, ok: Math.abs(m.cents(z, hz)) <= 5 && Math.abs(m.cents(q, hz)) <= 10, zero: m.cents(z, hz), fft: m.cents(q, hz) };
    };
    const first = pitch(from, to, e.hz);
    Object.assign(seen, { hz: round(first.hz, 2), expected_hz: round(e.hz, 2), nominal_hz: round(e.nominalHz, 2), cents_zero_crossing: round(first.zero, 2), cents_fft: round(first.fft, 2), cents_from_nominal: round(m.cents(first.hz, e.nominalHz), 2) });
    checks.pitch = first.ok;
    if (e.arp) {
      const second = pitch(to + 200, a + s, e.arp.hz);
      // Step time: first place where the spacing of rising crossings is nearer the second period than the first.
      const mid = (rate / e.hz + rate / e.arp.hz) / 2;
      let last = null, step = NaN;
      for (let i = from + 1; i < a + s; i++) if (x[i - 1] <= 0 && x[i] > 0) { if (last !== null && i - last < mid) { step = last; break; } last = i; }
      Object.assign(seen, { second_hz: round(second.hz, 2), expected_second_hz: round(e.arp.hz, 2), step_ms: round((step / rate) * 1000, 1), expected_step_ms: round((e.arp.at / rate) * 1000, 1) });
      checks.pitch = checks.pitch && second.ok && Math.abs(step - e.arp.at) / rate <= 0.005;
    }
    const h = m.harmonics(x, rate, from, to, e.hz);
    seen.harmonics_db = h.map((v) => round(v, 1));
    seen.expected_harmonics_db = e.harmonics.map((v) => round(v, 1));
    checks.shape = h.every((v, i) => (e.harmonics[i] === null ? v < -40 : Math.abs(v - e.harmonics[i]) <= 1));
    checks.peak = Math.abs(m.db(m.peak(x) / e.peak)) <= 0.3;
  }
  if (p.wave_type === SQUARE && a > 0) {
    const cycle = Math.round(rate / e.hz), at = (i) => m.medianAbs(x, Math.round(i), cycle) / e.level;
    const want = { attack_mid: 0.5, sustain_start: 1 + 2 * e.punch * (1 - cycle / s), sustain_mid: 1 + e.punch, decay_mid: 0.5 };
    const got = { attack_mid: at(a / 2), sustain_start: at(a + cycle), sustain_mid: at(a + s / 2), decay_mid: at(a + s + e.stages.d / 2) };
    seen.envelope = Object.fromEntries(Object.entries(got).map(([k, v]) => [k, round(v)]));
    seen.expected_envelope = Object.fromEntries(Object.entries(want).map(([k, v]) => [k, round(v)]));
    checks.envelope = Object.keys(want).every((k) => Math.abs(got[k] - want[k]) <= 0.05);
  }
  seen.first_over_peak = round(Math.abs(x[0]) / m.peak(x)); seen.last_sample = round(x.at(-1), 5);
  checks.clean = clipped === 0 && m.peak(x) < 0.999 && Math.abs(x.at(-1)) <= 1.01 / 32768;
  return { checks, seen, pass: Object.values(checks).every(Boolean) };
}

// 1-7. The scene, and wrong input that must be rejected.
const main = {}, level = {};
for (const [name, { params, seed }] of Object.entries(sounds)) {
  const r = renderWav(params, seed);
  main[name] = judge(`output/a/${name}.wav`, params, r.clipped);
}
const reject = (name, made, claimed) => { const r = judge(save(name, renderWav(made, 1).bytes), claimed); return { rejected: !r.pass, failed: Object.keys(r.checks).filter((k) => !r.checks[k]) }; };
const conf = sounds.confirm.params, buzz = sounds.buzz.params, soft = sounds.soft.params, ping = sounds.ping.params, hissParams = sounds.hiss.params;
const wrong = {
  pitch_parameter_off_by_0_003: reject('wrong-pitch', { ...soft, p_base_freq: soft.p_base_freq + 0.003 }, soft),
  sustain_off_by_0_01: reject('wrong-sustain', { ...soft, p_env_sustain: soft.p_env_sustain + 0.01 }, soft),
  triangle_for_saw: reject('wrong-shape', { ...buzz, p_duty: 0 }, buzz),
  noise_pitch_off_by_0_02: reject('wrong-noise', { ...hissParams, p_base_freq: hissParams.p_base_freq + 0.02 }, hissParams),
  rendered_at_48000: reject('wrong-rate', { ...soft, sample_rate: 48000 }, soft),
};

// 8-9. Repeatability and Math.random.
const same = (f, g) => readFileSync(f).equals(readFileSync(g));
const original = Math.random;
const loose = (p) => toBytes(sfxr.toWave(complete(p)));
const hiss = sounds.hiss;
let threw = null;
try { withSeed(1, () => sfxr.toWave(complete({ wave_type: 'square' }))); } catch (e) { threw = e; }
const random = {
  files_identical_across_processes: Object.keys(sounds).every((n) => same(`output/a/${n}.wav`, `output/b/${n}.wav`)),
  unseeded_noise_repeats: loose(hiss.params).equals(loose(hiss.params)),
  unseeded_square_repeats: loose(conf).equals(loose(conf)),
  seeded_noise_repeats: renderWav(hiss.params, 6).bytes.equals(renderWav(hiss.params, 6).bytes),
  other_seed_same_noise: renderWav(hiss.params, 6).bytes.equals(renderWav(hiss.params, 7).bytes),
  random_restored: Math.random === original,
  random_restored_after_throw: threw !== null && Math.random === original,
  preset_repeats_unseeded: sfxr.b58encode(sfxr.generate('blipSelect')) === sfxr.b58encode(sfxr.generate('blipSelect')),
  preset_repeats_seeded: withSeed(1, () => sfxr.b58encode(sfxr.generate('blipSelect'))) === withSeed(1, () => sfxr.b58encode(sfxr.generate('blipSelect'))),
};

// 10-11. Bit depth and sample rate, on the triangle sound.
const e = expected(soft);
const rateCase = (name, extra, file) => {
  const f = file ?? save(name, renderWav({ ...soft, ...extra }, 1).bytes), { x, rate, codec } = m.decode(f), k = rate / 44100;
  const hz = m.crossingHz(x, rate, Math.round(200 * k), Math.floor((e.stages.a + e.stages.s) * k)), seconds = x.length / rate;
  const clipped = x.reduce((n, v) => n + (Math.abs(v) >= 0.99), 0) / x.length;
  return { codec, rate, pitch_ok: Math.abs(m.cents(hz, e.hz)) <= 5, length_ok: Math.abs(seconds - e.samples / 44100) <= 0.001, clipped_share: round(clipped, 2), measured: { hz: round(hz, 2), pitch_ratio: round(hz / e.hz, 4), seconds: round(seconds, 4), length_ratio: round((seconds * 44100) / e.samples, 4) } };
};
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'output/a/soft.wav', '-ar', '48000', '-c:a', 'pcm_s16le', 'output/probe/soft-resampled-48000.wav']);
const rates = {
  bits_16: rateCase('rate-16bit', {}), bits_8: rateCase('rate-8bit', { sample_size: 8 }),
  hz_22050: rateCase('rate-22050', { sample_rate: 22050 }), hz_11025: rateCase('rate-11025', { sample_rate: 11025 }),
  hz_48000: rateCase('rate-48000', { sample_rate: 48000 }), hz_32000: rateCase('rate-32000', { sample_rate: 32000 }),
  ffmpeg_resampled_48000: rateCase('', {}, 'output/probe/soft-resampled-48000.wav'),
};

// 12. Peak level.
const loud = sfxr.toWave(new Params().fromJSON({ ...ping, sample_size: 16 }));
const targetDb = -12;
const toTarget = ({ params, seed }) => {
  const gain = Math.expm1(0.25), first = renderWav(params, seed);
  return renderWav({ ...params, sound_vol: Math.log1p((gain * 10 ** (targetDb / 20)) / m.peak(first.samples)) }, seed);
};
const spread = (v) => round(Math.max(...v) - Math.min(...v), 1);
for (const [name, s] of Object.entries(sounds)) {
  const f = save(`level-${name}`, toTarget(s).bytes), raw = m.decode(`output/a/${name}.wav`).x, even = m.decode(f).x;
  const l = m.loudness(`output/a/${name}.wav`, false), lp = m.loudness(`output/a/${name}.wav`, true), le = m.loudness(f, true);
  level[name] = { ms: round((raw.length / 44100) * 1000, 0), peak_dbfs: round(m.db(m.peak(raw)), 2), rms_dbfs: round(m.db(m.rms(raw)), 1), integrated_lufs: round(l.integrated, 1), momentary_max_lufs: lp.momentaryMax, evened_peak_dbfs: round(m.db(m.peak(even)), 2), evened_momentary_max_lufs: le.momentaryMax };
}
const L = Object.values(level);
const levels = {
  default_params_volume: new Params().sound_vol, default_params_bits: new Params().sample_size,
  sine_at_default_volume_clips: loud.clipping > 0, default_volume_clipped_samples: loud.clipping,
  unclipped_peak_would_be: round(m.peak(loud.buffer), 3),
  evened_peak_within_0_1_db: L.every((v) => Math.abs(v.evened_peak_dbfs - targetDb) <= 0.1),
};

const noiseOver = Array.from({ length: 40 }, (_, i) => m.db(m.peak(renderWav(hissParams, 100 + i).samples) / expected(hissParams).peak)).sort((a, b) => a - b);
levels.noise_peak_over_formula_db_40_seeds = [round(noiseOver[0], 2), round(noiseOver.at(-1), 2)];

// 13. Parameters accepted without an error.
const look = (name, extra, full = true) => {
  const w = withSeed(1, () => sfxr.toWave(full ? complete(extra) : extra)), f = save(`trap-${name}`, toBytes(w));
  const x = w.buffer.length ? m.decode(f).x : new Float32Array(0);
  return { x, samples: x.length, nan: w.buffer.filter(Number.isNaN).length, clipped: w.clipping };
};
const brief = ({ x, samples, nan, clipped }) => ({ samples, nan, clipped, first: round(x[0] ?? null), last: round(x.at(-1) ?? null), peak: round(m.peak(x)) });
const child = (code) => { const r = spawnSync(process.execPath, ['--max-old-space-size=200', '--input-type=module', '-e', `import { sfxr } from 'jsfxr'; ${code}; console.log('returned')`], { encoding: 'utf8', timeout: 3000, killSignal: 'SIGKILL' }); return r.stdout.includes('returned') ? 'returned' : 'never returned'; };
const { p_env_decay: _gone, ...noDecay } = { ...complete(soft) };
const effect = new SoundEffect(complete({ wave_type: 0, p_env_sustain: 0.4, p_env_decay: 0.2, p_base_freq: 0.4, p_freq_ramp: 0.15 }));
const reuse = [0, 1].map(() => { const { normalized: n } = effect.getRawBuffer(); return m.crossingHz(n, 44100, 0, 4000); });
const narrow = { wave_type: 0, p_env_sustain: 0.4, p_env_decay: 0.3, p_base_freq: 0.4, p_duty: 0.8 };
const dcOf = (p) => { const { x } = look('dc', p); return round(Math.abs(m.mean(x.slice(0, 4410))) / m.peak(x)); };
const cut = look('limit-mid', { wave_type: 2, p_env_sustain: 0.4, p_env_decay: 0.4, p_base_freq: 0.5, p_freq_ramp: -0.3, p_freq_limit: 0.3 });
const string = sfxr.b58encode(complete(ping));
const fromString = toBytes(sfxr.toWave(string)), sf = save('b58-string', fromString), sd = m.decode(sf);
const traps = {
  zero_sustain_8bit: brief(look('zero-sustain-8', { ...soft, p_env_sustain: 0, sample_size: 8 })),
  zero_sustain_16bit: brief(look('zero-sustain-16', { ...soft, p_env_sustain: 0 })),
  zero_decay_8bit: brief(look('zero-decay-8', { ...soft, p_env_decay: 0, sample_size: 8 })),
  limit_above_start: brief(look('limit-above', { ...soft, p_freq_limit: 0.5 })),
  limit_reached_mid_sound: { ...brief(cut), envelope_samples: 32000 },
  low_pass_closed: brief(look('lpf-zero', { ...soft, p_lpf_freq: 0 })),
  plain_object_missing_decay: child(`sfxr.toWave(${JSON.stringify(noDecay)})`),
  plain_object_complete: child(`sfxr.toWave(${JSON.stringify(complete(soft))})`),
  plain_object_missing_volume: brief(look('no-volume', { ...complete(soft), sound_vol: undefined }, false)),
  bad_waveform_name: { threw: String(threw), is_error_object: threw instanceof Error },
  same_effect_rendered_twice: { same_pitch: Math.abs(m.cents(reuse[0], reuse[1])) < 5, first_hz: round(reuse[0], 0), second_hz: round(reuse[1], 0) },
  narrow_pulse_dc_share_of_peak: dcOf(narrow),
  narrow_pulse_dc_with_high_pass_0_1: dcOf({ ...narrow, p_hpf_freq: 0.1 }),
  base58_string: { codec: sd.codec, clips: sfxr.toWave(string).clipping > 0, keeps_volume: 'sound_vol' in sfxr.b58decode(string) },
  to_buffer_16bit: (() => { const b = sfxr.toBuffer(complete(ping)); return { is_array: Array.isArray(b), entries_per_sample: round(b.length / expected(ping).samples, 2), has_riff_header: Buffer.from(b.slice(0, 4)).toString('latin1') === 'RIFF' }; })(),
};

// 14. The command line tool.
const bin = createRequire(import.meta.url).resolve('jsfxr').replace(/sfxr\.js$/, 'sfxr-to-wav');
const cwd = 'output/probe';
const run = (args, stdio) => spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8', timeout: 5000, ...stdio });
const cli = (args) => run(args, { stdio: ['ignore', 'pipe', 'pipe'] });
// The tool opens /dev/stdin, so it is given a real file; `input:` (a socket on Linux) is tried separately below.
const cliFile = (args, p) => { const f = `${cwd}/cli-in.json`; writeFileSync(f, JSON.stringify(p)); const fd = openSync(f, 'r'); const r = run(args, { stdio: [fd, 'pipe', 'pipe'] }); closeSync(fd); return r; };
const message = (r) => r.stderr.match(/^\w*Error: [^,\n]*|ERROR: .*/m)?.[0] ?? null;
cliFile(['cli-json.wav'], complete(ping));
cliFile(['cli-noise-1.wav'], complete(hiss.params)); cliFile(['cli-noise-2.wav'], complete(hiss.params));
const viaInput = run(['cli-input.wav'], { input: JSON.stringify(complete(ping)) });
const lean = cliFile(['cli-lean.wav'], ping);
cli([string, 'cli-b58.wav']);
const cb = m.decode(`${cwd}/cli-b58.wav`);
const wrongName = cli([string, 'out.raw']);
const short = cli([string.slice(0, 60), 'cli-short.wav']);
const bin14 = {
  json_on_stdin_equals_library: readFileSync(`${cwd}/cli-json.wav`).equals(renderWav(ping, 1).bytes),
  noise_repeats: same(`${cwd}/cli-noise-1.wav`, `${cwd}/cli-noise-2.wav`),
  base58: { codec: cb.codec, rate: cb.rate, length_ok: Math.abs(cb.x.length - expected(ping).samples) <= 3, pitch_ok: Math.abs(m.cents(m.crossingHz(cb.x, 44100, 8, 4000), expected(ping).hz)) <= 5, peak: round(m.peak(cb.x), 2) },
  name_without_wav: { exit: wrongName.status, message: message(wrongName) },
  truncated_base58: { exit: short.status, message: message(short) },
  node_child_process_input: { exit: viaInput.status, message: message(viaInput) },
  json_without_format_fields: { exit: lean.status, codec: m.decode(`${cwd}/cli-lean.wav`).codec },
};

// 15. Presets, 40 seeded rolls each at generate()'s own volume.
const presets = {};
withSeed(20261228, () => {
  for (const name of ['pickupCoin', 'laserShoot', 'explosion', 'powerUp', 'hitHurt', 'jump', 'blipSelect', 'synth', 'tone', 'click', 'random']) {
    const rolls = Array.from({ length: 40 }, () => { const w = sfxr.toWave(sfxr.generate(name)); return { clip: w.clipping > 0, n: w.buffer.length, nan: w.buffer.some(Number.isNaN), endsFull: toBytes(w).at(-1) === 0, peak: m.peak(w.buffer.map((v) => v || 0)), rms: m.rms(w.buffer.map((v) => v || 0)) }; });
    const good = rolls.filter((r) => r.n > 100 && r.rms > 0), q = (k) => good.map((r) => m.db(r[k])).sort((a, b) => a - b);
    presets[name] = { clipped: rolls.filter((r) => r.clip).length, under_100_samples: rolls.filter((r) => r.n <= 100).length, with_nan: rolls.filter((r) => r.nan).length, last_byte_full_scale: rolls.filter((r) => r.endsFull).length, peak_dbfs: [q('peak')[0], q('peak').at(-1)].map((v) => round(v, 1)), rms_dbfs: [q('rms')[0], q('rms').at(-1)].map((v) => round(v, 1)) };
  }
});

const measurements = { main, wrong, random, rates, levels, level, peak_spread_db: spread(L.map((v) => v.peak_dbfs)), momentary_spread_lu: spread(L.map((v) => v.momentary_max_lufs)), evened_momentary_spread_lu: spread(L.map((v) => v.evened_momentary_max_lufs)), traps, cli: bin14, presets };
writeFileSync('output/measurements.json', `${JSON.stringify(measurements, null, 2)}\n`);

// Facts that should hold on any machine, for expected/result.json.
const KNOWN_FAIL = ['hiss.peak'];
const failed = Object.entries(main).flatMap(([n, r]) => Object.keys(r.checks).filter((k) => !r.checks[k]).map((k) => `${n}.${k}`));
const flags = ({ codec, rate, pitch_ok, length_ok, clipped_share }) => ({ codec, rate, pitch_ok, length_ok, every_sample_full_scale: clipped_share === 1 });
const { same_pitch } = traps.same_effect_rendered_twice;
const result = {
  jsfxr: pkg.version,
  sounds: Object.fromEntries(Object.entries(main).map(([n, r]) => [n, { samples: r.seen.samples, ...r.checks }])),
  known_fail: failed,
  wrong_input: wrong,
  random,
  rates: Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, flags(v)])),
  levels: { default_params_volume: levels.default_params_volume, default_params_bits: levels.default_params_bits, sine_at_default_volume_clips: levels.sine_at_default_volume_clips, evened_peak_within_0_1_db: levels.evened_peak_within_0_1_db, tick_integrated_loudness_unmeasurable: level.tick.integrated_lufs <= -70 },
  traps: {
    zero_sustain_8bit_starts_full_scale: traps.zero_sustain_8bit.first === -1, zero_decay_8bit_ends_full_scale: traps.zero_decay_8bit.last === -1,
    zero_sustain_16bit_peak_is_full_scale: traps.zero_sustain_16bit.peak === 1,
    limit_above_start_samples: traps.limit_above_start.samples,
    limit_mid_sound_cuts_early_and_ends_loud: traps.limit_reached_mid_sound.samples < 32000 && Math.abs(traps.limit_reached_mid_sound.last) > 0.1,
    low_pass_closed_is_silent: traps.low_pass_closed.peak === 0, missing_volume_is_silent: traps.plain_object_missing_volume.peak === 0,
    missing_decay: traps.plain_object_missing_decay, complete_object: traps.plain_object_complete,
    bad_waveform_name: traps.bad_waveform_name, same_effect_same_pitch_twice: same_pitch,
    narrow_pulse_dc_over_a_tenth_of_peak: traps.narrow_pulse_dc_share_of_peak > 0.1, high_pass_brings_dc_under_a_twentieth: traps.narrow_pulse_dc_with_high_pass_0_1 < 0.05,
    base58_string: traps.base58_string, to_buffer_16bit: traps.to_buffer_16bit, tone_preset_ends_full_scale: `${presets.tone.last_byte_full_scale} of 40`,
  },
  cli: { json_on_stdin_equals_library: bin14.json_on_stdin_equals_library, noise_repeats: bin14.noise_repeats, json_without_format_fields: bin14.json_without_format_fields, name_without_wav: { exit: bin14.name_without_wav.exit }, base58: { codec: bin14.base58.codec, rate: bin14.base58.rate, length_ok: bin14.base58.length_ok, pitch_ok: bin14.base58.pitch_ok }, truncated_base58: { exit: bin14.truncated_base58.exit } },
};
writeFileSync('output/result.json', `${JSON.stringify(result, null, 2)}\n`);
for (const f of failed) console.log(`KNOWN FAIL: ${f}`);
if (JSON.stringify(failed) !== JSON.stringify(KNOWN_FAIL)) { console.error(`Unexpected failures: ${failed.join(', ') || 'none, and the known one is gone'}`); process.exit(1); }
