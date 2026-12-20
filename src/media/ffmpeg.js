// HookForge media analysis via ffmpeg/ffprobe.
// Zero runtime dependencies. All subprocess calls use execFile with
// argument arrays only (never a shell), so paths are never interpreted.

import { execFile } from 'node:child_process';
import { access, mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const INSTALL_HINT =
  'Install ffmpeg: macOS `brew install ffmpeg`, Debian/Ubuntu `sudo apt install ffmpeg`, ' +
  'Windows `winget install ffmpeg` (or see https://ffmpeg.org/download.html).';

const DEFAULT_FRAME_TIMES = [0, 0.8, 1.6, 2.4, 3.0];

/** Run a binary with an arg array; resolve {stdout, stderr}, reject cleanly. */
function run(cmd, args, { timeout = 60_000 } = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { timeout, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        if (!err) return resolve({ stdout: String(stdout), stderr: String(stderr) });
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
        e.stdout = String(stdout || '');
        reject(e);
      },
    );
  });
}

async function assertFileExists(videoPath) {
  if (!videoPath || typeof videoPath !== 'string') {
    throw new Error('A video file path is required.');
  }
  try {
    const s = await stat(videoPath);
    if (!s.isFile()) throw new Error(`Video path is not a file: ${videoPath}`);
  } catch (err) {
    if (err && err.code === 'ENOENT') throw new Error(`Video file not found: ${videoPath}`);
    throw err;
  }
}

function parseVersion(output) {
  const first = String(output || '').split('\n')[0] || '';
  const m = first.match(/version\s+([^\s]+)/i);
  return m ? m[1] : first.trim() || null;
}

/**
 * Detect ffmpeg/ffprobe availability.
 * @returns {Promise<{ffmpeg:boolean, ffprobe:boolean, ffmpegVersion:string|null,
 *   ffprobeVersion:string|null, installHint:string}>}
 */
export async function detectFfmpeg() {
  const check = async (cmd) => {
    try {
      const { stdout, stderr } = await run(cmd, ['-version'], { timeout: 10_000 });
      return { present: true, version: parseVersion(stdout || stderr) };
    } catch {
      return { present: false, version: null };
    }
  };
  const [ff, fp] = await Promise.all([check('ffmpeg'), check('ffprobe')]);
  return {
    ffmpeg: ff.present,
    ffprobe: fp.present,
    ffmpegVersion: ff.version,
    ffprobeVersion: fp.version,
    installHint: INSTALL_HINT,
  };
}

function parseFps(stream) {
  for (const key of ['avg_frame_rate', 'r_frame_rate']) {
    const v = stream?.[key];
    if (!v) continue;
    const [num, den] = String(v).split('/').map(Number);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0 && num > 0) {
      return Math.round((num / den) * 1000) / 1000;
    }
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

/**
 * Probe a video file with ffprobe.
 * @returns {Promise<{durationSeconds:number|null, width:number|null, height:number|null,
 *   fps:number|null, hasAudio:boolean, hasVideo:boolean,
 *   videoCodec:string|null, audioCodec:string|null}>}
 */
export async function probeVideo(videoPath) {
  await assertFileExists(videoPath);
  let stdout;
  try {
    ({ stdout } = await run(
      'ffprobe',
      ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', videoPath],
      { timeout: 30_000 },
    ));
  } catch (err) {
    if (err.code === 'FFPROBE_NOT_FOUND') {
      throw new Error(`ffprobe not found on PATH (it ships with ffmpeg). ${INSTALL_HINT}`);
    }
    throw new Error(`Could not probe video "${videoPath}": ${err.message}`);
  }
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new Error(`Could not parse ffprobe output for "${videoPath}".`);
  }
  const streams = Array.isArray(data.streams) ? data.streams : [];
  const video = streams.find((s) => s.codec_type === 'video') || null;
  const audio = streams.find((s) => s.codec_type === 'audio') || null;

  let duration = Number(data.format?.duration);
  if (!Number.isFinite(duration)) {
    duration = Number(video?.duration ?? audio?.duration);
  }

  return {
    durationSeconds: Number.isFinite(duration) ? duration : null,
    width: video && Number.isFinite(Number(video.width)) ? Number(video.width) : null,
    height: video && Number.isFinite(Number(video.height)) ? Number(video.height) : null,
    fps: video ? parseFps(video) : null,
    hasAudio: Boolean(audio),
    hasVideo: Boolean(video),
    videoCodec: video?.codec_name ?? null,
    audioCodec: audio?.codec_name ?? null,
  };
}

function frameFileName(time) {
  const label = Math.round(time * 10) / 10 === time ? time.toFixed(1) : String(time);
  return `frame-${label}s.png`;
}

/**
 * Extract PNG frames at the given times (seconds). Times beyond the
 * duration are skipped when the duration is known.
 * @returns {Promise<Array<{time:number, path:string}>>}
 */
export async function extractFrames(videoPath, outDir, times = DEFAULT_FRAME_TIMES) {
  await assertFileExists(videoPath);
  if (!outDir) throw new Error('An output directory (outDir) is required for extractFrames.');
  await mkdir(outDir, { recursive: true });

  let duration = null;
  try {
    duration = (await probeVideo(videoPath)).durationSeconds;
  } catch {
    // ffprobe may be absent while ffmpeg works; proceed without clamping.
  }

  const wanted = (Array.isArray(times) ? times : DEFAULT_FRAME_TIMES)
    .map(Number)
    .filter((t) => Number.isFinite(t) && t >= 0)
    .filter((t) => duration == null || t < duration);

  const results = [];
  let firstError = null;
  for (const time of wanted) {
    const outPath = path.join(outDir, frameFileName(time));
    try {
      await run(
        'ffmpeg',
        ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(time), '-i', videoPath,
          '-frames:v', '1', outPath],
        { timeout: 60_000 },
      );
      await access(outPath);
      results.push({ time, path: outPath });
    } catch (err) {
      firstError ??= err;
      if (err.code === 'FFMPEG_NOT_FOUND') throw err;
    }
  }
  if (results.length === 0 && wanted.length > 0 && firstError) {
    throw new Error(`Could not extract any frames from "${videoPath}": ${firstError.message}`);
  }
  return results;
}

/**
 * Detect scene cuts in the opening window using ffmpeg's scene score.
 * @returns {Promise<Array<{time:number, score:number|null}>>}
 */
export async function detectSceneCuts(videoPath, { windowSeconds = 5, threshold = 0.3 } = {}) {
  await assertFileExists(videoPath);
  const win = Number(windowSeconds) > 0 ? Number(windowSeconds) : 5;
  const thr = Math.min(0.99, Math.max(0.01, Number(threshold) || 0.3));
  const filter = `select='gt(scene,${thr})',metadata=print:key=lavfi.scene_score`;
  let stderr;
  try {
    ({ stderr } = await run(
      'ffmpeg',
      ['-hide_banner', '-i', videoPath, '-t', String(win), '-vf', filter,
        '-an', '-f', 'null', '-'],
      { timeout: 120_000 },
    ));
  } catch (err) {
    // ffmpeg can exit non-zero on odd inputs while still printing metadata.
    if (err.stderr) stderr = err.stderr;
    else throw err;
  }

  const cuts = [];
  let pendingTime = null;
  for (const line of String(stderr).split('\n')) {
    const pts = line.match(/pts_time:([0-9]+(?:\.[0-9]+)?)/);
    if (pts) {
      if (pendingTime != null) cuts.push({ time: pendingTime, score: null });
      pendingTime = Number(pts[1]);
      continue;
    }
    const score = line.match(/lavfi\.scene_score=([0-9]+(?:\.[0-9]+)?)/);
    if (score && pendingTime != null) {
      cuts.push({ time: pendingTime, score: Number(score[1]) });
      pendingTime = null;
    }
  }
  if (pendingTime != null) cuts.push({ time: pendingTime, score: null });

  return cuts
    .filter((c) => Number.isFinite(c.time) && c.time <= win)
    .sort((a, b) => a.time - b.time)
    .filter((c, i, arr) => i === 0 || Math.abs(c.time - arr[i - 1].time) > 0.001);
}

/**
 * Build a horizontal PNG contact sheet from frames at the given times.
 * @returns {Promise<{path:string, times:number[]}>}
 */
export async function makeContactSheet(videoPath, outPath, times = DEFAULT_FRAME_TIMES) {
  await assertFileExists(videoPath);
  if (!outPath) throw new Error('An output path (outPath) is required for makeContactSheet.');
  await mkdir(path.dirname(path.resolve(outPath)), { recursive: true });

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hookforge-frames-'));
  try {
    const frames = await extractFrames(videoPath, tmpDir, times);
    if (frames.length === 0) {
      throw new Error(`No frames could be extracted from "${videoPath}" for a contact sheet.`);
    }
    if (frames.length === 1) {
      await run(
        'ffmpeg',
        ['-hide_banner', '-loglevel', 'error', '-y', '-i', frames[0].path,
          '-vf', 'scale=-2:320', '-frames:v', '1', outPath],
        { timeout: 60_000 },
      );
    } else {
      const inputs = frames.flatMap((f) => ['-i', f.path]);
      const scales = frames.map((_, i) => `[${i}:v]scale=-2:320[v${i}]`).join(';');
      const labels = frames.map((_, i) => `[v${i}]`).join('');
      const filter = `${scales};${labels}hstack=inputs=${frames.length}[out]`;
      await run(
        'ffmpeg',
        ['-hide_banner', '-loglevel', 'error', '-y', ...inputs,
          '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', outPath],
        { timeout: 60_000 },
      );
    }
    await access(outPath);
    return { path: outPath, times: frames.map((f) => f.time) };
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Detect silence at the start of the audio track via silencedetect.
 * @returns {Promise<{hasAudio:boolean, firstSoundAt:number|null,
 *   openingSilenceSeconds:number, segments:Array<{start:number,end:number}>, note?:string}>}
 */
export async function detectOpeningSilence(
  videoPath,
  { noiseDb = -35, minSilenceSeconds = 0.3 } = {},
) {
  await assertFileExists(videoPath);

  let probe = null;
  try {
    probe = await probeVideo(videoPath);
  } catch (err) {
    if (/not found: /.test(err.message)) throw err; // missing file already checked
    // ffprobe absent/unreadable: fall through and let ffmpeg try.
  }
  const duration = probe?.durationSeconds ?? null;

  if (probe && !probe.hasAudio) {
    return {
      hasAudio: false,
      firstSoundAt: null,
      openingSilenceSeconds: duration ?? 0,
      segments: duration != null ? [{ start: 0, end: duration }] : [],
      note: 'No audio stream in this video; the whole opening is silent.',
    };
  }

  const noise = Number.isFinite(Number(noiseDb)) ? Number(noiseDb) : -35;
  const minSil = Number(minSilenceSeconds) > 0 ? Number(minSilenceSeconds) : 0.3;
  let stderr;
  try {
    ({ stderr } = await run(
      'ffmpeg',
      ['-hide_banner', '-i', videoPath, '-vn',
        '-af', `silencedetect=noise=${noise}dB:d=${minSil}`, '-f', 'null', '-'],
      { timeout: 120_000 },
    ));
  } catch (err) {
    if (err.code === 'FFMPEG_NOT_FOUND') throw err;
    if (err.stderr && /silence_(start|end)/.test(err.stderr)) stderr = err.stderr;
    else if (/matches no streams|does not contain any stream/i.test(err.stderr || err.message)) {
      return {
        hasAudio: false,
        firstSoundAt: null,
        openingSilenceSeconds: duration ?? 0,
        segments: duration != null ? [{ start: 0, end: duration }] : [],
        note: 'No audio stream in this video; the whole opening is silent.',
      };
    } else throw err;
  }

  const segments = [];
  let openStart = null;
  for (const line of String(stderr).split('\n')) {
    const start = line.match(/silence_start:\s*(-?[0-9]+(?:\.[0-9]+)?)/);
    if (start) {
      openStart = Math.max(0, Number(start[1]));
      continue;
    }
    const end = line.match(/silence_end:\s*(-?[0-9]+(?:\.[0-9]+)?)/);
    if (end && openStart != null) {
      segments.push({ start: openStart, end: Math.max(openStart, Number(end[1])) });
      openStart = null;
    }
  }
  if (openStart != null) {
    segments.push({ start: openStart, end: duration ?? openStart });
  }

  const first = segments[0];
  if (!first || first.start > 0.1) {
    return { hasAudio: true, firstSoundAt: 0, openingSilenceSeconds: 0, segments };
  }
  const allSilent = duration != null && first.end >= duration - 0.05;
  return {
    hasAudio: true,
    firstSoundAt: allSilent ? null : first.end,
    openingSilenceSeconds: first.end,
    segments,
    ...(allSilent ? { note: 'Audio track is silent for the entire video.' } : {}),
  };
}

/**
 * Full media analysis. Never throws for missing ffmpeg or a failing
 * sub-step: failures land in `warnings` with null/empty fields.
 */
export async function analyzeVideo(
  videoPath,
  { outDir, frames = true, contactSheet = true, windowSeconds = 5 } = {},
) {
  const warnings = [];
  const result = {
    available: false,
    videoPath,
    probe: null,
    frames: [],
    sceneCuts: [],
    contactSheet: null,
    silence: null,
    warnings,
  };

  const detected = await detectFfmpeg().catch(() => null);
  if (!detected?.ffmpeg) {
    warnings.push(`ffmpeg is not available, so video analysis was skipped. ${INSTALL_HINT}`);
    return result;
  }
  result.available = true;
  if (!detected.ffprobe) {
    warnings.push(`ffprobe is not available; probe metadata may be missing. ${INSTALL_HINT}`);
  }

  const frameTimes = Array.isArray(frames) ? frames : DEFAULT_FRAME_TIMES;
  let workDir = outDir || null;
  if (!workDir && (frames || contactSheet)) {
    workDir = await mkdtemp(path.join(os.tmpdir(), 'hookforge-')).catch(() => null);
  }

  try {
    result.probe = await probeVideo(videoPath);
  } catch (err) {
    warnings.push(`probe: ${err.message}`);
  }

  if (frames && workDir) {
    try {
      result.frames = await extractFrames(videoPath, workDir, frameTimes);
      if (result.frames.length === 0) warnings.push('frames: no frames were extracted.');
    } catch (err) {
      warnings.push(`frames: ${err.message}`);
    }
  }

  if (contactSheet && workDir) {
    try {
      const sheetPath = typeof contactSheet === 'string'
        ? contactSheet
        : path.join(workDir, 'contact-sheet.png');
      result.contactSheet = await makeContactSheet(videoPath, sheetPath, frameTimes);
    } catch (err) {
      warnings.push(`contactSheet: ${err.message}`);
    }
  }

  try {
    result.sceneCuts = await detectSceneCuts(videoPath, { windowSeconds });
  } catch (err) {
    warnings.push(`sceneCuts: ${err.message}`);
  }

  try {
    result.silence = await detectOpeningSilence(videoPath);
  } catch (err) {
    warnings.push(`silence: ${err.message}`);
  }

  return result;
}

export default {
  detectFfmpeg,
  probeVideo,
  extractFrames,
  detectSceneCuts,
  makeContactSheet,
  detectOpeningSilence,
  analyzeVideo,
  INSTALL_HINT,
};
