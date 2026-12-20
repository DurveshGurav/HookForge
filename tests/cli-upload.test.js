// CLI smoke tests for v1.1 upload toolkit commands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const CLI = fileURLToPath(new URL('../src/cli/index.js', import.meta.url));

async function cli(args) {
  try {
    const { stdout, stderr } = await run(process.execPath, [CLI, ...args]);
    return { code: 0, stdout, stderr };
  } catch (err) {
    return { code: err.code ?? 1, stdout: err.stdout || '', stderr: err.stderr || '' };
  }
}

test('pack command emits markdown + json with chosen title', async () => {
  const md = await cli(['pack', 'Stop doing this Roblox mistake', '--topic', 'Roblox mistakes', '--niche', 'gaming']);
  assert.equal(md.code, 0, md.stderr);
  assert.match(md.stdout, /Upload pack/);
  assert.match(md.stdout, /Title variants/);
  assert.match(md.stdout, /Instagram/);

  const json = await cli(['pack', 'Stop doing this Roblox mistake', '--topic', 'Roblox mistakes', '--niche', 'gaming', '--format', 'json']);
  assert.equal(json.code, 0, json.stderr);
  const pack = JSON.parse(json.stdout);
  assert.equal(pack.titles.length, 5);
  assert.ok(pack.chosenTitle);
  assert.ok(pack.youtube.tagsCharCount <= 500);
  assert.ok(pack.instagram.caption.length > 0);
});

test('pack without hook is exit 2, no stack trace', async () => {
  const r = await cli(['pack']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /Usage: hookforge pack/);
  assert.doesNotMatch(r.stderr, /\n\s+at\s/);
});

test('title command scores and generates variants', async () => {
  const weak = await cli(['title', 'my amazing video about stuff', '--format', 'json']);
  const strong = await cli(['title', '3 Roblox mistakes costing you 10,000 Robux', '--format', 'json']);
  assert.equal(weak.code, 0, weak.stderr);
  assert.ok(JSON.parse(strong.stdout).score > JSON.parse(weak.stdout).score);

  const variants = await cli(['title', '--from-hook', 'Stop doing this Roblox mistake', '--topic', 'Roblox mistakes', '--format', 'json']);
  assert.equal(variants.code, 0, variants.stderr);
  const list = JSON.parse(variants.stdout);
  assert.equal(list.length, 5);
  assert.ok(list[0].score >= list[4].score);
});

test('subtitles generate + check round trip via CLI', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'hf-cli-subs-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const script = path.join(dir, 'script.txt');
  await writeFile(script, 'Stop doing this Roblox mistake. It is costing you ten thousand Robux every single week. Fix these three settings today.');
  const out = path.join(dir, 'captions.srt');
  const gen = await cli(['subtitles', script, '--format', 'srt', '--out', out]);
  assert.equal(gen.code, 0, gen.stderr);
  const srt = await readFile(out, 'utf8');
  assert.match(srt, /00:00:00,000 -->/);
  const check = await cli(['subtitles', 'check', out]);
  assert.equal(check.code, 0, check.stderr);
  assert.match(check.stdout, /Subtitle Check/);

  const vtt = await cli(['subtitles', 'Hello world this is a test hook', '--format', 'vtt']);
  assert.equal(vtt.code, 0, vtt.stderr);
  assert.match(vtt.stdout, /^WEBVTT/);
});

test('plan command outputs windows with honest label', async () => {
  const r = await cli(['plan', '--niche', 'gaming', '--timezone', 'Asia/Kolkata']);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Asia\/Kolkata/);
  assert.match(r.stdout, /starting point|analytics/i);
});

test('upload-check on synthetic video reports readiness', async (t) => {
  const { detectFfmpeg } = await import('../src/media/ffmpeg.js');
  const ff = await detectFfmpeg();
  if (!ff.ffmpeg) { t.skip('ffmpeg not available'); return; }
  const dir = await mkdtemp(path.join(os.tmpdir(), 'hf-cli-upload-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const video = path.join(dir, 'clip.mp4');
  await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=purple:s=540x960:r=30:d=3',
    '-f', 'lavfi', '-i', 'sine=frequency=440:d=3', '-af', 'volume=0.02',
    '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', video]);
  const script = path.join(dir, 'hook.txt');
  await writeFile(script, 'Stop doing this Roblox mistake — it is costing you 10,000 Robux every week');
  const caption = path.join(dir, 'caption.txt');
  await writeFile(caption, 'Stop doing this Roblox mistake\n\nSubscribe for more\n\n#roblox #gaming #shorts');
  const r = await cli(['upload-check', video, '--script', script,
    '--title', '3 Roblox mistakes you can fix today', '--caption-file', caption]);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Upload Readiness: \d+%/);
  assert.doesNotMatch(r.stdout, /Title not checked/);
  assert.doesNotMatch(r.stdout, /Hashtags not checked/);
  assert.match(r.stdout, /Fix these first/);
  assert.match(r.stdout, /Loudness/);

  const missing = await cli(['upload-check', path.join(dir, 'nope.mp4')]);
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /not found/);
});
