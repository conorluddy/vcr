// Lays the words out in Node with both backends and writes the positions. Run twice to compare processes.
import { writeFileSync } from "node:fs";
import { BACKENDS, type Backend } from "./backends.js";
import { WORDS, level, makeCloud, plain, seeded, turned, type Position } from "./layout.js";

export interface Build {
  layouts: Array<{ backend: Backend; angle: "level" | "turned"; seed: number; placed: Position[]; dropped: number }>;
  clockReads: number;
}

let clockReads = 0;
const count = <T>(value: T): (() => T) => () => { clockReads++; return value; };
const real = { now: Date.now, performance: performance.now, timeout: globalThis.setTimeout, immediate: globalThis.setImmediate };
Date.now = count(0);
performance.now = count(0);
globalThis.setTimeout = (() => { clockReads++; throw new Error("timer set during layout"); }) as unknown as typeof setTimeout;
globalThis.setImmediate = (() => { clockReads++; throw new Error("timer set during layout"); }) as unknown as typeof setImmediate;

const layouts: Build["layouts"] = [];
for (const backend of ["napi", "skia"] as const) {
  for (const [angle, rotate] of [["level", level], ["turned", turned]] as const) {
    for (const seed of [1, 2, 3, 4, 5]) {
      const cloud = makeCloud(WORDS, { canvas: BACKENDS[backend], random: seeded(seed), rotate });
      layouts.push({ backend, angle, seed, placed: plain(cloud.placed), dropped: cloud.dropped.length });
    }
  }
}
Date.now = real.now;
performance.now = real.performance;
globalThis.setTimeout = real.timeout;
globalThis.setImmediate = real.immediate;
writeFileSync(process.argv[2]!, JSON.stringify({ layouts, clockReads } satisfies Build));
