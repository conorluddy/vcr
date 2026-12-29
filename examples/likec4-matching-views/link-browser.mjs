// Usage: node link-browser.mjs <dir>. Then run likec4 with PLAYWRIGHT_BROWSERS_PATH=<dir>.
import { existsSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const own = createRequire(import.meta.url);
const theirs = createRequire(realpathSync(own.resolve('likec4')));
const core = (require) => dirname(createRequire(require.resolve('playwright/package.json')).resolve('playwright-core/package.json'));
const builds = (require) => Object.fromEntries(JSON.parse(readFileSync(join(core(require), 'browsers.json'), 'utf8')).browsers.map((b) => [b.name, b.revision]));
const full = own('playwright').chromium.executablePath();
const root = full.slice(0, full.lastIndexOf('/chromium-'));
const [have, want] = [builds(own), builds(theirs)];
let linked = 0;
for (const name of ['chromium', 'chromium-headless-shell', 'ffmpeg']) {
  const folder = name.replaceAll('-', '_');
  const from = join(root, `${folder}-${have[name]}`);
  if (!existsSync(from)) continue;
  symlinkSync(realpathSync(from), join(resolve(process.argv[2]), `${folder}-${want[name]}`));
  linked += 1;
}
if (linked === 0) { console.error(`no browser found under ${root}`); process.exit(1); }
