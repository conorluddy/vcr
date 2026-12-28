import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  degreesToRadians, ecfToLookAngles, eciToEcf, eciToGeodetic, type EciVec3, gstime, json2satrec, type OMMJsonObject, propagate, type SatRec, sgp4, twoline2satrec,
} from 'satellite.js';
import sharp from 'sharp';
import { MAP, MS_PER_SECOND, toPixel, WIDTH } from './map.js';
import { type Elements, epochMs, type GroundPoint, groundPoint, groundTrack, loadTle, splitAtAntimeridian } from './track.js';

type Vec = [number, number, number];
interface Look { azimuth: number; elevation: number; range: number }
interface Geo { lat: number; lon: number; height: number }
interface Row { ms: number; r: Vec; v: Vec; geo: Geo; look: Look; skyfield: Geo & Look }
interface Reference {
  versions: Record<string, string>;
  published: { satnum: string; rows: number[][] }[];
  verification: { line1: string; line2: string; deep: boolean; grid: { t: number; error: number; r: Vec | null; v: Vec | null }[] }[];
  scene: Record<string, { epochMs: number; rows: Row[]; crossings: number; omm: OMMJsonObject }>;
  london: Geo;
  laterIss: { jd: number; r: Vec; v: Vec };
}
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const ref = readJson('output/reference.json') as Reference;
const elements = readJson('elements.json') as Elements[];
const shot = readJson('output/capture.json') as { chromium: string; frames: number; shuffled_matches_sequential: boolean; hashes: string[]; fps: number };

const DEG = 180 / Math.PI;
const gap = (a: EciVec3<number>, b: ArrayLike<number>): number => Math.hypot(a.x - b[0]!, a.y - b[1]!, a.z - b[2]!);
const apart = (a: EciVec3<number>, b: EciVec3<number>): number => gap(a, [b.x, b.y, b.z]);
const turn = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);
const worst = (values: number[]): number => values.reduce((a, b) => (Number.isNaN(b) ? Infinity : Math.max(a, b)), 0);
const must = <T>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('expected a value');
  return value;
};
const checks: Record<string, boolean> = {};
const wrongInputs: Record<string, boolean> = {};
const measured: Record<string, unknown> = { versions: { ...ref.versions, chromium: shot.chromium, node: process.version } };
const [iss] = elements as [Elements];

// 1. Published output. Blocks and element sets are in the same order. Where the C++ failed at once it
// printed its previous line again, so a row equal to the one before it is an error, not a position.
let lastRow = '';
const staleRows: string[] = [];
const published = ref.published.map((block, i) => {
  const set = ref.verification[i]!;
  if (Number(set.line1.slice(2, 7)) !== Number(block.satnum)) throw new Error('published blocks out of step');
  const satrec = twoline2satrec(set.line1, set.line2);
  return { deep: set.deep, gaps: block.rows.map(([t, ...p]) => {
    const state = sgp4(satrec, t!);
    const stale = p.join() === lastRow;
    lastRow = p.join();
    if (stale) {
      staleRows.push(`${block.satnum}: ${state ? 'position' : 'null'}, error ${satrec.error}`);
      return state === null && satrec.error === set.grid.find((g) => g.t === t)?.error ? 0 : Infinity;
    }
    return state ? gap(state.position, p) : Infinity;
  }) };
});
const near = published.filter((p) => !p.deep).flatMap((p) => p.gaps);
const deep = published.filter((p) => p.deep).flatMap((p) => p.gaps);
checks['vectors'] = near.length > 0 && deep.length > 0 && worst([...near, ...deep]) <= 1e-6;
measured['vectors'] = { nearRows: near.length, deepRows: deep.length, staleRows, nearWorstKm: worst(near), deepWorstKm: worst(deep) };

// 2. Python on a grid, with error codes.
type Set33 = Reference['verification'][number];
function againstPython(set: Set33, satrec: SatRec): { position: number; velocity: number; codes: number } {
  const out = { position: 0, velocity: 0, codes: 0 };
  for (const g of set.grid) {
    const state = sgp4(satrec, g.t);
    if ((state === null) !== (g.r === null) || satrec.error !== g.error) out.codes++;
    else if (state && g.r && g.v) {
      out.position = worst([out.position, gap(state.position, g.r)]);
      out.velocity = worst([out.velocity, gap(state.velocity, g.v)]);
    }
  }
  return out;
}
const python = ref.verification.map((set) => againstPython(set, twoline2satrec(set.line1, set.line2)));
const codes = [...new Set(ref.verification.flatMap((s) => s.grid.map((g) => g.error)))].sort();
checks['python-inertial'] = python.every((p) => p.position <= 1e-6 && p.velocity <= 1e-9 && p.codes === 0);
measured['python-inertial'] = {
  satellites: python.length, deep: ref.verification.filter((s) => s.deep).length, times: ref.verification[0]!.grid.length,
  worstKm: worst(python.map((p) => p.position)), worstKmPerS: worst(python.map((p) => p.velocity)), codeMismatches: python.reduce((n, p) => n + p.codes, 0), codesSeen: codes,
};
const vanguard = ref.verification[0]!;
const changedDigit = againstPython(vanguard, twoline2satrec(vanguard.line1, vanguard.line2.replace('10.82419157', '10.82519157')));
wrongInputs['one changed mean-motion digit'] = changedDigit.position > 1e-6;
measured['changed digit, worst km'] = changedDigit.position;

// 3 to 6. The scene satellites by Date, once a five minutes for a day.
const observer = { latitude: degreesToRadians(ref.london.lat), longitude: degreesToRadians(ref.london.lon), height: ref.london.height };
const inDegrees = { latitude: ref.london.lat, longitude: ref.london.lon, height: ref.london.height };
const lookAt = (position: EciVec3<number>, gmst: number, site = observer): Look => {
  const { azimuth, elevation, rangeSat } = ecfToLookAngles(site, eciToEcf(position, gmst));
  return { azimuth: azimuth * DEG, elevation: elevation * DEG, range: rangeSat };
};
const errors = { date: [] as number[], angle: [] as number[], height: [] as number[], skyAngle: [] as number[], skyHeight: [] as number[], lookAngle: [] as number[], lookRange: [] as number[], skyLook: [] as number[], skyRange: [] as number[] };
const noSidereal: number[] = [];
const degreeSite: number[] = [];
const azimuthGap = (a: Look, b: Look): number => turn(a.azimuth, b.azimuth) * Math.cos(b.elevation / DEG);
for (const e of elements) {
  const satrec = loadTle(e.line1, e.line2);
  for (const row of ref.scene[e.id]!.rows) {
    const date = new Date(row.ms);
    const { position } = must(propagate(satrec, date));
    const here = groundPoint(satrec, row.ms);
    const angle = (a: Geo, b: Geo): number => Math.max(Math.abs(a.lat - b.lat), turn(a.lon, b.lon));
    errors.date.push(gap(position, row.r));
    errors.angle.push(angle(here, row.geo));
    errors.height.push(Math.abs(here.height - row.geo.height));
    errors.skyAngle.push(angle(here, row.skyfield));
    errors.skyHeight.push(Math.abs(here.height - row.skyfield.height));
    const look = lookAt(position, gstime(date));
    errors.lookAngle.push(azimuthGap(look, row.look), Math.abs(look.elevation - row.look.elevation));
    errors.lookRange.push(Math.abs(look.range - row.look.range));
    errors.skyLook.push(azimuthGap(look, row.skyfield), Math.abs(look.elevation - row.skyfield.elevation));
    errors.skyRange.push(Math.abs(look.range - row.skyfield.range));
    const flat = eciToGeodetic(position, 0);
    noSidereal.push(turn(flat.longitude * DEG, row.geo.lon));
    degreeSite.push(Math.abs(lookAt(position, gstime(date), inDegrees).elevation - row.look.elevation));
  }
}
const e = Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, worst(v)])) as Record<keyof typeof errors, number>;
checks['python-by-date'] = e.date <= 1e-3;
checks['geodetic'] = e.angle <= 1e-5 && e.height <= 1e-3;
checks['skyfield'] = e.skyAngle <= 0.01 && e.skyHeight <= 0.1;
checks['look-angles'] = e.lookAngle <= 1e-3 && e.lookRange <= 1e-3 && e.skyLook <= 0.1 && e.skyRange <= 1;
wrongInputs['sidereal time left out'] = worst(noSidereal) > 1e-5;
wrongInputs['observer in degrees'] = worst(degreeSite) > 1e-3;
measured['by date, worst (km and degrees)'] = { samples: errors.date.length, ...e };
measured['wrong inputs, worst degrees'] = { noSidereal: worst(noSidereal), degreeSite: worst(degreeSite) };

// 7. OMM.
const omm = elements.flatMap((el) => {
  const source = ref.scene[el.id]!.omm;
  const text = Object.fromEntries(Object.entries(source).map(([k, v]) => [k, String(v)])) as unknown as OMMJsonObject;
  const tle = twoline2satrec(el.line1, el.line2);
  return [source, text].flatMap((o) => {
    const satrec = json2satrec(o);
    return ref.scene[el.id]!.rows.map((row) => apart(must(propagate(satrec, new Date(row.ms))).position, must(propagate(tle, new Date(row.ms))).position));
  });
});
checks['omm'] = worst(omm) <= 1e-3;
const issOmm = ref.scene['iss']!.omm;
const cutEpoch = must(propagate(json2satrec({ ...issOmm, EPOCH: issOmm.EPOCH.slice(0, 19) }), new Date(ref.scene['iss']!.epochMs))).position;
wrongInputs['OMM epoch cut to whole seconds'] = gap(cutEpoch, ref.scene['iss']!.rows[0]!.r) > 1e-3;
measured['omm km'] = { worst: worst(omm), epochCutToSeconds: gap(cutEpoch, ref.scene['iss']!.rows[0]!.r) };

// 8. Any order, on one shared record.
const times = [...Array.from({ length: 201 }, (_, i) => (i - 100) * 43.7), 0, 720, 719.999, -720, 1440];
const shuffled = times.map((_, i) => i).sort((a, b) => ((a * 7919) % 211) - ((b * 7919) % 211));
let orderDiffers = 0;
let resonant = 0;
for (const set of ref.verification) {
  const shared = twoline2satrec(set.line1, set.line2);
  for (const i of shuffled) {
    const fresh = sgp4(twoline2satrec(set.line1, set.line2), times[i]!);
    if (JSON.stringify(sgp4(shared, times[i]!)) !== JSON.stringify(fresh)) orderDiffers++;
  }
  if (shared.irez !== 0) resonant++;
}
checks['any-order'] = orderDiffers === 0;
measured['any-order'] = { calls: times.length * ref.verification.length, resonant, orderDiffers };
const molniya = elements.find((el) => el.id === 'molniya')!;
const corrupt = loadTle(molniya.line1, molniya.line2);
sgp4(corrupt, 1500);
(corrupt as unknown as { xli: number }).xli += 0.01;
wrongInputs['corrupted integrator state'] = JSON.stringify(sgp4(corrupt, 1600)) !== JSON.stringify(sgp4(loadTle(molniya.line1, molniya.line2), 1600));

// 9. Antimeridian.
const widest = (pieces: GroundPoint[][]): number => worst(pieces.flatMap((p) => p.slice(1).map((q, i) => Math.abs(q.lon - p[i]!.lon))));
const day = elements.map((el) => {
  const satrec = loadTle(el.line1, el.line2);
  const track = groundTrack(satrec, epochMs(satrec), epochMs(satrec) + 86_400_000);
  const pieces = splitAtAntimeridian(track);
  return { id: el.id, breaks: pieces.length - 1, crossings: ref.scene[el.id]!.crossings, widest: widest(pieces), unsplit: widest([track]) };
});
checks['antimeridian'] = day.every((d) => d.breaks === d.crossings && d.widest < 180) && day.some((d) => d.crossings > 0);
wrongInputs['unsplit track'] = day.some((d) => d.unsplit > 180);
measured['antimeridian'] = day;

// 10 and 11. The captured frames.
checks['scene-order'] = shot.shuffled_matches_sequential && shot.frames === 24 && new Set(shot.hashes).size === 24;
const dotGaps: number[] = [];
for (const frame of [3, 9, 17]) {
  const { data, info } = await sharp(`output/frames/frame-${String(frame).padStart(4, '0')}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const el of elements) {
    const colour = [1, 3, 5].map((i) => parseInt(el.colour.slice(i, i + 2), 16));
    let [n, sx, sy] = [0, 0, 0];
    for (let y = MAP.y; y < info.height; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const at = (y * WIDTH + x) * 3;
        if (colour.every((c, k) => data[at + k] === c)) { n++; sx += x + 0.5; sy += y + 0.5; }
      }
    }
    const { epochMs: epoch, rows } = ref.scene[el.id]!;
    const now = epoch + (frame / shot.fps) * MS_PER_SECOND;
    const row = must(rows.find((r) => Math.abs(r.ms - now) < 1));
    const [x, y] = toPixel(row.geo.lon, row.geo.lat);
    dotGaps.push(n > 100 ? Math.hypot(sx / n - x, sy / n - y) : Infinity);
  }
}
checks['scene-dots'] = worst(dotGaps) <= 1;
measured['scene-dots px'] = dotGaps;

// 12 and the traps: what the package answers when the input is wrong.
const when = new Date('2019-12-09T20:42:09.072Z');
const good = must(propagate(twoline2satrec(iss.line1, iss.line2), when)).position;
const kmOff: Record<string, number> = {};
function answer(label: string, run: () => { satrec: SatRec; state: { position: EciVec3<number> } | null }): string {
  try {
    const { satrec, state } = run();
    if (!state) return `null, error ${satrec.error}`;
    const off = apart(state.position, good);
    if (Number.isNaN(off)) return `NaN position, error ${satrec.error}`;
    kmOff[label] = off;
    return `${off === 0 ? 'correct' : 'wrong'} position, error ${satrec.error}`;
  } catch {
    return 'throws';
  }
}
const badLines: Record<string, [string, string]> = {
  'checksum digit changed': [iss.line1, `${iss.line2.slice(0, 68)}9`],
  'mean motion 15.5 typed as 15.6': [iss.line1, iss.line2.replace('15.50', '15.60')],
  'line 2 indented by one space': [iss.line1, ` ${iss.line2}`],
  'both lines indented by two spaces': [`  ${iss.line1}`, `  ${iss.line2}`],
  'lines swapped': [iss.line2, iss.line1],
  'name line passed as line 1': ['ISS (ZARYA)', iss.line1],
  'line 2 from another satellite': [iss.line1, elements[1]!.line2],
  'line 2 cut short': [iss.line1, iss.line2.slice(0, 40)],
  'empty strings': ['', ''],
};
const malformed = Object.fromEntries(Object.entries(badLines).map(([label, [a, b]]) => [label, answer(label, () => {
  const satrec = twoline2satrec(a, b);
  return { satrec, state: propagate(satrec, when) };
})]));
const rejects = ([a, b]: [string, string]): boolean => {
  try { loadTle(a, b); return false; } catch { return true; }
};
checks['guard'] = Object.values(badLines).every(rejects) && elements.every((el) => !rejects([el.line1, el.line2]));

const byTime = (label: string, ...args: unknown[]): string => answer(label, () => {
  const satrec = twoline2satrec(iss.line1, iss.line2);
  return { satrec, state: (propagate as (s: SatRec, ...a: unknown[]) => ReturnType<typeof propagate>)(satrec, ...args) };
});
const badTimes = {
  'invalid Date': byTime('invalid Date', new Date('nope')),
  'milliseconds instead of a Date': byTime('milliseconds instead of a Date', when.getTime()),
  'number fields, month 12 for December': byTime('number fields, month 12 for December', 2019, 12, 9, 20, 42, 9, 72),
  'number fields, month 11 for December': byTime('number fields, month 11 for December', 2019, 11, 9, 20, 42, 9, 72),
  'OMM epoch ending +00:00': answer('OMM epoch ending +00:00', () => {
    const satrec = json2satrec({ ...ref.scene['iss']!.omm, EPOCH: '2019-12-09T16:38:29.363423+00:00' });
    return { satrec, state: propagate(satrec, when) };
  }),
};
const inZone = (TZ: string): number => Number(execFileSync('pnpm', ['-s', 'exec', 'tsx', 'zone.ts'], { env: { ...process.env, TZ } }));
const zoneHours = (inZone('America/Los_Angeles') - inZone('UTC')) / 3_600_000;

// Decay and age.
const outcome = (satrec: SatRec, date: Date, communityDecayCheckEnabled: boolean): { text: string; height?: number } => {
  const state = propagate(satrec, date, { communityDecayCheckEnabled });
  if (!state) return { text: `null, error ${satrec.error}` };
  const { height } = eciToGeodetic(state.position, gstime(date));
  return { text: `position, error ${satrec.error}`, height };
};
const setFor = (satnum: string): SatRec => {
  const set = must(ref.verification.find((s) => s.line1.slice(2, 7) === satnum));
  return twoline2satrec(set.line1, set.line2);
};
const ages = Object.fromEntries([1, 10, 20, 40].map((years) => {
  const date = new Date(Date.UTC(2019 + years, 11, 9));
  return [`${years} years`, outcome(twoline2satrec(iss.line1, iss.line2), date, false)];
}));
const late = (satrec: SatRec, minutes: number, check: boolean): { text: string; height?: number } => outcome(satrec, new Date(epochMs(satrec) + minutes * 60_000), check);
const decayOf = (satnum: string, minutes: number[]) =>
  Object.fromEntries(minutes.map((m) => [`${m} min`, { plain: late(setFor(satnum), m, false), withCheck: late(setFor(satnum), m, true) }]));
// 28872 was sub-orbital and lost within the hour; 29141 lasted about seven hours.
const decay = { '28872': decayOf('28872', [30, 60, 600, 14_400]), '29141': decayOf('29141', [400, 440, 2_000, 14_400]) };

const older = twoline2satrec(iss.line1, iss.line2);
const ageDays = ref.laterIss.jd - older.jdsatepoch;
const drift = gap(must(sgp4(older, ageDays * 1440)).position, ref.laterIss.r);
measured['traps'] = { kmOff, zoneHours, ages, decay, issDrift: { ageDays, km: drift, secondsAlongTrack: drift / Math.hypot(...ref.laterIss.v) } };

const facts = {
  checks: Object.fromEntries(Object.entries(checks).map(([k, ok]) => [k, ok ? 'pass' : 'fail'])),
  wrongInputsCaught: wrongInputs,
  verificationSatellites: { total: ref.verification.length, deepSpace: ref.verification.filter((s) => s.deep).length, resonant, publishedRows: near.length + deep.length, publishedRowsThatAreErrors: staleRows, errorCodesSeen: codes },
  antimeridianBreaksInADay: Object.fromEntries(day.map((d) => [d.id, d.breaks])),
  malformedElements: malformed,
  badTimes,
  unzonedDateStringShiftsInLosAngelesByHours: zoneHours,
  issElementsAfter: Object.fromEntries(Object.entries(ages).map(([k, v]) => [k, v.text])),
  decayedSatellites: Object.fromEntries(Object.entries(decay).map(([satnum, times]) => [satnum,
    Object.fromEntries(Object.entries(times).map(([k, v]) => [k, { plain: v.plain.text, communityDecayCheck: v.withCheck.text }]))])),
  bundle: readJson('output/bundle.json'),
};
writeFileSync('output/facts.json', `${JSON.stringify(facts, null, 2)}\n`);
writeFileSync('output/measured.json', `${JSON.stringify(measured, null, 2)}\n`);
for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? 'pass' : 'KNOWN FAIL'} ${name}`);
if (Object.values(wrongInputs).includes(false)) throw new Error('a wrong input was not caught');

// Contact sheet: five moments, and the wrong input.
const cell = { width: 960, height: 540 };
const tiles = [...[1, 6, 12, 18, 23].map((f) => `output/frames/frame-${String(f).padStart(4, '0')}.png`), 'output/unsplit.png'];
const images = await Promise.all(tiles.map((t) => sharp(t).resize(cell).toBuffer()));
await sharp({ create: { width: cell.width * 2 + 10, height: cell.height * 3 + 20, channels: 3, background: '#ffffff' } })
  .composite(images.map((input, i) => ({ input, left: (i % 2) * (cell.width + 10), top: Math.floor(i / 2) * (cell.height + 10) })))
  .png()
  .toFile('output/contact.png');
