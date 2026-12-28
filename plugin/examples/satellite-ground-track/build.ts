// Bundle the scene, and record what a plain browser bundle of the package does.
import { writeFileSync } from 'node:fs';
import { build, type BuildOptions } from 'esbuild';

const options: BuildOptions = { entryPoints: ['scene.ts'], bundle: true, platform: 'browser', format: 'esm', outfile: 'output/scene.js', logLevel: 'silent' };
const outcome = async (extra: BuildOptions): Promise<string> => {
  try {
    await build({ ...options, write: false, ...extra });
    return 'builds';
  } catch (error) {
    const texts = (error as { errors: { text: string }[] }).errors.map((e) => e.text);
    return [...new Set(texts)].sort().join('; ');
  }
};
const facts = {
  plain: await outcome({}),
  externalNodeModules: await outcome({ external: ['node:*'] }),
  externalNodeModulesAsIife: await outcome({ external: ['node:*'], format: 'iife' }),
};
await build({ ...options, external: ['node:*'] });
writeFileSync('output/bundle.json', `${JSON.stringify(facts, null, 2)}\n`);
