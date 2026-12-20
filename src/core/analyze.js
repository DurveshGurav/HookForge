/**
 * HookForge core analyzer.
 *
 * Fully deterministic and offline: the same input always produces the same
 * report. Scoring combines mechanism classification, pacing, clarity
 * (clutter penalties), payoff clues, specificity, and caption safe-zone
 * safety, weighted by the chosen preset.
 */

import { classifyHook, detectFillerOpener } from './classify.js';
import { analyzePacing, tokenizeWords } from './pacing.js';
import { getPreset } from './presets.js';
import { CAPTION_PLACEMENTS, canonicalPlatform, checkSafeZone } from './safezone.js';

export const VERSION = '1.1.0';
export const SCHEMA_VERSION = '1.0.0';

const MECHANISM_BASE = {
  'curiosity-gap': 75,
  'contrarian-claim': 80,
  'stakes-outcome': 78,
  'pattern-interrupt': 72,
  'direct-warning': 78,
  'throat-clearing': 14,
};

const PASSIVE_RAMP_UPS = [
  /\bwe (are|'re) going to\b/i,
  /\bi wanted to talk about\b/i,
  /\bi want to talk about\b/i,
  /\bin today'?s video\b/i,
  /\bin this video\b/i,
  /\blet'?s get started\b/i,
  /\btoday we (are|'re) going to\b/i,
  /\bbefore we (start|begin)\b/i,
];

const VAGUE_WORDS = [
  'stuff', 'things', 'thing', 'very', 'really', 'amazing', 'awesome',
  'great', 'good', 'some', 'something', 'anything', 'whatever', 'just',
];

const GENERIC_WORDS = new Set([
  'guys', 'everyone', 'welcome', 'back', 'channel', 'video', 'today',
  'going', 'talk', 'talking', 'basically', 'started', 'start', 'watch',
  'watching', 'subscribe', 'like', 'comment', 'share', 'follow', 'hey', 'hello', 'hi',
  "today's", 'today’s',
]);

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'at', 'for',
  'with', 'is', 'are', 'was', 'were', 'be', 'been', 'it', 'its', "it's",
  'this', 'that', 'these', 'those', 'i', 'you', 'your', 'my', 'me', 'we',
  'they', 'he', 'she', 'how', 'why', 'what', 'when', 'where', 'who', 'do',
  'does', 'did', 'will', 'can', 'could', 'should', 'would', 'if', 'so',
  'as', 'by', 'from', 'about', 'into', 'than', 'then', 'there', 'here',
]);

const RESULT_PATTERNS = [
  /\b(fix|fixes|fixed|solve|solves)\b/i,
  /\b(save|saves|earn|earns|win|wins|grow|grows|double|triple)\b/i,
  /\b(lose|losing|costing|costs|ruin|ruining|destroy|killing)\b/i,
  /\b(results?|transform|change|changes|improve|boost)\b/i,
  /\b(instantly|immediately|overnight)\b/i,
];

function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function gradeFor(score) {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

function tierFor(score) {
  if (score >= 70) return 'strong';
  if (score >= 45) return 'mediocre';
  return 'weak';
}

function findVagueWords(words) {
  const lower = words.map((word) => word.toLowerCase());
  return VAGUE_WORDS.filter((vague) => lower.includes(vague));
}

function contentWords(words) {
  const seen = new Set();
  const content = [];
  for (const word of words) {
    const lower = word.toLowerCase();
    if (STOPWORDS.has(lower) || GENERIC_WORDS.has(lower)) continue;
    if (VAGUE_WORDS.includes(lower)) continue;
    if (lower.length < 3 && !/\d/.test(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    content.push(word);
  }
  return content;
}

function hasPayoffClue(text) {
  return (
    /\d/.test(text) ||
    /\b(by the end|watch till|watch until|at the end|till the end)\b/i.test(text) ||
    RESULT_PATTERNS.some((pattern) => pattern.test(text)) ||
    /\bhow to\b/i.test(text)
  );
}

function scoreHookStrength(text, mechanism, clutter) {
  if (!text) return 0;
  const primaryRaw = (mechanism.scores[mechanism.primary] ?? 0) / 10;
  if (mechanism.primary === 'throat-clearing') {
    // More throat-clearing signal means a weaker hook, not a stronger one.
    return clampScore(14 - Math.min(6, primaryRaw / 3));
  }
  const factor = 0.45 + 0.55 * Math.min(1, primaryRaw / 7);
  let score = MECHANISM_BASE[mechanism.primary] * factor;
  const supporting = Object.entries(mechanism.scores).filter(
    ([name, value]) => name !== mechanism.primary && name !== 'throat-clearing' && value >= 30,
  ).length;
  score += Math.min(9, supporting * 6);
  const firstWord = (tokenizeWords(text)[0] ?? '').toLowerCase();
  if (
    ['why', 'how', 'stop', 'wait', 'warning', 'pov', 'imagine', 'never', 'look', 'listen'].includes(
      firstWord,
    )
  ) {
    score += 5;
  }
  if (clutter.fillerOpener) score -= 18;
  if (clutter.vagueOpening) score -= 8;
  return clampScore(Math.min(96, score));
}

function scorePacing(pacing, preset) {
  if (pacing.wordCount === 0) return 0;
  const { rushedWps, sluggishWps } = preset.thresholds;
  const center = Math.max(2.3, Math.min(3.2, (rushedWps + sluggishWps) / 2 - 0.3));
  let score = 95 - Math.abs(pacing.wordsPerSecond - center) * 28;
  if (pacing.status === 'rushed') {
    score -= (pacing.wordsPerSecond - rushedWps) * 12;
  } else if (pacing.status === 'sluggish') {
    score -= (sluggishWps - pacing.wordsPerSecond) * 18;
  }
  return clampScore(Math.max(5, score));
}

function analyzeClutter(text, words) {
  const fillerOpener = detectFillerOpener(text);
  const passiveRampUp = PASSIVE_RAMP_UPS.some((pattern) => pattern.test(text));
  const vagueOpening =
    /^\s*it\b/i.test(text) ||
    /^\s*(this|that)\s+(is|was|are|were|will|can|could|just|really|actually)\b/i.test(text);
  const vagueWords = findVagueWords(words);
  const commas = (text.match(/,/g) ?? []).length;
  const conjunctions = (text.match(/\b(and|but|because|which|while|although)\b/gi) ?? []).length;
  const tooManyClauses = commas >= 2 || conjunctions >= 3;
  const capsWords = words.filter((word) => word.length >= 3 && word === word.toUpperCase());
  const allCaps = capsWords.length >= 3 && capsWords.length / Math.max(1, words.length) > 0.5;
  return { fillerOpener, passiveRampUp, vagueOpening, vagueWords, tooManyClauses, allCaps };
}

function scoreClarity(text, words, clutter) {
  if (!text) return 0;
  let score = 88;
  if (clutter.fillerOpener) score -= 25;
  if (clutter.passiveRampUp) score -= 20;
  if (clutter.vagueOpening) score -= 15;
  score -= Math.min(18, clutter.vagueWords.length * 6);
  if (clutter.tooManyClauses) score -= 12;
  if (clutter.allCaps) score -= 8;
  if (words.length > 22) score -= 10;
  else if (words.length > 16) score -= 5;
  return clampScore(score);
}

function scorePayoff(text) {
  if (!text) return 0;
  let score = 10;
  if (/\d/.test(text)) score += 22;
  if (/\b(by the end|watch till|watch until|at the end|till the end)\b/i.test(text)) score += 25;
  const resultHits = RESULT_PATTERNS.filter((pattern) => pattern.test(text)).length;
  if (resultHits > 0) score += 18 + Math.min(16, (resultHits - 1) * 8);
  if (/\bhow to\b/i.test(text)) score += 30;
  else if (/\b(show|teach) you\b/i.test(text)) score += 12;
  if (/\?/.test(text)) score += 10;
  if (
    /\b\d+[-\s]*(seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b/i.test(text) ||
    /\bevery\s+(day|week|month|year)\b/i.test(text)
  ) {
    score += 14;
  }
  if (/[$₹€£]|\b(money|robux|dollars?|rupees?)\b/i.test(text)) score += 8;
  return clampScore(Math.min(95, score));
}

function scoreSpecificity(text, words, clutter) {
  if (!text) return 0;
  let score = 22;
  score += Math.min(18, contentWords(words).length * 3);
  if (/\d/.test(text)) score += 22;
  if (
    /\b\d+[-\s]*(seconds?|minutes?|hours?|days?|weeks?|months?|years?|%|x)\b/i.test(text) ||
    /\bevery\s+(day|week|month|year)\b/i.test(text) ||
    /[$₹€£]|\b(money|robux|dollars?|rupees?)\b/i.test(text)
  ) {
    score += 14;
  }
  const capitalizedMidSentence = words
    .slice(1)
    .filter((word) => /^[A-Z][a-z]+$/.test(word) && word !== 'I');
  score += Math.min(16, capitalizedMidSentence.length * 8);
  score -= Math.min(18, clutter.vagueWords.length * 6);
  return clampScore(Math.min(95, Math.max(5, score)));
}

/**
 * Extract a short topic phrase from the script so rewrites stay about the
 * creator's actual subject instead of being generic templates.
 */
function extractTopic(text, words) {
  if (!text) return 'your idea';

  const cleanPhrase = (phrase) =>
    phrase
      .replace(/[.!?,;:]+$/g, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 5)
      .join(' ');

  // "how to make pasta at home easily" -> "pasta at home"
  const howTo = /\bhow to\s+\w+\s+(.+?)(?:[.!?]|$)/i.exec(text);
  if (howTo) {
    const object = cleanPhrase(howTo[1].replace(/\b(easily|quickly|fast|simply)\b/gi, ''));
    if (contentWords(tokenizeWords(object)).length > 0) return object;
  }

  // "this 3-second coding trick" / "this Roblox mistake"
  const demonstrative = /\bthis\s+(?:\d+[-\s]\w+\s+)?([A-Za-z][\w']*(?:\s+[A-Za-z][\w']*)?)/i.exec(text);
  if (demonstrative) {
    const phrase = cleanPhrase(demonstrative[1]);
    const phraseWords = tokenizeWords(phrase);
    if (
      phraseWords.length > 0 &&
      contentWords(phraseWords).length === phraseWords.length &&
      !/^(is|was|will|can)$/i.test(phraseWords[0])
    ) {
      return phrase;
    }
  }

  // "talk about X" — only when X is a real topic, not "some stuff".
  const about = /\b(?:talk|speak) about\s+(.+?)(?:[.!?]|$)/i.exec(text);
  if (about) {
    const object = cleanPhrase(about[1]);
    if (contentWords(tokenizeWords(object)).length > 0) return object;
  }

  // A capitalized name mid-sentence plus the following content word.
  for (let i = 1; i < words.length; i += 1) {
    if (/^[A-Z][a-z]+$/.test(words[i]) && words[i] !== 'I') {
      const next = words[i + 1];
      if (next && contentWords([next]).length > 0) return `${words[i]} ${next}`;
      return words[i];
    }
  }

  const content = contentWords(words).filter(
    (word) =>
      !/^(stop|wait|why|nobody|secret|warning|mistake|mistakes|avoid|ruin|ruining|pov|finally|fix|fixes|look|listen|imagine|never|actually|wrong|myth|results?|seconds?|minutes?|hours?|days?|weeks?|months?|years?)$/i.test(
        word,
      ) && !/^\d/.test(word),
  );
  if (content.length > 0) return content.slice(0, 2).join(' ');
  return 'your next video';
}

const REWRITE_TEMPLATES = {
  'curiosity-gap': (topic, number) => ({
    text: `Why does nobody talk about ${topic}? Watch what happens next.`,
    rationale: `Opens a curiosity gap around ${topic} and promises the answer is coming, so viewers stay to close the loop.`,
  }),
  'contrarian-claim': (topic) => ({
    text: `Stop getting ${topic} wrong — here's what actually works.`,
    rationale: `Contradicts what viewers think they know about ${topic}, creating tension they need resolved.`,
  }),
  'stakes-outcome': (topic, number) => ({
    text: number
      ? `${capitalize(topic)} can cost you ${number} — here's the fix before it does.`
      : `${capitalize(topic)} can cost you more than you think — here's the fix.`,
    rationale: `Puts a concrete cost on ${topic} up front, so the payoff feels urgent rather than optional.`,
  }),
  'pattern-interrupt': (topic) => ({
    text: `Wait — look at ${topic} before you scroll past it.`,
    rationale: `Breaks the scroll pattern with a direct command, then points at ${topic} as the thing worth stopping for.`,
  }),
  'direct-warning': (topic) => ({
    text: `Warning: don't make this mistake with ${topic} — it ruins the result.`,
    rationale: `Frames ${topic} as a risk to avoid, which viewers watch to protect themselves from.`,
  }),
};

function capitalize(phrase) {
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

function buildRewrites(text, words, mechanism) {
  const topic = extractTopic(text, words);
  const number = (text.match(/[$₹€£]\s?\d[\d,]*|\b\d{1,3}(?:,\d{3})+\b|\b\d+\s*(?:dollars?|rupees?|robux|coins?|%)/i) ?? [null])[0];

  let mechanisms;
  if (mechanism.primary === 'throat-clearing') {
    mechanisms = ['curiosity-gap', 'contrarian-claim', 'stakes-outcome'];
  } else {
    mechanisms = [mechanism.primary];
    for (const candidate of ['curiosity-gap', 'stakes-outcome', 'contrarian-claim', 'direct-warning']) {
      if (mechanisms.length >= 3) break;
      if (!mechanisms.includes(candidate)) mechanisms.push(candidate);
    }
  }

  return mechanisms.map((name) => {
    const rewrite = REWRITE_TEMPLATES[name](topic, number);
    return { mechanism: name, text: rewrite.text, rationale: rewrite.rationale };
  });
}

function buildFlags({ text, words, mechanism, pacing, clutter, subScores, safeZone }) {
  const flags = [];
  const add = (code, severity, message) => flags.push({ code, severity, message });

  if (!text) {
    add('empty-input', 'critical', 'No hook text provided — there is nothing to hook a viewer with.');
  } else {
    if (clutter.fillerOpener) {
      add(
        'filler-opener',
        mechanism.primary === 'throat-clearing' ? 'critical' : 'warn',
        `Opens with filler ("${clutter.fillerOpener}") instead of a hook — viewers decide in the first seconds.`,
      );
    }
    if (mechanism.primary === 'throat-clearing') {
      add(
        'throat-clearing',
        'warn',
        'The opening reads as throat-clearing (greeting / setup) rather than a hook mechanism.',
      );
    }
    if (clutter.passiveRampUp) {
      add(
        'passive-ramp-up',
        'warn',
        'Contains a passive ramp-up ("we are going to…", "in today\'s video…") that delays the actual hook.',
      );
    }
    if (clutter.vagueOpening) {
      add(
        'vague-opening',
        'warn',
        'Opens with a vague pronoun (it/this/that) before naming the subject, so viewers do not know what this is about.',
      );
    }
    if (!hasPayoffClue(text) || subScores.payoff < 35) {
      add(
        'missing-payoff',
        'warn',
        'No payoff clue in the opening — no number, result, deadline, or "by the end" promise to watch for.',
      );
    }
    if (clutter.vagueWords.length > 0) {
      add(
        'vague-language',
        clutter.vagueWords.length >= 2 ? 'warn' : 'info',
        `Vague words (${clutter.vagueWords.join(', ')}) weaken the hook — replace them with specifics.`,
      );
    }
    if (subScores.specificity < 30) {
      add(
        'no-specifics',
        'info',
        'Few concrete specifics (numbers, timeframes, named things) — specific hooks feel more credible.',
      );
    }
    if (clutter.tooManyClauses) {
      add(
        'too-many-clauses',
        'warn',
        'Too many clauses for an opening line — one idea per hook is easier to follow at speed.',
      );
    }
    if (clutter.allCaps) {
      add('all-caps', 'info', 'Mostly ALL-CAPS reads as shouting and is harder to read in captions.');
    }
    if (words.length > 22) {
      add(
        'opening-too-long',
        'warn',
        `Opening is ${words.length} words — long for the first 5 seconds; front-load the hook and cut the rest.`,
      );
    }
    if (pacing.status === 'rushed') {
      add(
        'rushed-pacing',
        'warn',
        `Pacing is rushed at ${pacing.wordsPerSecond} words/sec — viewers may not absorb the hook.`,
      );
    } else if (pacing.status === 'sluggish') {
      add(
        'sluggish-pacing',
        'warn',
        `Pacing is sluggish at ${pacing.wordsPerSecond} words/sec — dead air invites a swipe.`,
      );
    }
  }

  for (const violation of safeZone.violations) {
    add('safe-zone-violation', violation.severity, violation.message);
  }
  return flags;
}

function buildRecommendations({ text, mechanism, pacing, preset, flags, overallScore }) {
  const recommendations = [];
  const push = (tip) => {
    if (tip && !recommendations.includes(tip)) recommendations.push(tip);
  };
  const codes = new Set(flags.map((flag) => flag.code));

  if (codes.has('empty-input')) {
    push('Write the exact first line you will say in seconds 0–5, then analyze that.');
  }
  if (codes.has('filler-opener') || codes.has('throat-clearing')) {
    push('Cut the greeting and open directly with the claim, question, or warning — greet later if at all.');
  }
  if (codes.has('passive-ramp-up')) {
    push('Delete the ramp-up ("we are going to talk about…") and state the topic as a hook instead.');
  }
  if (codes.has('vague-opening')) {
    push('Name the subject in the first few words instead of opening with it/this/that.');
  }
  if (codes.has('missing-payoff')) {
    push('Add a payoff clue: a number, a result, a timeframe, or a "by the end" promise.');
  }
  if (codes.has('vague-language') || codes.has('no-specifics')) {
    push('Swap vague words for a number, timeframe, or named thing viewers can picture.');
  }
  if (codes.has('too-many-clauses') || codes.has('opening-too-long')) {
    push('Split the opening into one short line; move extra clauses after the hook lands.');
  }
  if (codes.has('rushed-pacing')) {
    const targetWords = Math.max(5, Math.round(2.7 * pacing.durationSeconds));
    push(`Cut the opening to about ${targetWords} words for ${pacing.durationSeconds}s, or slow the delivery.`);
  }
  if (codes.has('sluggish-pacing') && text) {
    push('Tighten pauses and add a concrete detail early so the first seconds feel denser.');
  }
  if (codes.has('safe-zone-violation')) {
    push('Move captions toward the safe center, clear of the top bar, right button stack, and bottom title area.');
  }
  if (codes.has('all-caps')) {
    push('Use sentence case for captions; reserve caps for one emphasized word at most.');
  }
  if (overallScore >= 70 && text) {
    push(`Keep the ${mechanism.primary} mechanism — test one rewrite variant against this opening.`);
  }
  push(preset.tips[0]);
  if (recommendations.length < 2) push(preset.tips[1]);

  return recommendations.slice(0, 6);
}

function parseInput(input, options) {
  const opts = options ?? {};
  if (typeof opts !== 'object' || Array.isArray(opts)) {
    throw new TypeError('analyzeHook options must be an object');
  }

  let text = '';
  let inputObject = {};
  if (typeof input === 'string') {
    text = input;
  } else if (input === null || input === undefined) {
    text = '';
  } else if (typeof input === 'object' && !Array.isArray(input)) {
    inputObject = input;
    const rawText = input.text ?? input.script ?? '';
    if (typeof rawText !== 'string') {
      throw new TypeError(`Hook text must be a string, got ${typeof rawText}`);
    }
    text = rawText;
  } else {
    throw new TypeError(
      'analyzeHook input must be a string or an object { text|script, durationSeconds, captionBox, platform }',
    );
  }

  return {
    text: text.trim(),
    presetId: opts.preset ?? inputObject.preset ?? 'talking-head',
    platform: opts.platform ?? inputObject.platform ?? 'youtube-shorts',
    durationSeconds: opts.durationSeconds ?? inputObject.durationSeconds,
    captionBox: opts.captionBox ?? inputObject.captionBox ?? { ...CAPTION_PLACEMENTS['safe-center'] },
  };
}

/**
 * Analyze a short-form video hook (the first 0–5 seconds).
 *
 * @param {string|{text?:string, script?:string, durationSeconds?:number,
 *   captionBox?:object, platform?:string, preset?:string}} input
 *   the opening script, or an object carrying it plus optional settings
 * @param {{preset?:string, durationSeconds?:number, captionBox?:object,
 *   platform?:string}} [options]
 *   preset defaults to "talking-head", platform to "youtube-shorts";
 *   options override fields on the input object. Without a captionBox,
 *   the "safe-center" placement is assumed.
 * @returns {object} the hook report (see schemas/hook-report.schema.json)
 */
export function analyzeHook(input, options = {}) {
  const parsed = parseInput(input, options);
  const preset = getPreset(parsed.presetId);
  const platform = canonicalPlatform(parsed.platform);
  const { text } = parsed;
  const words = tokenizeWords(text);

  const mechanism = classifyHook(text);
  const pacing = analyzePacing(text, {
    durationSeconds: parsed.durationSeconds,
    thresholds: preset.thresholds,
  });
  const safeZone = checkSafeZone(parsed.captionBox, platform);
  const clutter = analyzeClutter(text, words);

  const subScores = {
    hookStrength: scoreHookStrength(text, mechanism, clutter),
    pacing: scorePacing(pacing, preset),
    clarity: scoreClarity(text, words, clutter),
    payoff: scorePayoff(text),
    specificity: scoreSpecificity(text, words, clutter),
    safeZone: safeZone.score,
  };

  const overallScore = clampScore(
    Object.entries(preset.weights).reduce(
      (sum, [key, weight]) => sum + subScores[key] * weight,
      0,
    ),
  );

  const flags = buildFlags({ text, words, mechanism, pacing, clutter, subScores, safeZone });
  const recommendations = buildRecommendations({
    text,
    mechanism,
    pacing,
    preset,
    flags,
    overallScore,
  });
  const rewrites = buildRewrites(text, words, mechanism);

  return {
    schemaVersion: SCHEMA_VERSION,
    overallScore,
    grade: gradeFor(overallScore),
    tier: tierFor(overallScore),
    input: { text, preset: preset.id, platform },
    mechanism,
    pacing,
    subScores,
    flags,
    recommendations,
    rewrites,
    safeZone,
    meta: { tool: 'hookforge', version: VERSION, deterministic: true, preset: preset.id },
  };
}
