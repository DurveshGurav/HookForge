import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli/index.js', import.meta.url));
const run = (args, opts = {}) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', ...opts });

test('CLI --help and --version', () => {
  const help = run(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /analyze/);
  assert.match(help.stdout, /batch/);
  const version = run(['--version']);
  assert.equal(version.status, 0);
  assert.match(version.stdout, /hookforge \d+\.\d+\.\d+/);
});

test('CLI analyze raw text as JSON is parseable and schema-shaped', () => {
  const r = run(['analyze', "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week", '--format', 'json']);
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.schemaVersion, '1.0.0');
  assert.ok(report.overallScore >= 70);
  assert.ok(report.subScores && report.mechanism && Array.isArray(report.rewrites));
});

test('CLI analyze script file as markdown', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hookforge-cli-'));
  const file = join(dir, 'hook.txt');
  writeFileSync(file, "Hey guys welcome back to my channel, in today's video we are going to talk about some stuff");
  const r = run(['analyze', file, '--preset', 'whiteboard-stickman', '--format', 'md']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /HookForge|Overall/i);
  assert.match(r.stdout, /█|░/);
});

test('CLI batch writes sorted CSV', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hookforge-batch-'));
  writeFileSync(join(dir, 'strong.txt'), "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week");
  writeFileSync(join(dir, 'weak.txt'), "Hey guys welcome back, in today's video we talk about stuff and things");
  const csv = join(dir, 'comparison.csv');
  const r = run(['batch', dir, '--csv', csv]);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(csv));
  const lines = readFileSync(csv, 'utf8').trim().split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /file,overallScore/);
  assert.match(lines[1], /strong\.txt/); // sorted desc
});

test('CLI presets and fixtures listings', () => {
  const presets = run(['presets']);
  assert.equal(presets.status, 0);
  assert.match(presets.stdout, /whiteboard-stickman/);
  const fixtures = run(['fixtures']);
  assert.equal(fixtures.status, 0);
  assert.match(fixtures.stdout, /strong/i);
});

test('CLI user errors exit 2 without stack trace', () => {
  const bad = run(['analyze', 'some hook text here for testing', '--preset', 'nope']);
  assert.equal(bad.status, 2);
  assert.ok(!/at .*\.js:\d+/.test(bad.stderr), bad.stderr);
  const missing = run(['analyze', '/nonexistent/definitely-missing.mp4']);
  assert.equal(missing.status, 2);
});
