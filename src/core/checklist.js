/**
 * HookForge upload readiness — one weighted score across hook, title,
 * caption, hashtags, safe zones, video specs, loudness, thumbnail, and
 * subtitles. Deterministic and offline.
 *
 * Every input is optional: a missing check is a 'warn' ("not checked"),
 * never a crash, so partial/empty input still returns a full report.
 */

import { analyzeHook } from './analyze.js';
import { scoreTitle } from './title.js';
import { checkCaption } from './caption.js';
import { checkHashtags } from './hashtags.js';

/** Weights sum to 100. Hook dominates: it decides whether anyone stays. */
const WEIGHTS = {
  hook: 25,
  title: 15,
  videoSpecs: 15,
  caption: 12,
  safeZone: 10,
  loudness: 8,
  thumbnail: 6,
  hashtags: 5,
  subtitles: 4,
};

const LABELS = {
  hook: 'Hook strength',
  title: 'Title',
  videoSpecs: 'Video specs',
  caption: 'Caption / description',
  safeZone: 'Caption safe zone',
  loudness: 'Loudness',
  thumbnail: 'Thumbnail / cover frame',
  hashtags: 'Hashtags',
  subtitles: 'Subtitles',
};

const NOT_CHECKED_FIX = {
  hook: 'Hook not checked — run the hook analyzer on your opening line before uploading.',
  title: 'Title not checked — score the title and keep the promise in the first ~40 characters.',
  videoSpecs: 'Video specs not checked — verify 9:16, 1080×1920, duration, and frame rate.',
  caption: 'Caption not checked — add a caption/description with a clear call to action.',
  safeZone: 'Safe zone not checked — keep captions and key visuals clear of platform UI overlays.',
  loudness: 'Loudness not checked — measure mean/max volume so the video is neither quiet nor clipping.',
  thumbnail: 'Thumbnail/cover not checked — pick a clear cover frame with readable text.',
  hashtags: 'Hashtags not checked — add a focused set of relevant hashtags for the platform.',
  subtitles: 'Subtitles not checked — add burned-in captions or an SRT/VTT track for muted viewers.',
};

const IMPROVE_FIX = {
  hook: 'Strengthen the hook: lead with the payoff or a warning, cut filler openers, add a specific number.',
  title: 'Improve the title: front-load the keyword/promise, add specificity, avoid vague or clickbait phrasing.',
  videoSpecs: 'Fix the failing video specs (aspect ratio, resolution, duration, or frame rate) before uploading.',
  caption: 'Improve the caption: open with the hook, add value bullets, and end with one clear call to action.',
  safeZone: 'Move captions/key visuals into the safe zone, away from the top/bottom platform UI.',
  loudness: 'Adjust loudness: aim for a clear mean level with peaks below clipping (max volume under ~-1 dB).',
  thumbnail: 'Improve the cover frame: one clear subject, big readable text, no clutter at small sizes.',
  hashtags: 'Fix the hashtags: use a relevant mix within the platform\u2019s recommended count.',
  subtitles: 'Add or fix subtitles: readable lines (≤42 chars, ≤2 lines) at a comfortable reading speed.',
};

function clampScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function gradeFor(score) {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

function statusForScore(score) {
  if (score >= 75) return 'pass';
  if (score >= 50) return 'warn';
  return 'fail';
}

const STATUS_SCORE = { pass: 90, warn: 60, fail: 25 };

/** Extract a 0-100 score from a number, {score}, or {status} shape. */
function scoreFrom(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return clampScore(value);
  if (typeof value === 'boolean') return value ? 85 : 25;
  if (typeof value === 'object') {
    if (value.score !== undefined) return clampScore(value.score);
    if (value.overallScore !== undefined) return clampScore(value.overallScore);
    if (typeof value.status === 'string') {
      return STATUS_SCORE[value.status.toLowerCase()] ?? null;
    }
  }
  return null;
}

/** videoSpecs: object/array of {status}/{score}, or {pass,warn,fail} counts. */
function videoSpecsScore(value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    const scores = value.map(scoreFrom).filter((s) => s !== null);
    if (!scores.length) return null;
    return clampScore(scores.reduce((a, b) => a + b, 0) / scores.length);
  }
  if (typeof value === 'object') {
    const direct = scoreFrom(value);
    if (direct !== null) return direct;
    if (Array.isArray(value.checks)) return videoSpecsScore(value.checks);
    const { pass = 0, warn = 0, fail = 0 } = value;
    const total = Number(pass) + Number(warn) + Number(fail);
    if (total > 0) {
      return clampScore((Number(pass) * 100 + Number(warn) * 55 + Number(fail) * 15) / total);
    }
  }
  return scoreFrom(value);
}

/** Loudness from {status,score} or ffmpeg-style {meanVolumeDb,maxVolumeDb}. */
function loudnessScore(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object') {
    const direct = scoreFrom(value);
    if (direct !== null) return direct;
    const mean = Number(value.meanVolumeDb ?? value.meanDb ?? value.mean);
    const max = Number(value.maxVolumeDb ?? value.maxDb ?? value.max);
    const hasMean = Number.isFinite(mean);
    const hasMax = Number.isFinite(max);
    if (!hasMean && !hasMax) return null;
    let score = 100;
    if (hasMax) {
      if (max > -0.5) score -= 35; // clipping / distortion risk
      else if (max > -1) score -= 10;
      else if (max < -9) score -= 25; // peaks far too quiet
      else if (max < -6) score -= 12;
    }
    if (hasMean) {
      if (mean > -9) score -= 25; // squashed / too loud
      else if (mean > -11) score -= 10;
      else if (mean < -26) score -= 40; // viewers will scroll past a whisper
      else if (mean < -22) score -= 22;
      else if (mean < -19) score -= 10;
    }
    return clampScore(score);
  }
  return scoreFrom(value);
}

function thumbnailScore(value) {
  if (value === null || value === undefined) return null;
  let score = scoreFrom(value);
  if (score === null && typeof value === 'object' && Array.isArray(value.flags)) {
    score = 85;
  }
  if (score !== null && typeof value === 'object' && Array.isArray(value.flags)) {
    for (const flag of value.flags) {
      if (flag?.severity === 'fail') score -= 20;
      else if (flag?.severity === 'warn') score -= 8;
    }
    score = clampScore(score);
  }
  return score;
}

function safeCall(fn, fallback = null) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/**
 * Compute upload readiness from whatever checks have been run.
 *
 * @param {object} [input] all optional:
 *   {hookScore|hookReport|hook, titleScore|title, captionScore|caption,
 *    hashtagScore|hashtags, safeZoneScore|safeZone, videoSpecs,
 *    loudness, thumbnail, subtitles, platform}
 * @returns {{readinessPercent:number, score:number, grade:string,
 *   items:Array<{key,label,status,score,weight,fix,impact}>, fixes:string[]}}
 */
export function uploadReadiness(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  // 'both' (or unknown) scores against YouTube Shorts rules as the baseline;
  // title/caption/hashtag scorers require a concrete platform id.
  const platform = ['youtube-shorts', 'instagram-reels'].includes(src.platform)
    ? src.platform
    : src.platform === 'instagram' || src.platform === 'insta' || src.platform === 'reels'
      ? 'instagram-reels'
      : 'youtube-shorts';

  const scores = {};

  scores.hook =
    clampScore(src.hookScore) ??
    scoreFrom(src.hookReport) ??
    (typeof src.hook === 'string' && src.hook.trim()
      ? safeCall(() => clampScore(analyzeHook(src.hook).overallScore))
      : scoreFrom(src.hook));

  scores.title =
    clampScore(src.titleScore) ??
    (typeof src.title === 'string' && src.title.trim()
      ? safeCall(() => clampScore(scoreTitle(src.title, { platform }).score))
      : scoreFrom(src.title));

  scores.caption =
    clampScore(src.captionScore) ??
    (typeof src.caption === 'string' && src.caption.trim()
      ? safeCall(() => clampScore(checkCaption(src.caption, { platform }).score))
      : scoreFrom(src.caption));

  scores.hashtags =
    clampScore(src.hashtagScore) ??
    (src.hashtags !== undefined && src.hashtags !== null && src.hashtags !== ''
      ? safeCall(() => clampScore(checkHashtags(src.hashtags, { platform }).score))
      : null);

  scores.safeZone = clampScore(src.safeZoneScore) ?? scoreFrom(src.safeZone);
  scores.videoSpecs = videoSpecsScore(src.videoSpecs);
  scores.loudness = loudnessScore(src.loudness);
  scores.thumbnail = thumbnailScore(src.thumbnail);
  scores.subtitles = scoreFrom(src.subtitles);

  const items = Object.keys(WEIGHTS).map((key) => {
    const weight = WEIGHTS[key];
    const raw = scores[key];
    const checked = raw !== null && raw !== undefined;
    const score = checked ? raw : 35; // unchecked drags readiness down
    const status = checked ? statusForScore(score) : 'warn';
    const impact = Math.round(((weight * (100 - score)) / 100) * 10) / 10;
    const fix = !checked
      ? NOT_CHECKED_FIX[key]
      : status === 'pass'
        ? 'No action needed.'
        : IMPROVE_FIX[key];
    return { key, label: LABELS[key], status, score, weight, fix, impact };
  });

  const readinessPercent = Math.round(
    items.reduce((sum, item) => sum + (item.score * item.weight) / 100, 0),
  );

  const fixes = items
    .filter((item) => item.status !== 'pass')
    .sort((a, b) => b.impact - a.impact)
    .map((item) => item.fix);

  return {
    readinessPercent,
    score: readinessPercent,
    grade: gradeFor(readinessPercent),
    items,
    fixes,
  };
}
