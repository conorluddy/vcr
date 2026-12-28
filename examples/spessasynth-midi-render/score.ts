/** The score, its hand-written MIDI bytes, and the times and pitches it should produce. */

export const PPQ = 480;
export const TEMPO_CHANGE_TICK = 2100;
const US_PER_BEAT = [500_000, 750_000] as const; // 120 BPM, then 80 BPM

export interface Note { id: string; tick: number; dur: number; ch: number; key: number; vel: number }
interface Event { tick: number; bytes: number[] }

export const NOTES: Note[] = [
  { id: "a3", tick: 480, dur: 360, ch: 0, key: 57, vel: 100 },
  { id: "c4", tick: 960, dur: 360, ch: 0, key: 60, vel: 100 },
  { id: "e4", tick: 1440, dur: 360, ch: 0, key: 64, vel: 100 },
  { id: "a4-over-tempo", tick: 1920, dur: 360, ch: 0, key: 69, vel: 100 },
  { id: "c5-off-grid", tick: 2403, dur: 357, ch: 0, key: 72, vel: 100 },
  { id: "v40", tick: 2880, dur: 360, ch: 0, key: 69, vel: 40 },
  { id: "v80", tick: 3360, dur: 360, ch: 0, key: 69, vel: 80 },
  { id: "v120", tick: 3840, dur: 360, ch: 0, key: 69, vel: 120 },
  { id: "left", tick: 4320, dur: 360, ch: 1, key: 69, vel: 100 },
  { id: "right", tick: 4800, dur: 360, ch: 2, key: 69, vel: 100 },
  { id: "bend", tick: 5280, dur: 800, ch: 3, key: 69, vel: 100 },
  { id: "program-1", tick: 6240, dur: 360, ch: 4, key: 69, vel: 100 },
  { id: "a2-last", tick: 6720, dur: 360, ch: 0, key: 45, vel: 100 },
];
export const BEND_TICK = 5680;
export const END_TICK = 7080;

/** Seconds at a tick, from the tempo map. `ignoreChange` is the deliberately wrong map. */
export function seconds(tick: number, ignoreChange = false): number {
  const first = ignoreChange ? tick : Math.min(tick, TEMPO_CHANGE_TICK);
  return (first * US_PER_BEAT[0] + (tick - first) * US_PER_BEAT[1]) / PPQ / 1e6;
}

export function hertz(key: number): number {
  return 440 * 2 ** ((key - 69) / 12);
}

function varint(value: number): number[] {
  const out = [value & 0x7f];
  for (let v = value >> 7; v > 0; v >>= 7) out.unshift((v & 0x7f) | 0x80);
  return out;
}

function track(events: Event[]): Buffer {
  const body: number[] = [];
  let at = 0;
  for (const e of [...events].sort((a, b) => a.tick - b.tick)) {
    body.push(...varint(e.tick - at), ...e.bytes);
    at = e.tick;
  }
  body.push(0, 0xff, 0x2f, 0);
  const head = Buffer.alloc(8);
  head.write("MTrk", 0, "latin1");
  head.writeUInt32BE(body.length, 4);
  return Buffer.concat([head, Buffer.from(body)]);
}

export function writeMidi(notes: Note[], control: Event[] = []): Buffer {
  const head = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, PPQ >> 8, PPQ & 0xff]);
  const tempo = (us: number): number[] => [0xff, 0x51, 3, us >> 16, (us >> 8) & 0xff, us & 0xff];
  const events = notes.flatMap((n): Event[] => [
    { tick: n.tick, bytes: [0x90 | n.ch, n.key, n.vel] },
    { tick: n.tick + n.dur, bytes: [0x80 | n.ch, n.key, 0] },
  ]);
  return Buffer.concat([
    head,
    track([{ tick: 0, bytes: tempo(US_PER_BEAT[0]) }, { tick: TEMPO_CHANGE_TICK, bytes: tempo(US_PER_BEAT[1]) }]),
    track([...control, ...events]),
  ]);
}

const CONTROL: Event[] = [
  { tick: 0, bytes: [0xb1, 10, 0] },
  { tick: 0, bytes: [0xb2, 10, 127] },
  { tick: 0, bytes: [0xc4, 1] },
  { tick: BEND_TICK, bytes: [0xe3, 0x7f, 0x7f] },
];

/** GS "part pan 0" (random pan) for channel 0, which is GS part block 1. */
function gsRandomPan(): Event {
  const data = [0x40, 0x11, 0x1c, 0x00];
  const checksum = (128 - (data.reduce((a, b) => a + b, 0) % 128)) % 128;
  const body = [0x41, 0x10, 0x42, 0x12, ...data, checksum, 0xf7];
  return { tick: 0, bytes: [0xf0, body.length, ...body] };
}

export const midi = {
  main: () => writeMidi(NOTES, CONTROL),
  /** e4 a semitone up, v80 20 ticks late. */
  wrong: () => writeMidi(NOTES.map((n) =>
    n.id === "e4" ? { ...n, key: n.key + 1 } : n.id === "v80" ? { ...n, tick: n.tick + 20 } : n), CONTROL),
  randomPan: () => writeMidi(NOTES.filter((n) => n.ch === 0), [gsRandomPan()]),
  /** Channel 0 asks for a program the bank does not have. */
  missingProgram: () => writeMidi(NOTES.slice(0, 3), [{ tick: 0, bytes: [0xc0, 40] }]),
  /** Eight full-velocity notes at once. */
  overload: () => writeMidi([45, 49, 52, 57, 61, 64, 69, 73].map((key, i) =>
    ({ id: `o${i}`, tick: 480, dur: 480, ch: 0, key, vel: 127 }))),
  /** The same single note, quiet and loud. */
  quiet: () => writeMidi([{ id: "q", tick: 480, dur: 480, ch: 0, key: 69, vel: 30 }]),
  loud: () => writeMidi([{ id: "l", tick: 480, dur: 480, ch: 0, key: 69, vel: 110 }]),
};
export type MidiName = keyof typeof midi;
