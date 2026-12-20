// HookForge build: zero-dependency validation + web bundle copy.
// Fails loudly if any required artifact is missing or unparseable.
import { readFileSync, existsSync, mkdirSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const required = [
  'package.json', 'README.md', 'LICENSE',
  'src/core/index.js', 'src/core/analyze.js', 'src/core/safezone.js', 'src/core/presets.js',
  'src/media/ffmpeg.js', 'src/media/specs.js', 'src/llm/byok.js',
  'src/cli/index.js', 'src/cli/format.js',
  'src/core/platforms.js', 'src/core/title.js', 'src/core/caption.js',
  'src/core/hashtags.js', 'src/core/pack.js', 'src/core/subtitles.js',
  'src/core/checklist.js', 'src/core/planner.js',
  'schemas/hook-report.schema.json', 'fixtures/hooks.json', 'web/index.html',
  'assets/banner.svg', 'assets/dashboard.svg',
];
let failed = false;
for (const f of required) {
  if (!existsSync(join(root, f))) { console.error(`✗ missing ${f}`); failed = true; }
}
if (failed) process.exit(1);

// JSON artifacts must parse
for (const f of ['package.json', 'schemas/hook-report.schema.json', 'fixtures/hooks.json']) {
  JSON.parse(readFileSync(join(root, f), 'utf8'));
  console.log(`✓ valid JSON: ${f}`);
}
// Fixtures sanity
const fixtures = JSON.parse(readFileSync(join(root, 'fixtures/hooks.json'), 'utf8'));
const hooks = fixtures.hooks || fixtures;
if (!Array.isArray(hooks) || hooks.length < 12) { console.error('✗ fixtures need 12+ hooks'); process.exit(1); }
console.log(`✓ fixtures: ${hooks.length} annotated hooks`);

// Syntax-check every source file
function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : (n.endsWith('.js') ? [p] : []);
  });
}
const sources = [...walk(join(root, 'src')), ...walk(join(root, 'scripts'))];
for (const f of sources) execFileSync(process.execPath, ['--check', f]);
console.log(`✓ syntax OK: ${sources.length} JS files`);

// Web inspector must be self-contained (offline / file:// / GitHub Pages)
const web = readFileSync(join(root, 'web/index.html'), 'utf8');
const external = web.match(/(?:src|href)\s*=\s*["']https?:\/\/[^"']+/gi) || [];
if (external.length) { console.error('✗ web/index.html has external refs:', external); process.exit(1); }
console.log(`✓ web inspector self-contained (${(web.length / 1024).toFixed(1)} KB, 0 external refs)`);

mkdirSync(join(root, 'dist-web'), { recursive: true });
copyFileSync(join(root, 'web/index.html'), join(root, 'dist-web/index.html'));
console.log('✓ dist-web/index.html written (GitHub Pages ready)');
console.log('Build passed.');
