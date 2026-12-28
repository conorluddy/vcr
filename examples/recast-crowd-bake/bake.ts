// Bake the crowd once and write it. run.sh calls this in two separate processes.
import { writeFileSync } from 'node:fs';
import { AGENTS, bake, buildNavMesh, FPS } from './crowd.js';
import { BOXES } from './geometry.js';

const file = process.argv[2];
if (!file) throw new Error('usage: bake.ts <output.json>');
const { frames } = bake(buildNavMesh(BOXES), AGENTS);
writeFileSync(file, JSON.stringify({ fps: FPS, frames }));
