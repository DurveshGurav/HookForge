import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectFfmpeg, probeVideo, extractFrames, makeContactSheet, detectOpeningSilence, analyzeVideo } from '../src/media/ffmpeg.js';

const caps = await detectFfmpeg();
const skip = !caps.ffmpeg || !caps.ffprobe;

function makeSyntheticVideo(dir) {
  const video = join(dir, 'synthetic.mp4');
  // 4s vertical violet video; tone starts after 1s of silence.
  execFileSync('ffmpeg', [
    '-y',
    '-f', 'lavfi', '-i', 'color=c=0x6d28d9:s=360x640:r=30:d=4',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3',
    '-filter_complex', '[1:a]adelay=1000:all=1[a]',
    '-map', '0:v', '-map', '[a]',
    '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
    video,
  ], { stdio: 'pipe' });
  return video;
}

test('detectFfmpeg reports versions and install hint', () => {
  assert.equal(typeof caps.ffmpeg, 'boolean');
  assert.match(caps.installHint, /ffmpeg/i);
  if (caps.ffmpeg) assert.ok(caps.ffmpegVersion);
});

test('media pipeline on synthetic video', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hookforge-media-'));
  const video = makeSyntheticVideo(dir);

  const probe = await probeVideo(video);
  assert.ok(probe.durationSeconds > 3 && probe.durationSeconds < 5, JSON.stringify(probe));
  assert.equal(probe.width, 360);
  assert.equal(probe.height, 640);
  assert.equal(probe.hasAudio, true);

  const frames = await extractFrames(video, join(dir, 'frames'));
  assert.ok(frames.length >= 4, JSON.stringify(frames));
  for (const f of frames) assert.ok(existsSync(f.path) && statSync(f.path).size > 0);

  const sheet = await makeContactSheet(video, join(dir, 'contact-sheet.png'));
  assert.ok(existsSync(sheet.path) && statSync(sheet.path).size > 1000);

  const silence = await detectOpeningSilence(video);
  assert.equal(silence.hasAudio, true);
  assert.ok(silence.firstSoundAt !== null && silence.firstSoundAt > 0.5 && silence.firstSoundAt < 1.6,
    JSON.stringify(silence));
});

test('analyzeVideo integrates and never crashes on missing file handling', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hookforge-media2-'));
  const video = makeSyntheticVideo(dir);
  const out = await analyzeVideo(video, { outDir: join(dir, 'report'), frames: true });
  assert.equal(out.available, true);
  assert.ok(out.frames.length >= 4);
  assert.ok(out.contactSheet && existsSync(out.contactSheet.path));
  assert.ok(Array.isArray(out.sceneCuts));
  assert.ok(Array.isArray(out.warnings));
});
