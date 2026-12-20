// HookForge pre-upload media checks: video specs, loudness, thumbnails.
// Zero runtime dependencies. All subprocess calls use execFile with
// argument arrays only (never a shell), so paths are never interpreted.
//
// Error policy (deliberate, mirrors ffmpeg.js where sensible):
//   - Missing / non-file input path  -> throw a clear Error. That is a
//     caller mistake, not a media-quality finding.
//   - ffmpeg itself missing          -> do NOT throw. checkLoudness and
//     thumbnailStats return { available: false, status: 'warn', ... }
//     with the install hint in flags/guidance, so a report can still be
//     produced on machines without ffmpeg.
//   - No audio stream                -> checkLoudness returns
//     { available: false, hasAudio: false, status: 'warn', flags: [no-audio] }.
//   - Corrupt/unreadable media where ffmpeg fails outright -> throw.
//   - analyzeUploadMedia never throws for partial failures (probe or
//     loudness failing); those land in `warnings`. It still throws for a
//     missing input file.
//
// Shapes:
//   check: { key, label, status: 'pass'|'info'|'warn'|'fail', detail, fix }
//          (`fix` is '' when no action is needed)
//   flag:  { code, severity: 'info'|'warn'|'critical', message, fix }
//          (severity vocabulary matches src/core/analyze.js)
//   Overall status is 'pass'|'warn'|'fail'; 'info' checks/flags never
//   downgrade it. Scores are integers 0-100, capped at 89 when anything
//   warns and 49 when anything fails, so a failing upload never reads
//   as a passing score. Loudness/thumbnail score is null when the
//   measurement could not be made (unavailable / no audio).

import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { detectFfmpeg, probeVideo, INSTALL_HINT } from './ffmpeg.js';
import { PLATFORMS, getPlatform } from '../core/platforms.js';

export const LOUDNESS_GUIDANCE =
  'Rough guidance only: aim for a mean volume around -18 to -14 dB with ' +
  'peaks around -3 to -1 dB. Platforms normalize loudness on playback, so ' +
  'the important things are avoiding clipping and avoiding audio that is ' +
  'far quieter than everything else in the feed.';

export const THUMBNAIL_GUIDANCE =
  'Cover frames/thumbnails compete at small size: bright, high-contrast, ' +
  'saturated images with one clear subject tend to read better in a feed. ' +
  'This checks pixels only (brightness/contrast/saturation) — it does not ' +
  'read text (no OCR) or detect subjects.';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Run a binary with an arg array; resolve {stdout, stderr}, reject cleanly. */
function run(cmd, args, { timeout = 60_000, buffer = false } = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      {
        timeout,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
        ...(buffer ? { encoding: 'buffer' } : {}),
      },
      (err, stdout, stderr) => {
        if (!err) {
          return resolve({
            stdout: buffer ? stdout : String(stdout),
            stderr: String(stderr),
          });
        }
        if (err.code === 'ENOENT') {
          const e = new Error(`${cmd} not found on PATH. ${INSTALL_HINT}`);
          e.code = cmd === 'ffprobe' ? 'FFPROBE_NOT_FOUND' : 'FFMPEG_NOT_FOUND';
          return reject(e);
        }
        if (err.killed && err.signal) {
          const e = new Error(`${cmd} timed out after ${Math.round(timeout / 1000)}s.`);
          e.code = 'FFMPEG_TIMEOUT';
          e.stderr = String(stderr || '');
          return reject(e);
        }
        const tail = String(stderr || '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(-3)
          .join(' ');
        const e = new Error(
          `${cmd} failed${err.code != null ? ` (exit ${err.code})` : ''}${tail ? `: ${tail}` : ''}`,
        );
        e.code = 'FFMPEG_FAILED';
        e.stderr = String(stderr || '');
        e.stdout = buffer ? stdout : String(stdout || '');
        reject(e);
      },
    );
  });
}

async function assertFileExists(filePath, kind = 'Video') {
  if (!filePath || typeof filePath !== 'string') {
    throw new Error(`A ${kind.toLowerCase()} file path is required.`);
  }
  try {
    const s = await stat(filePath);
    if (!s.isFile()) throw new Error(`${kind} path is not a file: ${filePath}`);
    return s;
  } catch (err) {
    if (err && err.code === 'ENOENT') throw new Error(`${kind} file not found: ${filePath}`);
    throw err;
  }
}

/** Finite number from a number/numeric string, else null. Booleans rejected. */
function num(value) {
  if (value == null || typeof value === 'boolean' || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function fmtSeconds(s) {
  return `${Number.isInteger(s) ? s : round1(s)}s`;
}

function fmtMb(bytes) {
  const mb = bytes / 1_000_000;
  return `${mb >= 100 ? Math.round(mb) : round1(mb)} MB`;
}

function clampScore(score, status) {
  let s = Math.max(0, Math.min(100, Math.round(score)));
  if (status === 'fail') s = Math.min(s, 49);
  else if (status === 'warn') s = Math.min(s, 89);
  return s;
}

function statusFrom(checks, flags) {
  if (checks.some((c) => c.status === 'fail') || flags.some((f) => f.severity === 'critical')) {
    return 'fail';
  }
  if (checks.some((c) => c.status === 'warn') || flags.some((f) => f.severity === 'warn')) {
    return 'warn';
  }
  return 'pass';
}

// ---------------------------------------------------------------------------
// Platform configuration (contract: src/core/platforms.js)
// ---------------------------------------------------------------------------

const PLATFORM_IDS = ['youtube-shorts', 'instagram-reels'];
const PLATFORM_ALIASES = {
  both: 'both',
  all: 'both',
  'youtube-shorts': 'youtube-shorts',
  youtube_shorts: 'youtube-shorts',
  'yt-shorts': 'youtube-shorts',
  youtube: 'youtube-shorts',
  shorts: 'youtube-shorts',
  yt: 'youtube-shorts',
  'instagram-reels': 'instagram-reels',
  instagram_reels: 'instagram-reels',
  'ig-reels': 'instagram-reels',
  instagram: 'instagram-reels',
  insta: 'instagram-reels',
  reels: 'instagram-reels',
  ig: 'instagram-reels',
};

const PLATFORM_LABELS = {
  'youtube-shorts': 'YouTube Shorts',
  'instagram-reels': 'Instagram Reels',
  both: 'YouTube Shorts + Instagram Reels',
};

/** Parse an aspect ratio given as 0.5625, '9:16', '9/16', or {width,height}. */
function parseAspectRatio(value) {
  const n = num(value);
  if (n != null && n > 0) return n;
  if (typeof value === 'string') {
    const m = value.match(/^\s*([0-9.]+)\s*[:/x]\s*([0-9.]+)\s*$/i);
    if (m && Number(m[2]) > 0) return Number(m[1]) / Number(m[2]);
  }
  if (value && typeof value === 'object') {
    const w = num(value.width ?? value.w);
    const h = num(value.height ?? value.h);
    if (w != null && h != null && h > 0) return w / h;
  }
  return 9 / 16;
}

/**
 * Normalized config for one platform id, with safe defaults if a contract
 * field is missing. PLATFORMS is the contract surface; getPlatform is only
 * a fallback lookup.
 */
function configFor(id) {
  let raw = (PLATFORMS && PLATFORMS[id]) || null;
  if (!raw && typeof getPlatform === 'function') {
    try {
      raw = getPlatform(id) || null;
    } catch {
      raw = null;
    }
  }
  raw = raw && typeof raw === 'object' ? raw : {};
  const dg = raw.durationGuidance && typeof raw.durationGuidance === 'object'
    ? raw.durationGuidance
    : {};
  const fpsRaw = raw.fpsRecommended;
  const fpsMin = Array.isArray(fpsRaw) ? num(fpsRaw[0]) : num(fpsRaw?.min);
  const fpsMax = Array.isArray(fpsRaw) ? num(fpsRaw[1]) : num(fpsRaw?.max);
  return {
    id,
    label: typeof raw.label === 'string' && raw.label ? raw.label : PLATFORM_LABELS[id],
    idealMinSeconds: num(dg.idealMinSeconds) ?? 15,
    idealMaxSeconds: num(dg.idealMaxSeconds) ?? 60,
    maxSeconds: num(dg.maxSeconds) ?? 180,
    recommendedWidth: num(raw.recommendedWidth) ?? 1080,
    recommendedHeight: num(raw.recommendedHeight) ?? 1920,
    fpsMin: fpsMin ?? 24,
    fpsMax: fpsMax ?? 60,
    aspectRatio: parseAspectRatio(raw.aspectRatio),
  };
}

/**
 * Resolve the requested platform to a single effective config. For 'both'
 * the stricter value wins (shortest max/ideal window, largest recommended
 * resolution, narrowest fps range) so one export satisfies both platforms.
 */
function resolvePlatform(platform) {
  const key = typeof platform === 'string' ? platform.trim().toLowerCase() : '';
  const id = PLATFORM_ALIASES[key] || null;
  if (id && id !== 'both') return { id, config: configFor(id), unknown: null };
  const [a, b] = PLATFORM_IDS.map(configFor);
  const config = {
    id: 'both',
    label: PLATFORM_LABELS.both,
    idealMinSeconds: Math.max(a.idealMinSeconds, b.idealMinSeconds),
    idealMaxSeconds: Math.min(a.idealMaxSeconds, b.idealMaxSeconds),
    maxSeconds: Math.min(a.maxSeconds, b.maxSeconds),
    recommendedWidth: Math.max(a.recommendedWidth, b.recommendedWidth),
    recommendedHeight: Math.max(a.recommendedHeight, b.recommendedHeight),
    fpsMin: Math.max(a.fpsMin, b.fpsMin),
    fpsMax: Math.min(a.fpsMax, b.fpsMax),
    aspectRatio: a.aspectRatio,
  };
  if (config.idealMinSeconds > config.idealMaxSeconds) {
    config.idealMinSeconds = config.idealMaxSeconds;
  }
  if (config.fpsMin > config.fpsMax) config.fpsMin = config.fpsMax;
  return { id: 'both', config, unknown: id ? null : platform };
}

// ---------------------------------------------------------------------------
// validateVideoSpecs (pure)
// ---------------------------------------------------------------------------

/**
 * Validate probed video specs against Shorts/Reels upload guidance.
 * Pure: no I/O, never throws on missing/null probe fields (they become
 * 'warn' checks with an "unknown" detail). An unrecognized platform falls
 * back to 'both' with a warning flag rather than throwing.
 *
 * @param {object|null} probe  probeVideo() result (fields may be null):
 *   { durationSeconds, width, height, fps, hasAudio, hasVideo, ... }
 * @param {string} [platform='both']  'youtube-shorts' | 'instagram-reels' |
 *   'both' (aliases shorts/reels/youtube/instagram accepted)
 * @param {object|number} [extra]  { fileSizeBytes } or the byte count itself
 * @returns {{platform:string, score:number, status:'pass'|'warn'|'fail',
 *   checks:Array<{key:string,label:string,status:string,detail:string,fix:string}>,
 *   flags:Array<{code:string,severity:string,message:string,fix:string}>}}
 */
export function validateVideoSpecs(probe, platform = 'both', extra = {}) {
  const p = probe && typeof probe === 'object' ? probe : {};
  const fileSizeBytes = num(
    typeof extra === 'number' ? extra : extra?.fileSizeBytes ?? p.fileSizeBytes,
  );
  const { id, config, unknown } = resolvePlatform(platform);

  const checks = [];
  const flags = [];
  let deductions = 0;
  const addCheck = (key, label, status, detail, fix, deduction = 0) => {
    checks.push({ key, label, status, detail, fix: fix || '' });
    deductions += deduction;
  };
  const addFlag = (code, severity, message, fix) => {
    flags.push({ code, severity, message, fix: fix || '' });
  };

  if (unknown != null && unknown !== '') {
    addFlag(
      'unknown-platform',
      'warn',
      `Unknown platform "${unknown}"; validated against both YouTube Shorts and Instagram Reels instead.`,
      "Pass platform 'youtube-shorts', 'instagram-reels', or 'both'.",
    );
  }

  const width = num(p.width);
  const height = num(p.height);
  const fps = num(p.fps);
  const duration = num(p.durationSeconds);
  const targetAspect = config.aspectRatio;
  const targetLabel = Math.abs(targetAspect - 9 / 16) < 0.001
    ? '9:16'
    : `${round1(targetAspect * 16)}:16`;

  // --- Aspect ratio -------------------------------------------------------
  if (width == null || height == null || width <= 0 || height <= 0) {
    addCheck(
      'aspect-ratio', 'Aspect ratio', 'warn',
      `Unknown dimensions, so the aspect ratio could not be checked (target ${targetLabel} vertical).`,
      `Export at ${config.recommendedWidth}x${config.recommendedHeight} (${targetLabel}) and re-check.`,
      8,
    );
    addFlag('aspect-unknown', 'warn', 'Video dimensions are unknown; aspect ratio not verified.',
      `Export at ${config.recommendedWidth}x${config.recommendedHeight} (${targetLabel}).`);
  } else {
    const ratio = width / height;
    const relDiff = Math.abs(ratio - targetAspect) / targetAspect;
    if (relDiff <= 0.02) {
      addCheck('aspect-ratio', 'Aspect ratio', 'pass',
        `${width}x${height} is ${targetLabel} vertical, as ${config.label} expects.`, '');
    } else if (ratio >= 0.95) {
      const shape = ratio > 1.05 ? 'horizontal' : 'square';
      addCheck(
        'aspect-ratio', 'Aspect ratio', 'fail',
        `${width}x${height} is ${shape}, not ${targetLabel} vertical — it will be letterboxed, cropped, or rejected as a Short/Reel.`,
        `Re-export or reframe to ${config.recommendedWidth}x${config.recommendedHeight} (${targetLabel}); keep captions inside the vertical safe zones.`,
        35,
      );
      addFlag('aspect-not-vertical', 'critical',
        `${shape === 'horizontal' ? 'Horizontal' : 'Square'} video (${width}x${height}) for a vertical format.`,
        `Reframe to ${targetLabel} (${config.recommendedWidth}x${config.recommendedHeight}) before uploading.`);
    } else {
      addCheck(
        'aspect-ratio', 'Aspect ratio', 'warn',
        `${width}x${height} is vertical but not ${targetLabel} — expect bars or cropping in the ${config.label} player.`,
        `Export at exactly ${config.recommendedWidth}x${config.recommendedHeight} (${targetLabel}) to fill the screen.`,
        12,
      );
      addFlag('aspect-not-9-16', 'warn',
        `Vertical but not ${targetLabel} (${width}x${height}); the player will add bars or crop.`,
        `Export at ${config.recommendedWidth}x${config.recommendedHeight} (${targetLabel}).`);
    }
  }

  // --- Resolution ---------------------------------------------------------
  if (width == null || height == null || width <= 0 || height <= 0) {
    addCheck(
      'resolution', 'Resolution', 'warn',
      `Unknown resolution (recommended ${config.recommendedWidth}x${config.recommendedHeight}).`,
      `Export at ${config.recommendedWidth}x${config.recommendedHeight}.`,
      8,
    );
    addFlag('resolution-unknown', 'warn', 'Video resolution is unknown.',
      `Export at ${config.recommendedWidth}x${config.recommendedHeight}.`);
  } else {
    // Judge sharpness by short/long side so a horizontal export is not
    // double-punished here for the aspect failure above.
    const shortSide = Math.min(width, height);
    const longSide = Math.max(width, height);
    const recShort = Math.min(config.recommendedWidth, config.recommendedHeight);
    const recLong = Math.max(config.recommendedWidth, config.recommendedHeight);
    if (shortSide >= recShort && longSide >= recLong) {
      addCheck('resolution', 'Resolution', 'pass',
        `${width}x${height} meets the recommended ${config.recommendedWidth}x${config.recommendedHeight}.`, '');
    } else if (shortSide >= 720 && longSide >= 1280) {
      addCheck(
        'resolution', 'Resolution', 'warn',
        `${width}x${height} is usable HD, but below the recommended ${config.recommendedWidth}x${config.recommendedHeight}; platform compression will soften it further.`,
        `Export at ${config.recommendedWidth}x${config.recommendedHeight} if the source allows it.`,
        6,
      );
      addFlag('resolution-below-recommended', 'warn',
        `${width}x${height} is below the recommended ${config.recommendedWidth}x${config.recommendedHeight}.`,
        `Export at ${config.recommendedWidth}x${config.recommendedHeight} if the source allows it.`);
    } else if (shortSide >= 360 && longSide >= 640) {
      addCheck(
        'resolution', 'Resolution', 'warn',
        `${width}x${height} is low resolution and will look soft full-screen after platform compression.`,
        `Re-export at ${config.recommendedWidth}x${config.recommendedHeight} (or at least 720x1280) from the original source.`,
        16,
      );
      addFlag('resolution-low', 'warn',
        `Low resolution (${width}x${height}); it will look soft full-screen.`,
        `Re-export at ${config.recommendedWidth}x${config.recommendedHeight} from the original source.`);
    } else {
      addCheck(
        'resolution', 'Resolution', 'fail',
        `${width}x${height} is far below upload quality for ${config.label}.`,
        `Re-export at ${config.recommendedWidth}x${config.recommendedHeight} from the original source; upscaling this file will not add detail.`,
        25,
      );
      addFlag('resolution-very-low', 'critical',
        `Very low resolution (${width}x${height}).`,
        `Re-export at ${config.recommendedWidth}x${config.recommendedHeight} from the original source.`);
    }
  }

  // --- Frame rate ---------------------------------------------------------
  if (fps == null || fps <= 0) {
    addCheck(
      'fps', 'Frame rate', 'warn',
      `Unknown frame rate (recommended ${config.fpsMin}-${config.fpsMax} fps).`,
      `Export at a constant 30 fps (or 24/25/50/60) within ${config.fpsMin}-${config.fpsMax} fps.`,
      5,
    );
    addFlag('fps-unknown', 'warn', 'Frame rate is unknown.',
      `Export at a constant frame rate within ${config.fpsMin}-${config.fpsMax} fps.`);
  } else if (fps >= config.fpsMin - 0.1 && fps <= config.fpsMax + 0.1) {
    addCheck('fps', 'Frame rate', 'pass',
      `${round1(fps)} fps is within the recommended ${config.fpsMin}-${config.fpsMax} fps.`, '');
  } else if (fps < config.fpsMin) {
    addCheck(
      'fps', 'Frame rate', 'warn',
      `${round1(fps)} fps is below the recommended ${config.fpsMin}-${config.fpsMax} fps and may look choppy.`,
      'Export at a constant 24-30 fps or higher from the original timeline.',
      8,
    );
    addFlag('fps-out-of-range', 'warn',
      `${round1(fps)} fps is below the recommended ${config.fpsMin}-${config.fpsMax} fps.`,
      'Export at a constant 24-30 fps or higher.');
  } else {
    addCheck(
      'fps', 'Frame rate', 'warn',
      `${round1(fps)} fps is above the recommended ${config.fpsMin}-${config.fpsMax} fps; platforms will downsample it and the file is larger than needed.`,
      `Export at ${config.fpsMax} fps or below (30 fps is plenty for most Shorts/Reels).`,
      8,
    );
    addFlag('fps-out-of-range', 'warn',
      `${round1(fps)} fps is above the recommended ${config.fpsMin}-${config.fpsMax} fps.`,
      `Export at ${config.fpsMax} fps or below.`);
  }

  // --- Duration -----------------------------------------------------------
  const { idealMinSeconds: idealMin, idealMaxSeconds: idealMax, maxSeconds } = config;
  if (duration == null) {
    addCheck(
      'duration', 'Duration', 'warn',
      `Unknown duration (ideal ${fmtSeconds(idealMin)}-${fmtSeconds(idealMax)}, max ${fmtSeconds(maxSeconds)} for ${config.label}).`,
      'Re-probe the exported file so duration can be verified before upload.',
      8,
    );
    addFlag('duration-unknown', 'warn', 'Video duration is unknown.',
      'Re-probe the exported file before uploading.');
  } else if (duration <= 0) {
    addCheck(
      'duration', 'Duration', 'fail',
      `Duration is ${fmtSeconds(duration)} — the export looks empty or corrupt.`,
      'Re-export the video and check the file plays end to end.',
      30,
    );
    addFlag('duration-invalid', 'critical', 'Duration is zero or negative; the export looks corrupt.',
      'Re-export the video and verify it plays.');
  } else if (duration > maxSeconds) {
    addCheck(
      'duration', 'Duration', 'fail',
      `${fmtSeconds(duration)} exceeds the ${fmtSeconds(maxSeconds)} maximum for ${config.label}.`,
      `Trim to ${fmtSeconds(maxSeconds)} or under — ideally ${fmtSeconds(idealMin)}-${fmtSeconds(idealMax)} — or upload it as a regular video instead.`,
      30,
    );
    addFlag('duration-over-max', 'critical',
      `${fmtSeconds(duration)} is over the ${fmtSeconds(maxSeconds)} maximum for ${config.label}.`,
      `Trim to ${fmtSeconds(maxSeconds)} or under, ideally ${fmtSeconds(idealMin)}-${fmtSeconds(idealMax)}.`);
  } else if (duration > idealMax) {
    addCheck(
      'duration', 'Duration', 'warn',
      `${fmtSeconds(duration)} is uploadable (max ${fmtSeconds(maxSeconds)}) but longer than the ideal ${fmtSeconds(idealMin)}-${fmtSeconds(idealMax)}; retention gets harder the longer it runs.`,
      `Tighten toward ${fmtSeconds(idealMax)} or under if the payoff allows it.`,
      6,
    );
    addFlag('duration-longer-than-ideal', 'warn',
      `${fmtSeconds(duration)} is longer than the ideal ${fmtSeconds(idealMin)}-${fmtSeconds(idealMax)} for ${config.label}.`,
      `Tighten toward ${fmtSeconds(idealMax)} or under if possible.`);
  } else if (duration < idealMin) {
    const veryShort = duration < Math.max(3, idealMin * 0.5);
    addCheck(
      'duration', 'Duration', veryShort ? 'warn' : 'info',
      `${fmtSeconds(duration)} is shorter than the ideal ${fmtSeconds(idealMin)}-${fmtSeconds(idealMax)} for ${config.label}${veryShort ? ' — very short videos have little time to hook and pay off' : ''}.`,
      veryShort
        ? 'Give the hook a beat to land and the payoff room to register, or make the loop seamless.'
        : 'Fine if the hook and payoff land; no change needed.',
      veryShort ? 8 : 2,
    );
    addFlag(
      veryShort ? 'duration-very-short' : 'duration-shorter-than-ideal',
      veryShort ? 'warn' : 'info',
      `${fmtSeconds(duration)} is shorter than the ideal ${fmtSeconds(idealMin)}-${fmtSeconds(idealMax)}.`,
      veryShort ? 'Let the hook land and the payoff register, or loop seamlessly.' : '',
    );
  } else {
    addCheck('duration', 'Duration', 'pass',
      `${fmtSeconds(duration)} is within the ideal ${fmtSeconds(idealMin)}-${fmtSeconds(idealMax)} for ${config.label} (max ${fmtSeconds(maxSeconds)}).`, '');
  }

  // --- Audio presence -----------------------------------------------------
  if (p.hasAudio === true) {
    addCheck('audio', 'Audio', 'pass', 'An audio stream is present.', '');
  } else if (p.hasAudio === false) {
    addCheck(
      'audio', 'Audio', 'warn',
      'No audio stream. Silent videos usually need burned-in captions and/or music added in the app to hold attention.',
      'Add a voiceover or music track before export, or plan to add trending audio + captions in the app.',
      10,
    );
    addFlag('no-audio', 'warn',
      'No audio stream; silent uploads usually underperform without captions/music.',
      'Add voiceover/music, or add trending audio + captions in the app.');
  } else {
    addCheck(
      'audio', 'Audio', 'warn',
      'Unknown whether an audio stream is present.',
      'Re-probe the exported file; silent videos usually need captions/music.',
      5,
    );
    addFlag('audio-unknown', 'warn', 'Audio presence is unknown.',
      'Re-probe the exported file before uploading.');
  }

  // --- File size (only when known) ----------------------------------------
  if (fileSizeBytes != null && fileSizeBytes >= 0) {
    if (fileSizeBytes > 500_000_000) {
      addCheck(
        'file-size', 'File size', 'warn',
        `${fmtMb(fileSizeBytes)} is very large for a Short/Reel — slow to upload and likely an excessive bitrate.`,
        'Export H.264/HEVC at roughly 10-16 Mbps for 1080x1920; quality will look the same after platform compression.',
        5,
      );
      addFlag('file-size-huge', 'warn',
        `File is ${fmtMb(fileSizeBytes)}; upload will be slow and bitrate is likely excessive.`,
        'Export at roughly 10-16 Mbps for 1080x1920.');
    } else if (fileSizeBytes > 200_000_000) {
      addCheck(
        'file-size', 'File size', 'info',
        `${fmtMb(fileSizeBytes)} is large; upload may be slow on mobile data.`,
        'Consider a lower export bitrate (roughly 10-16 Mbps at 1080x1920).',
        0,
      );
      addFlag('file-size-large', 'info',
        `File is ${fmtMb(fileSizeBytes)}; upload may be slow.`,
        'Consider exporting at roughly 10-16 Mbps.');
    } else {
      addCheck('file-size', 'File size', 'info',
        `${fmtMb(fileSizeBytes)} — no size concerns for upload.`, '', 0);
    }
  }

  const status = statusFrom(checks, flags);
  return {
    platform: id,
    score: clampScore(100 - deductions, status),
    status,
    checks,
    flags,
  };
}

// ---------------------------------------------------------------------------
// Loudness (ffmpeg volumedetect)
// ---------------------------------------------------------------------------

function ffmpegUnavailableResult(extra = {}) {
  return {
    available: false,
    status: 'warn',
    score: null,
    flags: [{
      code: 'ffmpeg-unavailable',
      severity: 'warn',
      message: `ffmpeg is not available, so this check was skipped. ${INSTALL_HINT}`,
      fix: INSTALL_HINT,
    }],
    ...extra,
  };
}

function noAudioLoudnessResult() {
  return {
    available: false,
    hasAudio: false,
    meanVolumeDb: null,
    maxVolumeDb: null,
    status: 'warn',
    score: null,
    flags: [{
      code: 'no-audio',
      severity: 'warn',
      message: 'No audio stream, so there is no loudness to measure. Silent videos usually need captions and/or music added in the app.',
      fix: 'Add a voiceover or music track, or add trending audio + captions in the app.',
    }],
    guidance: LOUDNESS_GUIDANCE,
  };
}

/** Parse volumedetect mean/max (dB) from ffmpeg stderr. -inf -> -Infinity. */
function parseVolumedetect(stderr) {
  const grab = (label) => {
    const m = String(stderr).match(new RegExp(`${label}:\\s*(-inf|-?[0-9]+(?:\\.[0-9]+)?)\\s*dB`, 'i'));
    if (!m) return null;
    return /-inf/i.test(m[1]) ? -Infinity : Number(m[1]);
  };
  return { meanVolumeDb: grab('mean_volume'), maxVolumeDb: grab('max_volume') };
}

async function loudnessWithProbe(videoPath, knownProbe) {
  const detected = await detectFfmpeg().catch(() => null);
  if (!detected?.ffmpeg) {
    return { ...ffmpegUnavailableResult(), hasAudio: knownProbe?.hasAudio ?? null,
      meanVolumeDb: null, maxVolumeDb: null, guidance: LOUDNESS_GUIDANCE };
  }

  let probe = knownProbe || null;
  if (!probe) {
    try {
      probe = await probeVideo(videoPath);
    } catch {
      // ffprobe absent/unreadable while ffmpeg works: let volumedetect try;
      // a missing audio stream is detected from its output below.
      probe = null;
    }
  }
  if (probe && probe.hasAudio === false) return noAudioLoudnessResult();

  let stderr;
  let runError = null;
  try {
    // -vn: volumedetect only needs audio; skipping video decode is faster
    // and equivalent to `ffmpeg -i file -af volumedetect -f null -`.
    ({ stderr } = await run(
      'ffmpeg',
      ['-hide_banner', '-i', videoPath, '-vn', '-af', 'volumedetect', '-f', 'null', '-'],
      { timeout: 120_000 },
    ));
  } catch (err) {
    if (err.code === 'FFMPEG_NOT_FOUND') {
      return { ...ffmpegUnavailableResult(), hasAudio: probe?.hasAudio ?? null,
        meanVolumeDb: null, maxVolumeDb: null, guidance: LOUDNESS_GUIDANCE };
    }
    runError = err;
    stderr = err.stderr || '';
  }

  const { meanVolumeDb, maxVolumeDb } = parseVolumedetect(stderr);
  if (meanVolumeDb == null && maxVolumeDb == null) {
    if (/matches no streams|does not contain any stream|no audio/i.test(stderr)) {
      return noAudioLoudnessResult();
    }
    if (runError) {
      throw new Error(`Could not measure loudness for "${videoPath}": ${runError.message}`);
    }
    return {
      available: false,
      hasAudio: probe?.hasAudio ?? null,
      meanVolumeDb: null,
      maxVolumeDb: null,
      status: 'warn',
      score: null,
      flags: [{
        code: 'loudness-unmeasurable',
        severity: 'warn',
        message: 'ffmpeg ran but produced no volumedetect measurements for this file.',
        fix: 'Check the file plays with sound, then re-export and measure again.',
      }],
      guidance: LOUDNESS_GUIDANCE,
    };
  }

  const flags = [];
  let deductions = 0;
  const silent = meanVolumeDb === -Infinity || maxVolumeDb === -Infinity;
  if (silent) {
    flags.push({
      code: 'silent-audio',
      severity: 'warn',
      message: 'The audio track is digitally silent (mean/max volume -inf dB).',
      fix: 'Check the export muted the track; add voiceover/music or captions + in-app audio.',
    });
    deductions += 70;
  } else {
    if (meanVolumeDb != null && meanVolumeDb < -30) {
      flags.push({
        code: 'audio-too-quiet',
        severity: 'warn',
        message: `Mean volume ${round1(meanVolumeDb)} dB is very quiet (below -30 dB); viewers will reach for the volume or swipe.`,
        fix: 'Raise the mix so mean volume lands roughly between -18 and -14 dB.',
      });
      deductions += Math.min(45, 20 + (-30 - meanVolumeDb));
    } else if (meanVolumeDb != null && meanVolumeDb < -20) {
      flags.push({
        code: 'audio-below-target-mean',
        severity: 'info',
        message: `Mean volume ${round1(meanVolumeDb)} dB is below the rough -18 to -14 dB target range.`,
        fix: 'Consider raising the mix a few dB; platforms normalize, but very quiet audio still loses.',
      });
      deductions += 8;
    } else if (meanVolumeDb != null && meanVolumeDb > -12) {
      flags.push({
        code: 'audio-hot-mean',
        severity: 'warn',
        message: `Mean volume ${round1(meanVolumeDb)} dB is very hot; heavily compressed/loud audio can distort after platform normalization.`,
        fix: 'Pull the mix down toward a mean of roughly -18 to -14 dB and leave peak headroom.',
      });
      deductions += 15;
    }
    if (maxVolumeDb != null && maxVolumeDb > -0.5) {
      flags.push({
        code: 'audio-clipping-risk',
        severity: maxVolumeDb >= -0.1 ? 'critical' : 'warn',
        message: `Peak volume ${round1(maxVolumeDb)} dB leaves almost no headroom — clipping/distortion risk, especially after AAC encoding.`,
        fix: 'Apply a limiter or lower the master so peaks sit around -3 to -1 dB.',
      });
      deductions += 25;
    } else if (maxVolumeDb != null && maxVolumeDb < -12) {
      flags.push({
        code: 'audio-peak-too-quiet',
        severity: 'warn',
        message: `Peak volume ${round1(maxVolumeDb)} dB never gets loud (below -12 dB); the whole track is likely too quiet.`,
        fix: 'Raise the mix so peaks reach roughly -3 to -1 dB without clipping.',
      });
      deductions += 20;
    }
  }

  const status = silent
    ? 'warn'
    : flags.some((f) => f.severity === 'critical')
      ? 'fail'
      : flags.some((f) => f.severity === 'warn')
        ? 'warn'
        : 'pass';

  return {
    available: true,
    hasAudio: true,
    // -inf is reported as null (JSON-safe); see the silent-audio flag.
    meanVolumeDb: meanVolumeDb != null && Number.isFinite(meanVolumeDb) ? round1(meanVolumeDb) : null,
    maxVolumeDb: maxVolumeDb != null && Number.isFinite(maxVolumeDb) ? round1(maxVolumeDb) : null,
    status,
    score: clampScore(100 - deductions, status),
    flags,
    guidance: LOUDNESS_GUIDANCE,
  };
}

/**
 * Measure audio loudness with ffmpeg's volumedetect filter.
 * Throws for a missing file or unreadable media; returns
 * { available: false, ... } when ffmpeg is missing or there is no audio
 * stream (see the error policy at the top of this file).
 *
 * @returns {Promise<{available:boolean, hasAudio:boolean|null,
 *   meanVolumeDb:number|null, maxVolumeDb:number|null,
 *   status:'pass'|'warn'|'fail', score:number|null,
 *   flags:Array, guidance:string}>}
 */
export async function checkLoudness(videoPath) {
  await assertFileExists(videoPath, 'Video');
  return loudnessWithProbe(videoPath, null);
}

// ---------------------------------------------------------------------------
// Thumbnail / cover-frame stats (ffmpeg signalstats)
// ---------------------------------------------------------------------------

/**
 * Score thumbnail pixel stats. Pure; missing fields never crash.
 * Brightness/contrast/saturation are on a roughly 0-255 scale
 * (signalstats YAVG / YMAX-YMIN / SATAVG). Accepts the
 * contrastApprox/saturationApprox aliases used by thumbnailStats.
 * Advisory only: status is 'pass' or 'warn', never 'fail' — a dull cover
 * frame should not block an upload.
 *
 * @returns {{status:'pass'|'warn', score:number, flags:Array}}
 */
export function scoreThumbnailStats(stats = {}) {
  const s = stats && typeof stats === 'object' ? stats : {};
  const brightness = num(s.brightness);
  const contrast = num(s.contrast ?? s.contrastApprox);
  const saturation = num(s.saturation ?? s.saturationApprox);
  const flags = [];
  let deductions = 0;
  const add = (code, severity, message, fix, deduction) => {
    flags.push({ code, severity, message, fix });
    deductions += deduction;
  };

  if (brightness == null) {
    add('thumbnail-stats-unknown', 'warn',
      'Thumbnail brightness could not be measured.',
      'Use a PNG/JPG cover frame and re-check; aim for a bright, clear subject.',
      20);
  } else if (brightness < 60) {
    add('thumbnail-too-dark', 'warn',
      `Average brightness ${round1(brightness)}/255 is very dark; it will disappear in a bright feed.`,
      'Brighten the cover frame or pick a better-lit moment with a clear subject.',
      25 + Math.min(20, (60 - brightness) / 2));
  } else if (brightness > 210) {
    add('thumbnail-blown-out', 'warn',
      `Average brightness ${round1(brightness)}/255 looks blown out; detail and text will wash away.`,
      'Lower exposure/highlights or pick a frame with more tonal range.',
      25 + Math.min(20, (brightness - 210) / 2));
  } else if (brightness < 80) {
    add('thumbnail-dim', 'info',
      `Average brightness ${round1(brightness)}/255 is on the dim side.`,
      'A slightly brighter cover frame usually reads better at small size.',
      8);
  } else if (brightness > 190) {
    add('thumbnail-very-bright', 'info',
      `Average brightness ${round1(brightness)}/255 is very bright; check highlights are not clipping.`,
      'Make sure faces/text still have contrast against the bright areas.',
      5);
  }

  if (contrast == null) {
    if (brightness != null) {
      add('thumbnail-contrast-unknown', 'info',
        'Thumbnail contrast could not be measured (average-color fallback).',
        'Check visually that the subject stands out from the background.',
        0);
    }
  } else if (contrast < 30) {
    add('thumbnail-low-contrast', 'warn',
      `Contrast range ${round1(contrast)}/255 is flat; the subject will not pop at thumbnail size.`,
      'Pick a frame with stronger light/dark separation, or add contrast and a bold subject outline.',
      25);
  } else if (contrast < 60) {
    add('thumbnail-soft-contrast', 'info',
      `Contrast range ${round1(contrast)}/255 is soft.`,
      'More contrast usually helps a cover frame read at small size.',
      8);
  }

  if (saturation == null) {
    if (brightness != null) {
      add('thumbnail-saturation-unknown', 'info',
        'Thumbnail saturation could not be measured.',
        'Check visually that colors are not washed out.',
        0);
    }
  } else if (saturation < 20) {
    add('thumbnail-low-saturation', 'warn',
      `Average saturation ${round1(saturation)}/255 is dull/grey; it will blend into the feed.`,
      'Boost saturation/vibrance or pick a more colorful frame (unless muted is the deliberate style).',
      20);
  } else if (saturation < 35) {
    add('thumbnail-muted', 'info',
      `Average saturation ${round1(saturation)}/255 is muted.`,
      'A little more saturation usually helps a cover frame stand out.',
      8);
  }

  const status = flags.some((f) => f.severity === 'warn') ? 'warn' : 'pass';
  return { status, score: clampScore(100 - deductions, status), flags };
}

/** Parse lavfi.signalstats.* values from ffmpeg metadata=print stderr. */
function parseSignalstats(stderr) {
  const values = {};
  const re = /lavfi\.signalstats\.([A-Z]+)=(-?[0-9]+(?:\.[0-9]+)?)/g;
  let m;
  while ((m = re.exec(String(stderr))) !== null) {
    values[m[1]] = Number(m[2]); // last frame wins (single image: one frame)
  }
  return values;
}

/**
 * Measure a thumbnail/cover image with ffmpeg signalstats
 * (brightness = YAVG, contrastApprox = YMAX-YMIN,
 * saturationApprox = SATAVG, falling back to chroma distance from neutral).
 * If signalstats output cannot be parsed, falls back to scaling the image
 * to 1x1 rawvideo for its average color (contrast then unknown).
 * Throws for a missing file; returns { available: false, ... } when
 * ffmpeg is missing. No OCR/subject claims — pixels only.
 *
 * @returns {Promise<{available:boolean, brightness:number|null,
 *   contrastApprox:number|null, saturationApprox:number|null,
 *   status:'pass'|'warn', score:number|null, flags:Array,
 *   guidance:string, method:string|null, raw:object|null}>}
 */
export async function thumbnailStats(imagePath) {
  await assertFileExists(imagePath, 'Image');
  const detected = await detectFfmpeg().catch(() => null);
  if (!detected?.ffmpeg) {
    return { ...ffmpegUnavailableResult(), brightness: null, contrastApprox: null,
      saturationApprox: null, guidance: THUMBNAIL_GUIDANCE, method: null, raw: null };
  }

  let brightness = null;
  let contrastApprox = null;
  let saturationApprox = null;
  let raw = null;
  let method = null;

  let stderr = '';
  let runError = null;
  try {
    ({ stderr } = await run(
      'ffmpeg',
      ['-hide_banner', '-i', imagePath, '-vf', 'signalstats,metadata=print',
        '-frames:v', '1', '-f', 'null', '-'],
      { timeout: 60_000 },
    ));
  } catch (err) {
    if (err.code === 'FFMPEG_NOT_FOUND') {
      return { ...ffmpegUnavailableResult(), brightness: null, contrastApprox: null,
        saturationApprox: null, guidance: THUMBNAIL_GUIDANCE, method: null, raw: null };
    }
    runError = err;
    stderr = err.stderr || '';
  }

  const stats = parseSignalstats(stderr);
  if (Number.isFinite(stats.YAVG)) {
    method = 'signalstats';
    brightness = round1(stats.YAVG);
    contrastApprox = Number.isFinite(stats.YMAX) && Number.isFinite(stats.YMIN)
      ? round1(stats.YMAX - stats.YMIN)
      : null;
    if (Number.isFinite(stats.SATAVG)) {
      saturationApprox = round1(stats.SATAVG);
    } else if (Number.isFinite(stats.UAVG) && Number.isFinite(stats.VAVG)) {
      saturationApprox = round1(Math.hypot(stats.UAVG - 128, stats.VAVG - 128));
    }
    raw = {
      yMin: stats.YMIN ?? null,
      yAvg: stats.YAVG ?? null,
      yMax: stats.YMAX ?? null,
      uAvg: stats.UAVG ?? null,
      vAvg: stats.VAVG ?? null,
      satAvg: stats.SATAVG ?? null,
    };
  } else {
    // Fallback: average color via 1x1 rawvideo (RGB24) on stdout.
    try {
      const { stdout } = await run(
        'ffmpeg',
        ['-hide_banner', '-loglevel', 'error', '-i', imagePath,
          '-vf', 'scale=1:1', '-frames:v', '1', '-f', 'rawvideo',
          '-pix_fmt', 'rgb24', '-'],
        { timeout: 60_000, buffer: true },
      );
      if (Buffer.isBuffer(stdout) && stdout.length >= 3) {
        const [r, g, b] = [stdout[0], stdout[1], stdout[2]];
        method = 'average-color-fallback';
        brightness = round1(0.2126 * r + 0.7152 * g + 0.0722 * b);
        saturationApprox = Math.max(r, g, b) - Math.min(r, g, b);
        contrastApprox = null; // unknowable from a single averaged pixel
        raw = { averageColor: { r, g, b } };
      }
    } catch (err) {
      runError ??= err;
    }
  }

  if (brightness == null) {
    if (runError) {
      throw new Error(`Could not analyze thumbnail "${imagePath}": ${runError.message}`);
    }
    const scored = scoreThumbnailStats({});
    return {
      available: false,
      brightness: null,
      contrastApprox: null,
      saturationApprox: null,
      status: scored.status,
      score: null,
      flags: scored.flags,
      guidance: THUMBNAIL_GUIDANCE,
      method: null,
      raw: null,
    };
  }

  const scored = scoreThumbnailStats({ brightness, contrastApprox, saturationApprox });
  return {
    available: true,
    brightness,
    contrastApprox,
    saturationApprox,
    status: scored.status,
    score: scored.score,
    flags: scored.flags,
    guidance: THUMBNAIL_GUIDANCE,
    method,
    raw,
  };
}

// ---------------------------------------------------------------------------
// analyzeUploadMedia (convenience)
// ---------------------------------------------------------------------------

/**
 * One-call pre-upload media analysis: probe + spec validation + loudness.
 * Partial failures (probe/loudness) are captured in `warnings` with null
 * fields instead of throwing; a missing input file still throws.
 *
 * @param {string} videoPath
 * @param {{platform?:string}} [options]
 * @returns {Promise<{probe:object|null, specs:object, loudness:object|null,
 *   fileSizeBytes:number, warnings:string[]}>}
 */
export async function analyzeUploadMedia(videoPath, options = {}) {
  const fileStat = await assertFileExists(videoPath, 'Video');
  const fileSizeBytes = fileStat.size;
  const platform = options && typeof options === 'object' ? options.platform ?? 'both' : 'both';
  const warnings = [];

  let probe = null;
  try {
    probe = await probeVideo(videoPath);
  } catch (err) {
    warnings.push(`probe: ${err.message}`);
  }

  const specs = validateVideoSpecs(probe, platform, { fileSizeBytes });

  let loudness = null;
  try {
    loudness = await loudnessWithProbe(videoPath, probe);
    if (!loudness.available && loudness.hasAudio !== false) {
      const flag = loudness.flags?.[0];
      if (flag) warnings.push(`loudness: ${flag.message}`);
    }
  } catch (err) {
    warnings.push(`loudness: ${err.message}`);
  }

  return { probe, specs, loudness, fileSizeBytes, warnings };
}

export default {
  validateVideoSpecs,
  checkLoudness,
  thumbnailStats,
  scoreThumbnailStats,
  analyzeUploadMedia,
  LOUDNESS_GUIDANCE,
  THUMBNAIL_GUIDANCE,
};
