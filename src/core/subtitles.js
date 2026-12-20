/**
 * HookForge subtitles — deterministic, offline SRT/VTT generation,
 * parsing, and readability checks for Shorts/Reels captions.
 *
 * Zero dependencies. Timing is estimated from word count and a
 * words-per-second rate; it is a starting point to nudge against the
 * actual edit, not a substitute for listening to the final cut.
 */

const DEFAULTS = {
  wps: 2.6,
  maxCharsPerLine: 38,
  maxLines: 2,
  minCueSeconds: 1.0,
  maxCueSeconds: 6,
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

/** Wrap words into lines of at most maxCharsPerLine characters. */
function wrapWords(words, maxCharsPerLine) {
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Split a script into phrase-sized word chunks.
 * Sentences (and hard line breaks) are natural cue boundaries; long
 * sentences are further split at commas/semicolons, then by word count
 * so no chunk exceeds the line budget or the max cue duration.
 */
function chunkScript(script, opts) {
  const maxChars = opts.maxCharsPerLine * opts.maxLines;
  const maxWords = Math.max(1, Math.floor(opts.maxCueSeconds * opts.wps));

  const sentences = String(script ?? '')
    .split(/\r?\n+/)
    .flatMap((line) => line.split(/(?<=[.!?…])\s+/))
    .map((s) => s.trim())
    .filter(Boolean);

  const phrases = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      phrases.push(sentence);
      continue;
    }
    // Long sentence: prefer clause boundaries.
    const clauses = sentence.split(/(?<=[,;:—–])\s+/).map((c) => c.trim()).filter(Boolean);
    let buffer = '';
    for (const clause of clauses) {
      if (!buffer) buffer = clause;
      else if (buffer.length + 1 + clause.length <= maxChars) buffer += ` ${clause}`;
      else {
        phrases.push(buffer);
        buffer = clause;
      }
    }
    if (buffer) phrases.push(buffer);
  }

  const chunks = [];
  for (const phrase of phrases) {
    const words = phrase.split(/\s+/).filter(Boolean);
    let current = [];
    for (const word of words) {
      const candidate = [...current, word];
      const fitsChars = wrapWords(candidate, opts.maxCharsPerLine).length <= opts.maxLines;
      const fitsTime = candidate.length <= maxWords;
      if (current.length > 0 && (!fitsChars || !fitsTime)) {
        chunks.push(current);
        current = [word];
      } else {
        current = candidate;
      }
    }
    if (current.length) chunks.push(current);
  }
  return chunks;
}

/**
 * Generate timed cues from a script.
 * @param {string} script
 * @param {object} [options] {wps=2.6, maxCharsPerLine=38, maxLines=2,
 *   minCueSeconds=1.0, maxCueSeconds=6}
 * @returns {Array<{index:number,start:number,end:number,text:string,lines:string[]}>}
 */
export function generateCues(script, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  opts.wps = opts.wps > 0 ? opts.wps : DEFAULTS.wps;
  const chunks = chunkScript(script, opts);
  const gap = 0.04;
  const cues = [];
  let cursor = 0;
  chunks.forEach((words, i) => {
    const duration = clamp(words.length / opts.wps, opts.minCueSeconds, opts.maxCueSeconds);
    const start = round3(cursor);
    const end = round3(start + duration);
    const lines = wrapWords(words, opts.maxCharsPerLine);
    cues.push({ index: i + 1, start, end, text: lines.join('\n'), lines });
    cursor = end + gap;
  });
  return cues;
}

/**
 * Format seconds as an SRT (HH:MM:SS,mmm) or VTT (HH:MM:SS.mmm) timestamp.
 */
export function formatTimestamp(seconds, format = 'srt') {
  const totalMs = Math.max(0, Math.round((Number(seconds) || 0) * 1000));
  const ms = totalMs % 1000;
  const totalSeconds = Math.floor(totalMs / 1000);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60) % 60;
  const h = Math.floor(totalSeconds / 3600);
  const sep = String(format).toLowerCase() === 'vtt' ? '.' : ',';
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms, 3)}`;
}

function normalizeCue(cue, i) {
  const lines = Array.isArray(cue?.lines) && cue.lines.length
    ? cue.lines.map(String)
    : String(cue?.text ?? '').split(/\r?\n/);
  return {
    index: Number.isFinite(cue?.index) ? cue.index : i + 1,
    start: Number(cue?.start) || 0,
    end: Number(cue?.end) || 0,
    text: lines.join('\n'),
    lines,
  };
}

/** Serialize cues to SubRip (.srt) text. */
export function toSrt(cues) {
  return (cues ?? [])
    .map((cue, i) => {
      const c = normalizeCue(cue, i);
      return `${i + 1}\n${formatTimestamp(c.start, 'srt')} --> ${formatTimestamp(c.end, 'srt')}\n${c.lines.join('\n')}`;
    })
    .join('\n\n')
    .concat(cues?.length ? '\n' : '');
}

/** Serialize cues to WebVTT (.vtt) text. */
export function toVtt(cues) {
  const body = (cues ?? [])
    .map((cue, i) => {
      const c = normalizeCue(cue, i);
      return `${formatTimestamp(c.start, 'vtt')} --> ${formatTimestamp(c.end, 'vtt')}\n${c.lines.join('\n')}`;
    })
    .join('\n\n');
  return body ? `WEBVTT\n\n${body}\n` : 'WEBVTT\n';
}

/**
 * Generate a subtitle file string from a script.
 * @param {string} script
 * @param {object} [options] generateCues options plus format: 'srt'|'vtt'
 */
export function generateSubtitles(script, options = {}) {
  const { format = 'srt', ...cueOptions } = options;
  const cues = generateCues(script, cueOptions);
  return String(format).toLowerCase() === 'vtt' ? toVtt(cues) : toSrt(cues);
}

function parseTimestamp(value) {
  const match = String(value).trim().match(/(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/);
  if (!match) return null;
  const [, h, m, s, ms] = match;
  return round3(
    (Number(h) || 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000,
  );
}

/**
 * Parse SRT or VTT text into cues. Format is auto-detected when omitted
 * (WEBVTT header or dot-millisecond timestamps => vtt).
 * @returns {Array<{index:number,start:number,end:number,text:string,lines:string[]}>}
 */
export function parseSubtitles(text, format) {
  const raw = String(text ?? '').replace(/^﻿/, '');
  const detected = format
    ? String(format).toLowerCase()
    : (/^\s*WEBVTT\b/.test(raw) || /\d{2}:\d{2}:\d{2}\.\d{3}\s*-->/.test(raw) ? 'vtt' : 'srt');
  void detected; // parsing below handles both shapes uniformly

  const blocks = raw.split(/\r?\n\s*\r?\n/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trimEnd());
    const timingAt = lines.findIndex((l) => l.includes('-->'));
    if (timingAt === -1) continue; // WEBVTT header, NOTE, STYLE, blanks
    const [startPart, endPart] = lines[timingAt].split('-->');
    const start = parseTimestamp(startPart);
    const end = parseTimestamp(endPart.trim().split(/\s+/)[0]);
    if (start === null || end === null) continue;
    const textLines = lines
      .slice(timingAt + 1)
      .map((l) => l.replace(/<[^>]+>/g, '').trim())
      .filter(Boolean);
    cues.push({
      index: cues.length + 1,
      start,
      end,
      text: textLines.join('\n'),
      lines: textLines,
    });
  }
  return cues;
}

/**
 * Check subtitle readability/timing.
 * @param {string|Array} input SRT/VTT text or a cues array.
 * @param {object} [options] {format} for text input.
 * @returns {{cueCount:number,maxCps:number,score:number,flags:Array,issues:Array}}
 *   Each issue: {code, severity:'info'|'warn'|'fail', message, cueIndex?}
 */
export function checkSubtitles(input, options = {}) {
  const cues = Array.isArray(input)
    ? input.map((cue, i) => normalizeCue(cue, i))
    : parseSubtitles(input, options.format);

  const issues = [];
  const add = (code, severity, message, cueIndex) => {
    const issue = { code, severity, message };
    if (cueIndex !== undefined) issue.cueIndex = cueIndex;
    issues.push(issue);
  };

  if (cues.length === 0) {
    add('no-cues', 'fail', 'No subtitle cues found. Add captions so muted viewers can follow along.');
    return { cueCount: 0, maxCps: 0, score: 0, flags: issues, issues };
  }

  let maxCps = 0;
  cues.forEach((cue, i) => {
    const cueIndex = cue.index ?? i + 1;
    const duration = cue.end - cue.start;
    const chars = cue.lines.join(' ').trim().length;

    if (chars === 0) {
      add('empty-cue', 'fail', `Cue ${cueIndex} is empty. Remove it or add the spoken words.`, cueIndex);
    }
    if (duration <= 0) {
      add('invalid-duration', 'fail', `Cue ${cueIndex} ends at or before it starts. Fix its timestamps.`, cueIndex);
    } else {
      const cps = chars / duration;
      maxCps = Math.max(maxCps, cps);
      if (cps > 20) {
        add(
          'cps-too-fast',
          cps > 30 ? 'fail' : 'warn',
          `Cue ${cueIndex} runs at ${cps.toFixed(1)} characters/second (over the 20 CPS readability guideline). Split it or give it more time.`,
          cueIndex,
        );
      }
      if (duration < 0.8) {
        add('cue-too-short', 'warn', `Cue ${cueIndex} is only ${duration.toFixed(2)}s — too short to read. Aim for at least ~1s.`, cueIndex);
      }
      if (duration > 7) {
        add('cue-too-long', 'warn', `Cue ${cueIndex} stays on screen for ${duration.toFixed(1)}s. Split it so captions keep pace with speech.`, cueIndex);
      }
    }
    if (cue.lines.length > 2) {
      add('too-many-lines', 'warn', `Cue ${cueIndex} has ${cue.lines.length} lines. Keep captions to at most 2 lines so they stay in the safe zone.`, cueIndex);
    }
    for (const line of cue.lines) {
      if (line.length > 42) {
        add('line-too-long', 'warn', `Cue ${cueIndex} has a ${line.length}-character line (over 42). Break it into shorter lines.`, cueIndex);
        break;
      }
    }

    const next = cues[i + 1];
    if (next) {
      if (next.start < cue.end) {
        add('overlapping-cues', 'fail', `Cue ${cueIndex} overlaps cue ${next.index ?? i + 2}. End it before the next cue starts.`, cueIndex);
      } else if (next.start - cue.end > 2) {
        add('big-gap', 'info', `Gap of ${(next.start - cue.end).toFixed(1)}s after cue ${cueIndex}. Fine if nobody is speaking; otherwise captions may be missing.`, cueIndex);
      }
    }
  });

  const penalty = issues.reduce(
    (sum, issue) => sum + (issue.severity === 'fail' ? 15 : issue.severity === 'warn' ? 8 : 2),
    0,
  );
  const score = clamp(100 - penalty, 0, 100);
  return {
    cueCount: cues.length,
    maxCps: Math.round(maxCps * 10) / 10,
    score,
    flags: issues,
    issues,
  };
}
