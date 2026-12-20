/**
 * Hook mechanism classification.
 *
 * Deterministic keyword/pattern heuristics: each mechanism has a table of
 * signals with weights. A signal matched inside the first five words earns
 * an early bonus, because a hook mechanism only works if it lands before
 * the viewer decides to swipe. A filler opener ("hey guys, welcome
 * back...") strongly pushes the classification toward throat-clearing
 * unless a very strong mechanism also appears early enough to rescue it.
 */

import { tokenizeWords } from './pacing.js';

export const MECHANISMS = [
  'curiosity-gap',
  'contrarian-claim',
  'stakes-outcome',
  'pattern-interrupt',
  'direct-warning',
  'throat-clearing',
];

const FILLER_OPENER_PATTERN =
  /^\s*(hey guys|hey everyone|hello everyone|hello guys|hi guys|welcome back|welcome to my channel|welcome to|in today's video|in this video|so basically|so,|um+|uh+)\b/i;

/**
 * Detect a filler opener at the very start of the script.
 * @param {string} text
 * @returns {string|null} the matched opener (lowercase), or null
 */
export function detectFillerOpener(text) {
  if (typeof text !== 'string') return null;
  const match = FILLER_OPENER_PATTERN.exec(text);
  return match ? match[1].toLowerCase() : null;
}

// [pattern, weight] — each pattern counts once, at its first match.
const SIGNALS = {
  'curiosity-gap': [
    [/\bwhy\b/i, 2],
    [/\bhow\b/i, 1.2],
    [/\bsecret(s)?\b/i, 3],
    [/\b(nobody|no one)\b/i, 3],
    [/\bwhat happens\b/i, 3],
    [/\bwhat if\b/i, 2.5],
    [/\bhidden\b/i, 2],
    [/\breal reason\b/i, 3],
    [/\btrick\b/i, 1.5],
    [/\byou won'?t believe\b/i, 3],
    [/\bever wondered\b/i, 2.5],
    [/\?/, 2],
  ],
  'contrarian-claim': [
    [/\bstop\b/i, 2.5],
    [/\bwrong\b/i, 2.5],
    [/\bmyth\b/i, 3],
    [/\bnever\b/i, 1.8],
    [/\b(don'?t|do not)\b/i, 2],
    [/\bactually\b/i, 1.5],
    [/\b(lie|lying|lied)\b/i, 3],
    [/\boverrated\b/i, 2.5],
    [/\bquit\b/i, 2],
    [/\binstead\b/i, 1],
  ],
  'stakes-outcome': [
    [/\b(lose|losing|lost)\b/i, 2.5],
    [/\b(costing|costs?|cost)\b/i, 2.5],
    [/\b(win|winning|won)\b/i, 2],
    [/\b(money|cash|dollars?|rupees?|robux|coins?)\b|[$₹€£]/i, 2],
    [/\b(earn|earning)\b/i, 2],
    [/\bsave\b/i, 1.5],
    [/\bresults?\b/i, 1.5],
    [/\bbefore\b[^.!?]*\bafter\b/i, 2.5],
    [/\d/, 1.5],
    [/\b\d+[-\s]*(seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b/i, 2],
    [/\bevery\s+(day|week|month|year)\b/i, 1.5],
    [/\b(double|triple|10x|grow|growth)\b/i, 2],
  ],
  'pattern-interrupt': [
    [/\bwait\b/i, 2.5],
    [/\bpov\b/i, 3],
    [/\bimagine\b/i, 2.5],
    [/\b(shocking|unexpected|unbelievable)\b/i, 2.5],
    [/^\s*(look|listen|watch|check|try)\b/i, 2],
    // Direct second-person address.
    [/\b(you|your)\b/i, 0.6],
  ],
  'direct-warning': [
    [/\bwarning\b/i, 3],
    [/\bmistakes?\b/i, 2.5],
    [/\bavoid\b/i, 2.5],
    [/\b(danger|dangerous)\b/i, 3],
    [/\b(ruin|ruining|ruined)\b/i, 3],
    [/\b(killing|kills|destroy|destroying)\b/i, 2],
    [/\bcareful\b/i, 2],
    [/\bnever do\b/i, 2.5],
  ],
  'throat-clearing': [
    [/\bhey guys\b/i, 4],
    [/\bwelcome back\b/i, 4],
    [/\bwelcome to my channel\b/i, 4],
    [/\bin today'?s video\b/i, 4],
    [/\bin this video\b/i, 3],
    [/\bso basically\b/i, 3],
    [/\b(hello|hey) everyone\b/i, 3],
    [/\blet'?s get started\b/i, 2.5],
    [/\bwe (are|'re) going to talk\b/i, 3],
    [/\b(um+|uh+)\b/i, 2],
  ],
};

// Imperative openers read as a direct command to the viewer.
const COMMAND_OPENERS = new Set([
  'stop', 'wait', 'look', 'listen', 'imagine', 'never', 'watch', 'check',
  'try', 'avoid', 'quit', 'delete', 'throw', 'forget',
]);

function wordIndexAt(text, charIndex) {
  return tokenizeWords(text.slice(0, charIndex)).length;
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Classify the hook mechanism of an opening script.
 *
 * @param {string} text the opening script
 * @returns {{primary:string, confidence:number, signals:string[],
 *   scores:Object<string, number>}}
 *   `scores` maps every mechanism to a 0–100 strength score;
 *   `confidence` is 0–1, based on the margin over the runner-up.
 */
export function classifyHook(text) {
  const script = text === null || text === undefined ? '' : text;
  if (typeof script !== 'string') {
    throw new TypeError(`classifyHook expects a string, got ${typeof script}`);
  }

  const raw = Object.fromEntries(MECHANISMS.map((mechanism) => [mechanism, 0]));
  const earlyRaw = Object.fromEntries(MECHANISMS.map((mechanism) => [mechanism, 0]));
  const found = []; // { mechanism, label, weight }

  for (const mechanism of MECHANISMS) {
    for (const [pattern, weight] of SIGNALS[mechanism]) {
      const match = pattern.exec(script);
      if (!match) continue;
      const atWord = wordIndexAt(script, match.index);
      let effective = weight;
      if (atWord === 0) effective *= 1.4;
      else if (atWord < 5) effective *= 1.25;
      raw[mechanism] += effective;
      if (atWord < 8) earlyRaw[mechanism] += effective;
      found.push({ mechanism, label: match[0].trim(), weight: effective });
    }
  }

  // A direct command as the first word is a pattern interrupt.
  const firstWord = (tokenizeWords(script)[0] ?? '').toLowerCase();
  if (COMMAND_OPENERS.has(firstWord)) {
    raw['pattern-interrupt'] += 2;
    earlyRaw['pattern-interrupt'] += 2;
    found.push({ mechanism: 'pattern-interrupt', label: firstWord, weight: 2 });
  }

  // A filler opener strongly pushes toward throat-clearing, unless a very
  // strong mechanism also lands in the first few words and rescues it.
  const fillerOpener = detectFillerOpener(script);
  if (fillerOpener) {
    const earlyOthers = MECHANISMS.filter(
      (mechanism) => mechanism !== 'throat-clearing',
    ).map((mechanism) => earlyRaw[mechanism]);
    const strongestEarlyOther = Math.max(...earlyOthers);
    const combinedEarlyOther = earlyOthers.reduce((sum, value) => sum + value, 0);
    // A very strong mechanism in the first few words rescues the hook:
    // the filler is still reported, but it no longer decides the class.
    const rescued = strongestEarlyOther >= 6.5 || combinedEarlyOther >= 5.5;
    if (rescued) {
      raw['throat-clearing'] = Math.min(raw['throat-clearing'], 2.5);
    } else {
      raw['throat-clearing'] += 6;
    }
    found.push({
      mechanism: 'throat-clearing',
      label: `filler opener '${fillerOpener}'`,
      weight: rescued ? 2.5 : 6,
    });
  }

  const ranked = [...MECHANISMS].sort((a, b) => raw[b] - raw[a]);
  const primary = ranked[0];
  const primaryRaw = raw[primary];
  const runnerUpRaw = raw[ranked[1]];

  const scores = Object.fromEntries(
    MECHANISMS.map((mechanism) => [mechanism, round(Math.min(100, raw[mechanism] * 10), 1)]),
  );

  if (primaryRaw <= 0) {
    return {
      primary: 'throat-clearing',
      confidence: 0.1,
      signals: ['no strong hook mechanism detected'],
      scores,
    };
  }

  const confidence = round(
    Math.max(0.05, Math.min(0.95, primaryRaw / (primaryRaw + runnerUpRaw + 3))),
    2,
  );
  const signals = found
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 12)
    .map((signal) => `${signal.mechanism}: "${signal.label}"`);

  return { primary, confidence, signals, scores };
}
