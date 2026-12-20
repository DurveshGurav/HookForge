import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  validateVideoSpecs,
  checkLoudness,
  thumbnailStats,
  scoreThumbnailStats,
  analyzeUploadMedia,
} from '../src/media/specs.js';
import { detectFfmpeg } from '../src/media/ffmpeg.js';
import { PLATFORMS } from '../src/core/platforms.js';

const caps = await detectFfmpeg();
const skipNoFfmpeg = !caps.ffmpeg;
const skipNoProbe = !caps.ffmpeg || !caps.ffprobe;

const checkByKey = (result, key) => result.checks.find((c) => c.key === key);
const flagCodes = (result) => result.flags.map((f) => f.code);

const IDEAL_PROBE = {
  durationSeconds: 35,
  width: 1080,
  height: 1920,
  fps: 30,
  hasAudio: true,
  hasVideo: true,
  videoCodec: 'h264',
  audioCodec: 'aac',
};

// ---------------------------------------------------------------------------
// validateVideoSpecs (pure)
// ---------------------------------------------------------------------------

test('validateVideoSpecs: ideal 1080x1920 30fps 35s with audio passes with high score', () => {
  const result = validateVideoSpecs(IDEAL_PROBE, 'both', { fileSizeBytes: 12_000_000 });
  assert.equal(result.platform, 'both');
  assert.equal(result.status, 'pass', JSON.stringify(result, null, 2));
  assert.ok(result.score >= 90, `score ${result.score}`);
  for (const key of ['aspect-ratio', 'resolution', 'fps', 'duration', 'audio']) {
    assert.equal(checkByKey(result, key).status, 'pass', key);
  }
  assert.ok(!result.flags.some((f) => f.severity !== 'info'), JSON.stringify(result.flags));

  // Same probe passes for each platform individually (aliases included).
  for (const platform of ['youtube-shorts', 'instagram-reels', 'shorts', 'reels']) {
    const single = validateVideoSpecs(IDEAL_PROBE, platform);
    assert.equal(single.status, 'pass', platform);
    assert.ok(single.score >= 90, platform);
  }
});

test('validateVideoSpecs: horizontal 1920x1080 fails aspect and overall status', () => {
  const result = validateVideoSpecs({ ...IDEAL_PROBE, width: 1920, height: 1080 });
  assert.equal(checkByKey(result, 'aspect-ratio').status, 'fail');
  assert.equal(result.status, 'fail');
  assert.ok(result.score < 50, `score ${result.score}`);
  assert.ok(flagCodes(result).includes('aspect-not-vertical'));

  // Square is also a fail for Shorts/Reels.
  const square = validateVideoSpecs({ ...IDEAL_PROBE, width: 1080, height: 1080 });
  assert.equal(checkByKey(square, 'aspect-ratio').status, 'fail');
  assert.equal(square.status, 'fail');
});

test('validateVideoSpecs: vertical-but-not-9:16, low res, no audio, odd fps all warn', () => {
  const result = validateVideoSpecs({
    durationSeconds: 35,
    width: 540,
    height: 675, // 4:5 vertical
    fps: 15,
    hasAudio: false,
    hasVideo: true,
  });
  assert.equal(checkByKey(result, 'aspect-ratio').status, 'warn');
  assert.ok(flagCodes(result).includes('aspect-not-9-16'));
  assert.equal(checkByKey(result, 'resolution').status, 'warn');
  assert.equal(checkByKey(result, 'fps').status, 'warn');
  assert.equal(checkByKey(result, 'audio').status, 'warn');
  assert.ok(flagCodes(result).includes('no-audio'));
  assert.equal(result.status, 'warn');
  assert.ok(result.score < 90, `score ${result.score}`);

  // 720x1280 is usable HD but below the 1080x1920 recommendation.
  const hd = validateVideoSpecs({ ...IDEAL_PROBE, width: 720, height: 1280 });
  assert.equal(checkByKey(hd, 'aspect-ratio').status, 'pass');
  assert.equal(checkByKey(hd, 'resolution').status, 'warn');
});

test('validateVideoSpecs: over-max duration fails for both and single platform', () => {
  const stricterMax = Math.min(
    PLATFORMS['youtube-shorts'].durationGuidance.maxSeconds,
    PLATFORMS['instagram-reels'].durationGuidance.maxSeconds,
  );
  const over = { ...IDEAL_PROBE, durationSeconds: stricterMax + 120 };
  const both = validateVideoSpecs(over, 'both');
  assert.equal(checkByKey(both, 'duration').status, 'fail');
  assert.equal(both.status, 'fail');
  assert.ok(flagCodes(both).includes('duration-over-max'));

  const shortsMax = PLATFORMS['youtube-shorts'].durationGuidance.maxSeconds;
  const single = validateVideoSpecs(
    { ...IDEAL_PROBE, durationSeconds: shortsMax + 1 },
    'youtube-shorts',
  );
  assert.equal(single.platform, 'youtube-shorts');
  assert.equal(checkByKey(single, 'duration').status, 'fail');
  assert.equal(single.status, 'fail');
});

test('validateVideoSpecs: missing/null fields warn as unknown and never crash', () => {
  for (const probe of [{}, null, undefined, { width: null, height: null, fps: null, durationSeconds: null }]) {
    const result = validateVideoSpecs(probe);
    assert.equal(result.status, 'warn', JSON.stringify(probe));
    assert.ok(result.score < 100 && result.score >= 0);
    for (const check of result.checks) {
      assert.match(check.detail, /unknown/i, `${check.key}: ${check.detail}`);
      assert.ok(check.fix.length > 0, check.key);
    }
  }
  // Unknown platform falls back to 'both' with a warning flag, no throw.
  const fallback = validateVideoSpecs(IDEAL_PROBE, 'tiktok');
  assert.equal(fallback.platform, 'both');
  assert.ok(flagCodes(fallback).includes('unknown-platform'));
});

// ---------------------------------------------------------------------------
// scoreThumbnailStats (pure)
// ---------------------------------------------------------------------------

test('scoreThumbnailStats: dark, flat, dull thumbnail is flagged', () => {
  const result = scoreThumbnailStats({ brightness: 30, contrast: 10, saturation: 5 });
  assert.equal(result.status, 'warn');
  assert.ok(result.score < 60, `score ${result.score}`);
  const codes = flagCodes(result);
  assert.ok(codes.includes('thumbnail-too-dark'), codes.join(','));
  assert.ok(codes.includes('thumbnail-low-contrast'), codes.join(','));
  assert.ok(codes.includes('thumbnail-low-saturation'), codes.join(','));

  const blown = scoreThumbnailStats({ brightness: 235, contrast: 120, saturation: 60 });
  assert.equal(blown.status, 'warn');
  assert.ok(flagCodes(blown).includes('thumbnail-blown-out'));
});

test('scoreThumbnailStats: good stats pass; missing stats never crash', () => {
  const good = scoreThumbnailStats({ brightness: 140, contrast: 120, saturation: 60 });
  assert.equal(good.status, 'pass');
  assert.ok(good.score >= 90, `score ${good.score}`);
  assert.ok(!good.flags.some((f) => f.severity === 'warn'));

  // Aliases used by thumbnailStats are accepted.
  const aliased = scoreThumbnailStats({ brightness: 140, contrastApprox: 120, saturationApprox: 60 });
  assert.equal(aliased.status, 'pass');

  for (const stats of [{}, null, undefined]) {
    const result = scoreThumbnailStats(stats);
    assert.equal(result.status, 'warn');
    assert.ok(Number.isFinite(result.score));
  }
});

// ---------------------------------------------------------------------------
// ffmpeg-backed checks on synthetic media
// ---------------------------------------------------------------------------

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'hookforge-upload-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/**
 * 2s 360x640 (9:16) violet video with a 440Hz sine tone.
 * The sine source is quiet by default: volume=2 lands mean ≈ -15 dB,
 * volume=0.01 lands mean ≈ -61 dB (verified against ffmpeg volumedetect).
 */
function makeVideo(dir, name, { volume = 2, audio = true } = {}) {
  const video = join(dir, name);
  const args = [
    '-y',
    '-f', 'lavfi', '-i', 'color=c=0x6d28d9:s=360x640:r=30:d=2',
  ];
  if (audio) args.push('-f', 'lavfi', '-i', 'sine=frequency=440:duration=2');
  args.push('-t', '2', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p');
  if (audio) args.push('-af', `volume=${volume}`, '-c:a', 'aac', '-shortest');
  args.push(video);
  execFileSync('ffmpeg', args, { stdio: 'pipe' });
  return video;
}

test('checkLoudness: moderate tone is not flagged quiet or clipping', { skip: skipNoFfmpeg }, async (t) => {
  const video = makeVideo(tempDir(t), 'normal.mp4', { volume: 2 });
  const result = await checkLoudness(video);
  assert.equal(result.available, true, JSON.stringify(result));
  assert.equal(result.hasAudio, true);
  assert.ok(result.meanVolumeDb > -20 && result.meanVolumeDb < -10,
    `mean ${result.meanVolumeDb} dB`);
  assert.ok(result.maxVolumeDb > -12 && result.maxVolumeDb < -0.5,
    `max ${result.maxVolumeDb} dB`);
  const codes = flagCodes(result);
  assert.ok(!codes.includes('audio-too-quiet'), codes.join(','));
  assert.ok(!codes.includes('audio-clipping-risk'), codes.join(','));
  assert.equal(result.status, 'pass', JSON.stringify(result));
  assert.match(result.guidance, /normalize/i);
});

test('checkLoudness: very quiet tone is flagged too quiet', { skip: skipNoFfmpeg }, async (t) => {
  const video = makeVideo(tempDir(t), 'quiet.mp4', { volume: 0.01 });
  const result = await checkLoudness(video);
  assert.equal(result.available, true, JSON.stringify(result));
  assert.equal(result.hasAudio, true);
  assert.ok(result.meanVolumeDb < -30, `mean ${result.meanVolumeDb} dB`);
  assert.ok(flagCodes(result).includes('audio-too-quiet'), flagCodes(result).join(','));
  assert.equal(result.status, 'warn');
  assert.ok(result.score < 70, `score ${result.score}`);
});

test('checkLoudness: silent (no audio stream) video warns with no-audio flag', { skip: skipNoProbe }, async (t) => {
  const video = makeVideo(tempDir(t), 'silent.mp4', { audio: false });
  const result = await checkLoudness(video);
  assert.equal(result.available, false);
  assert.equal(result.hasAudio, false);
  assert.equal(result.status, 'warn');
  assert.equal(result.meanVolumeDb, null);
  assert.ok(flagCodes(result).includes('no-audio'));
});

test('checkLoudness/thumbnailStats/analyzeUploadMedia throw clearly on missing file', async () => {
  const missing = join(tmpdir(), 'hookforge-definitely-missing-12345.mp4');
  await assert.rejects(() => checkLoudness(missing), /not found/i);
  await assert.rejects(() => thumbnailStats(missing), /not found/i);
  await assert.rejects(() => analyzeUploadMedia(missing), /not found/i);
});

test('thumbnailStats: bright colorful PNG returns measured numbers', { skip: skipNoFfmpeg }, async (t) => {
  const dir = tempDir(t);
  const image = join(dir, 'thumb.png');
  // Bright multi-color gradient: real contrast/saturation, unlike a solid fill.
  execFileSync('ffmpeg', [
    '-y',
    '-f', 'lavfi',
    '-i', 'gradients=s=540x960:c0=0xffcc00:c1=0x6d28d9:c2=0x00c2ff:c3=0xff0066:x0=0:y0=0:x1=540:y1=960:d=1',
    '-frames:v', '1', image,
  ], { stdio: 'pipe' });

  const result = await thumbnailStats(image);
  assert.equal(result.available, true, JSON.stringify(result));
  assert.equal(typeof result.brightness, 'number');
  assert.ok(result.brightness > 40 && result.brightness < 220, `brightness ${result.brightness}`);
  assert.equal(typeof result.contrastApprox, 'number');
  assert.ok(result.contrastApprox > 30, `contrast ${result.contrastApprox}`);
  assert.equal(typeof result.saturationApprox, 'number');
  assert.ok(result.saturationApprox > 20, `saturation ${result.saturationApprox}`);
  assert.equal(typeof result.score, 'number');
  assert.match(result.guidance, /no OCR/i);
});

test('thumbnailStats: near-black solid PNG is flagged too dark and flat', { skip: skipNoFfmpeg }, async (t) => {
  const dir = tempDir(t);
  const image = join(dir, 'dark.png');
  execFileSync('ffmpeg', [
    '-y', '-f', 'lavfi', '-i', 'color=c=0x0a0a12:s=540x960:d=1',
    '-frames:v', '1', image,
  ], { stdio: 'pipe' });

  const result = await thumbnailStats(image);
  assert.equal(result.available, true, JSON.stringify(result));
  assert.ok(result.brightness < 60, `brightness ${result.brightness}`);
  const codes = flagCodes(result);
  assert.ok(codes.includes('thumbnail-too-dark'), codes.join(','));
  assert.ok(codes.includes('thumbnail-low-contrast'), codes.join(','));
  assert.equal(result.status, 'warn');
});

test('analyzeUploadMedia: 9:16 synthetic video end to end', { skip: skipNoProbe }, async (t) => {
  const video = makeVideo(tempDir(t), 'upload.mp4', { volume: 2 });
  const result = await analyzeUploadMedia(video, { platform: 'both' });

  assert.ok(result.fileSizeBytes > 0);
  assert.ok(Array.isArray(result.warnings));
  assert.equal(result.probe.width, 360);
  assert.equal(result.probe.height, 640);
  assert.equal(result.probe.hasAudio, true);

  assert.equal(result.specs.platform, 'both');
  // 360x640 is exactly 9:16 but low resolution and only 2s long.
  assert.equal(checkByKey(result.specs, 'aspect-ratio').status, 'pass');
  assert.equal(checkByKey(result.specs, 'resolution').status, 'warn');
  assert.equal(checkByKey(result.specs, 'file-size').status, 'info');
  assert.equal(result.specs.status, 'warn');

  assert.equal(result.loudness.available, true);
  assert.equal(result.loudness.hasAudio, true);
  assert.ok(result.loudness.meanVolumeDb > -20 && result.loudness.meanVolumeDb < -10,
    `mean ${result.loudness.meanVolumeDb} dB`);
});
