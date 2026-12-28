import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { captureFrames, openScenePage } from '@vcr/capture';
import { HEIGHT, WIDTH } from './map.js';

const scene = { sceneFile: resolve('scene.html'), width: WIDTH, height: HEIGHT };
const report = await captureFrames({ ...scene, fps: 3, outputDirectory: resolve('output/frames'), verifyDeterminism: true });
const open = await openScenePage(scene);
const chromium = open.page.context().browser()?.version();
await open.page.evaluate('window.__unsplit = true; window.__scene.seek(5);');
await open.page.screenshot({ path: 'output/unsplit.png' });
await open.close();
writeFileSync('output/capture.json', `${JSON.stringify({ chromium, ...report }, null, 2)}\n`);
