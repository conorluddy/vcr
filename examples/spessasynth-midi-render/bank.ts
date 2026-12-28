/** Writes a two-preset SoundFont 2 file by hand, without the tool under test. */

export const BANK_RATE = 44_000;
export const ROOT_KEY = 69;
const CYCLE = 100; // 44 000 / 100 = 440 Hz, which is key 69 exactly
const CYCLES = 44;

function chunk(id: string, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.write(id, 0, "latin1");
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat(body.length % 2 ? [head, body, Buffer.alloc(1)] : [head, body]);
}

function name(text: string): Buffer {
  const out = Buffer.alloc(20);
  out.write(text, 0, 19, "latin1");
  return out;
}

function words(...values: number[]): Buffer {
  const out = Buffer.alloc(values.length * 2);
  values.forEach((v, i) => out.writeUInt16LE(v & 0xffff, i * 2));
  return out;
}

function dwords(...values: number[]): Buffer {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => out.writeUInt32LE(v, i * 4));
  return out;
}

function wave(harmonics: Array<[number, number]>): Buffer {
  const length = CYCLE * CYCLES;
  const out = Buffer.alloc((length + 46) * 2); // the spec asks for 46 zero points after each sample
  for (let i = 0; i < length; i++) {
    let v = 0;
    for (const [h, a] of harmonics) v += a * Math.sin((2 * Math.PI * h * i) / CYCLE);
    out.writeInt16LE(Math.round(v * 32_767), i * 2);
  }
  return out;
}

export function buildBank(): Buffer {
  const waves = [wave([[1, 0.5], [2, 0.25]]), wave([[1, 0.5], [3, 0.25]])];
  const points = CYCLE * CYCLES + 46;
  const names = ["Harmonics 1+2", "Harmonics 1+3"];
  const release = Math.round(1200 * Math.log2(0.2)); // 0.2 s in timecents

  const phdr = [...names.map((n, i) => Buffer.concat([name(n), words(i, 0, i), dwords(0, 0, 0)])),
    Buffer.concat([name("EOP"), words(0, 0, 2), dwords(0, 0, 0)])];
  const inst = [...names.map((n, i) => Buffer.concat([name(n), words(i)])), Buffer.concat([name("EOI"), words(2)])];
  const shdr = [...names.map((n, i) => {
    const start = i * points;
    return Buffer.concat([
      name(n),
      dwords(start, start + CYCLE * CYCLES, start + CYCLE, start + CYCLE * (CYCLES - 1), BANK_RATE),
      Buffer.from([ROOT_KEY, 0]),
      words(0, 1),
    ]);
  }), Buffer.concat([name("EOS"), Buffer.alloc(26)])];

  return chunk("RIFF", Buffer.from("sfbk"),
    chunk("LIST", Buffer.from("INFO"),
      chunk("ifil", words(2, 1)), chunk("isng", Buffer.from("EMU8000\0")), chunk("INAM", Buffer.from("VCR fixture\0"))),
    chunk("LIST", Buffer.from("sdta"), chunk("smpl", ...waves)),
    chunk("LIST", Buffer.from("pdta"),
      chunk("phdr", ...phdr),
      chunk("pbag", words(0, 0, 1, 0, 2, 0)),
      chunk("pmod", Buffer.alloc(10)),
      chunk("pgen", words(41, 0, 41, 1, 0, 0)), // 41 = instrument
      chunk("inst", ...inst),
      chunk("ibag", words(0, 0, 3, 0, 6, 0)),
      chunk("imod", Buffer.alloc(10)),
      // 38 = releaseVolEnv, 54 = sampleModes (loop), 53 = sampleID
      chunk("igen", words(38, release, 54, 1, 53, 0, 38, release, 54, 1, 53, 1, 0, 0)),
      chunk("shdr", ...shdr)));
}
