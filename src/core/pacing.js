/**
 * Pacing analysis for the opening seconds of a short.
 *
 * The input script is assumed to be the 0–5s opening unless an explicit
 * duration is given, so the default duration is 5 seconds and is flagged
 * as estimated. Window figures (0–3s, 0–5s) use a uniform-pace estimate:
 * words are assumed to be spread evenly across the duration.
 */

import { getPreset } from './presets.js';

export const DEFAULT_DURATION_SECONDS = 5;

/**
 * Split text into spoken words. Numbers with thousands separators count as
 * one word ("10,000"), contractions count as one ("don't"), and hyphenated
 * compounds count as their spoken parts ("3-second" → "3", "second").
 *
 * @param {string} text
 * @returns {string[]} word tokens in order, original case preserved
 */
export function tokenizeWords(text) {
  if (typeof text !== 'string') return [];
  return text.match(/[A-Za-z]+(?:['’][A-Za-z]+)?|\d[\d,]*(?:\.\d+)?%?/g) ?? [];
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function resolveThresholds(options) {
  if (options.thresholds && typeof options.thresholds === 'object') {
    const { rushedWps, sluggishWps } = options.thresholds;
    if (Number.isFinite(rushedWps) && Number.isFinite(sluggishWps)) {
      return { rushedWps, sluggishWps };
    }
    throw new TypeError(
      'Invalid pacing thresholds: expected { rushedWps, sluggishWps } as finite numbers',
    );
  }
  if (options.preset !== undefined) {
    const preset =
      typeof options.preset === 'string' ? getPreset(options.preset) : options.preset;
    if (preset && preset.thresholds) return preset.thresholds;
    throw new TypeError('Invalid preset for pacing: expected a preset id or preset object');
  }
  return getPreset('talking-head').thresholds;
}

/**
 * Analyze the pacing of an opening script.
 *
 * @param {string} text the opening script
 * @param {object|number} [options] either a duration in seconds, or
 *   `{ durationSeconds, preset, thresholds }`. `preset` may be a preset id
 *   or a preset object; `thresholds` overrides the preset thresholds.
 * @returns {{wordCount:number, durationSeconds:number, durationEstimated:boolean,
 *   wordsPerSecond:number, wps0to3:number, wps0to5:number,
 *   words0to3:number, words0to5:number, status:'rushed'|'sluggish'|'good'}}
 * @throws {TypeError} on an invalid duration or thresholds
 */
export function analyzePacing(text, options = {}) {
  const opts = typeof options === 'number' ? { durationSeconds: options } : (options ?? {});

  let durationSeconds = DEFAULT_DURATION_SECONDS;
  let durationEstimated = true;
  if (opts.durationSeconds !== undefined && opts.durationSeconds !== null) {
    const value =
      typeof opts.durationSeconds === 'string'
        ? Number(opts.durationSeconds)
        : opts.durationSeconds;
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new TypeError(
        `Invalid durationSeconds: expected a positive number of seconds, got ${JSON.stringify(opts.durationSeconds)}`,
      );
    }
    durationSeconds = value;
    durationEstimated = false;
  }

  const thresholds = resolveThresholds(opts);
  const wordCount = tokenizeWords(typeof text === 'string' ? text : '').length;
  const wordsPerSecond = wordCount / durationSeconds;

  // Uniform-pace estimate of how many words land inside each window.
  const wordsInWindow = (windowSeconds) =>
    wordCount * Math.min(1, windowSeconds / durationSeconds);
  const words0to3 = wordsInWindow(3);
  const words0to5 = wordsInWindow(5);

  let status = 'good';
  if (wordsPerSecond > thresholds.rushedWps) status = 'rushed';
  else if (wordsPerSecond < thresholds.sluggishWps) status = 'sluggish';

  return {
    wordCount,
    durationSeconds,
    durationEstimated,
    wordsPerSecond: round(wordsPerSecond, 2),
    wps0to3: round(words0to3 / 3, 2),
    wps0to5: round(words0to5 / 5, 2),
    words0to3: round(words0to3, 1),
    words0to5: round(words0to5, 1),
    status,
  };
}
