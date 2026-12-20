/**
 * Title scoring and variant generation for Shorts (and the first caption
 * line that does the title's job on Reels).
 *
 * A good short-form title front-loads the keyword/mechanism inside the
 * ~40 characters a phone actually shows, carries a curiosity/stakes/
 * warning mechanism, and stays specific. Vague filler ("amazing video
 * about stuff"), ALL-CAPS shouting, and clickbait phrases ("you won't
 * believe... SHOCKING") are penalized: they cost trust and the platform
 * has seen them a million times. Offline and deterministic.
 */

import { getPlatform } from './platforms.js';
import { classifyHook, detectFillerOpener } from './classify.js';
import { tokenizeWords } from './pacing.js';
import { extractKeywords } from './hashtags.js';

const VAGUE_WORDS = new Set([
  'stuff', 'thing', 'things', 'something', 'anything', 'amazing', 'awesome',
  'cool', 'nice', 'great', 'video', 'videos', 'content', 'vlog', 'random',
  'best', 'good', 'fun', 'interesting', 'various', 'misc',
]);

const HYPE_WORDS = new Set([
  'believe', 'shocking', 'unbelievable', 'insane', 'crazy', 'mindblowing',
]);

const FILLER_WORDS = new Set([
  'hey', 'hello', 'hi', 'guys', 'welcome', 'back', 'today', 'todays',
  'channel', 'basically', 'so', 'um', 'uh', 'well', 'okay', 'ok', 'lets',
  'let', 'get', 'started', 'going', 'talk', 'about',
]);

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'of', 'at', 'by', 'for',
  'with', 'to', 'from', 'in', 'out', 'on', 'off', 'over', 'under', 'is',
  'are', 'was', 'were', 'be', 'been', 'i', 'me', 'my', 'we', 'our', 'you',
  'your', 'he', 'she', 'it', 'its', 'they', 'them', 'their', 'this',
  'that', 'these', 'those', 'am', 'have', 'has', 'had', 'do', 'does',
  'did', 'will', 'would', 'can', 'could', 'should', 'as', 'into', 'than',
  'wont', 'dont', 'cant', 'isnt', 'doesnt', 'didnt', 'youre', 'thats',
  'then', 'when', 'while', 'what', 'which', 'who',
]);

// [pattern, risk points] — phrases that promise instead of specifying.
const CLICKBAIT_PATTERNS = [
  [/you won'?t believe/i, 3],
  [/you will not believe/i, 3],
  [/\bshocking\b/i, 2],
  [/\bmind[-\s]?blowing\b/i, 2],
  [/\bunbelievable\b/i, 2],
  [/\bgone wrong\b/i, 2],
  [/\bdoctors hate\b/i, 3],
  [/\bone weird trick\b/i, 3],
  [/\bthey don'?t want you to know\b/i, 3],
  [/\bwatch (till|until) the end\b/i, 2],
  [/\bmust (see|watch)\b/i, 1.5],
  [/\binsane\b/i, 1],
  [/\bcrazy\b/i, 1],
  [/\bsecret(s)?\b/i, 0.5],
  [/!{2,}/, 1],
  [/\?{2,}/, 1],
];

const MECHANISM_BONUS = {
  'curiosity-gap': 18,
  'stakes-outcome': 18,
  'direct-warning': 16,
  'contrarian-claim': 16,
  'pattern-interrupt': 14,
  'throat-clearing': 0,
};

function flag(code, severity, message, fix) {
  return { code, severity, message, fix };
}

function gradeFor(score) {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

function lengthPoints(length) {
  if (length === 0) return 0;
  if (length < 10) return 8;
  if (length < 20) return 16;
  if (length < 30) return 24;
  if (length <= 55) return 30; // sweet spot: full thought, no truncation pain
  if (length <= 70) return 26;
  if (length <= 90) return 20;
  if (length <= 100) return 14;
  return 6;
}

function isKeywordToken(token) {
  const word = token.toLowerCase().replace(/['’]/g, '');
  if (/^\d/.test(word)) return true;
  if (word.length < 3) return false;
  return !STOPWORDS.has(word) && !FILLER_WORDS.has(word) && !VAGUE_WORDS.has(word) && !HYPE_WORDS.has(word);
}

/**
 * Score a title for upload.
 *
 * @param {string} title
 * @param {{platform?:string}} [options] default 'youtube-shorts'
 * @returns {{title:string, platform:string, score:number, grade:string,
 *   length:number, maxChars:number|null, truncationPreview:string,
 *   truncated:boolean, mechanism:object, signals:object,
 *   flags:Array, fixes:string[]}}
 */
export function scoreTitle(title, options = {}) {
  const platform = getPlatform(options?.platform ?? 'youtube-shorts');
  const text = title === null || title === undefined ? '' : String(title);
  const trimmed = text.trim();
  const length = trimmed.length;
  const previewChars = platform.mobileTitlePreviewChars;
  const truncated = length > previewChars;
  const truncationPreview = truncated ? `${trimmed.slice(0, previewChars)}…` : trimmed;
  const mechanism = classifyHook(trimmed);
  const flags = [];

  const tokens = tokenizeWords(trimmed);
  const lowerTokens = tokens.map((t) => t.toLowerCase().replace(/['’]/g, ''));
  const hasNumber = /\d/.test(trimmed);
  const emojiCount = (trimmed.match(/\p{Extended_Pictographic}/gu) ?? []).length;
  const letters = trimmed.match(/[A-Za-z]/g) ?? [];
  const caps = trimmed.match(/[A-Z]/g) ?? [];
  const capsRatio = letters.length === 0
    ? 0
    : Math.round((caps.length / letters.length) * 100) / 100;
  const vagueWords = [...new Set(lowerTokens.filter((t) => VAGUE_WORDS.has(t)))];

  let clickbaitPoints = 0;
  for (const [pattern, points] of CLICKBAIT_PATTERNS) {
    if (pattern.test(trimmed)) clickbaitPoints += points;
  }
  const clickbaitRisk = clickbaitPoints >= 3 ? 'high' : clickbaitPoints >= 1.5 ? 'medium' : 'low';

  const fillerOpener = detectFillerOpener(trimmed);
  const firstKeywordIndex = tokens.findIndex(isKeywordToken);
  const keywordFrontLoaded = !fillerOpener && firstKeywordIndex >= 0 && firstKeywordIndex <= 2;

  const signals = {
    hasNumber,
    emojiCount,
    capsRatio,
    keywordFrontLoaded,
    vagueWords,
    clickbaitRisk,
  };

  if (length === 0) {
    flags.push(flag(
      'empty-title', 'fail',
      'Title is empty.',
      'Write a title that front-loads the topic and the payoff, e.g. "3 Roblox mistakes costing you Robux".',
    ));
    return {
      title: text,
      platform: platform.id,
      score: 0,
      grade: 'F',
      length: 0,
      maxChars: platform.titleMaxChars,
      truncationPreview: '',
      truncated: false,
      mechanism,
      signals,
      flags,
      fixes: flags.map((f) => f.fix),
    };
  }

  let score = lengthPoints(length);

  // Front-loading: the keyword/mechanism must land inside the preview.
  if (keywordFrontLoaded) score += 15;
  else if (!fillerOpener && firstKeywordIndex >= 0 && firstKeywordIndex <= 4) score += 6;

  // Mechanism strength, scaled by how strongly it actually reads.
  const mechanismStrength = Math.min(1, (mechanism.scores[mechanism.primary] ?? 0) / 50);
  score += (MECHANISM_BONUS[mechanism.primary] ?? 0) * mechanismStrength;

  if (hasNumber) score += 10;
  const specificWords = new Set(tokens.filter(isKeywordToken).map((t) => t.toLowerCase()));
  score += Math.min(10, specificWords.size * 2);
  if (/\b(you|your)\b/i.test(trimmed)) score += 5;
  if (/[?:]/.test(trimmed)) score += 4;
  if (emojiCount >= 1 && emojiCount <= 2) score += 2;

  // Penalties.
  if (fillerOpener) {
    score -= 12;
    flags.push(flag(
      'filler-opener', 'warn',
      `Title opens with filler ("${fillerOpener}") instead of the topic — the preview is wasted.`,
      'Start with the keyword, number, or warning itself; greetings belong in the video, not the title.',
    ));
  } else if (!keywordFrontLoaded) {
    flags.push(flag(
      'keyword-not-front-loaded', 'warn',
      'No specific keyword lands in the first few words, so the mobile preview says little.',
      `Move the topic keyword into the first ~${previewChars} characters: "${truncationPreview}".`,
    ));
  }
  if (mechanism.primary === 'throat-clearing') {
    flags.push(flag(
      'no-hook-mechanism', 'warn',
      'No curiosity, stakes, warning, or contrarian mechanism detected — the title describes rather than hooks.',
      'Add a mechanism: a question (why/how), a cost ("costing you..."), a warning, or a number.',
    ));
  }
  if (length < 20) {
    flags.push(flag(
      'title-too-short', 'info',
      `Title is only ${length} characters — probably too vague to promise a payoff.`,
      'Aim for roughly 30–55 characters: topic + mechanism + specific outcome.',
    ));
  } else if (length > 70 && (platform.titleMaxChars === null || length <= platform.titleMaxChars)) {
    flags.push(flag(
      'title-long', 'info',
      `Title is ${length} characters; phones show about ${previewChars}, so the end is cut off in feeds.`,
      `Front-load everything that matters into the first ${previewChars} characters or shorten toward 30–55.`,
    ));
  }
  if (platform.titleMaxChars !== null && length > platform.titleMaxChars) {
    score -= 25;
    flags.push(flag(
      'title-over-limit', 'fail',
      `Title is ${length} characters, over the ${platform.label} limit of ${platform.titleMaxChars} — it will be rejected or cut.`,
      `Cut it to at most ${platform.titleMaxChars} characters, ideally 30–55.`,
    ));
  }
  if (platform.titleMaxChars === null) {
    flags.push(flag(
      'no-title-field', 'info',
      `${platform.label} has no separate title field — this text only works as the first caption line.`,
      'Put this line first in the caption, then follow with detail, CTA, and hashtags.',
    ));
  }
  if (capsRatio > 0.5 && letters.length >= 8) {
    score -= 15;
    flags.push(flag(
      'all-caps', 'warn',
      'Most of the title is ALL CAPS, which reads as shouting and spam.',
      'Use normal sentence case; cap at most one short emphasis word.',
    ));
  } else if (capsRatio > 0.3 && letters.length >= 8) {
    score -= 8;
    flags.push(flag(
      'excessive-caps', 'info',
      'A large share of the title is capitalized, which can read as clickbait.',
      'Keep capitalization to names and at most one emphasis word.',
    ));
  }
  if (clickbaitRisk === 'high') {
    score -= 20;
    flags.push(flag(
      'clickbait-high', 'warn',
      'Strong clickbait phrasing ("you won\'t believe", "SHOCKING", ...) promises instead of specifying and erodes trust.',
      'Replace the tease with the specific topic and outcome the video actually delivers.',
    ));
  } else if (clickbaitRisk === 'medium') {
    score -= 10;
    flags.push(flag(
      'clickbait-medium', 'info',
      'Some clickbait phrasing detected; it may lift curiosity but risks feeling like a tease.',
      'Swap hype words for a concrete detail, number, or outcome.',
    ));
  }
  if (emojiCount > 2) {
    score -= Math.min(12, (emojiCount - 2) * 4);
    flags.push(flag(
      'too-many-emoji', 'info',
      `${emojiCount} emoji crowd the title and eat preview characters.`,
      'Keep at most 1–2 emoji, placed after the keyword.',
    ));
  }
  if (vagueWords.length > 0) {
    score -= Math.min(18, vagueWords.length * 6);
    flags.push(flag(
      'vague-words', 'warn',
      `Vague words (${vagueWords.join(', ')}) tell the viewer nothing specific.`,
      'Replace vague words with the actual topic, number, or outcome.',
    ));
  }
  if (!hasNumber && mechanism.primary !== 'curiosity-gap') {
    flags.push(flag(
      'no-number', 'info',
      'No number in the title; numbers make the payoff concrete and scannable.',
      'Add a specific number if the video honestly has one (3 mistakes, 30 days, 10,000 Robux).',
    ));
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return {
    title: text,
    platform: platform.id,
    score,
    grade: gradeFor(score),
    length,
    maxChars: platform.titleMaxChars,
    truncationPreview,
    truncated,
    mechanism,
    signals,
    flags,
    fixes: [...new Set(flags.map((f) => f.fix))],
  };
}

function cleanPhrase(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim();
}

function capPhrase(phrase, maxChars) {
  if (phrase.length <= maxChars) return phrase;
  const cut = phrase.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 8 ? cut.slice(0, lastSpace) : cut).trim();
}

function capitalize(text) {
  return text.length === 0 ? text : text[0].toUpperCase() + text.slice(1);
}

const PROPER_NOUNS = {
  roblox: 'Roblox', youtube: 'YouTube', instagram: 'Instagram',
  javascript: 'JavaScript', python: 'Python', iphone: 'iPhone', ai: 'AI',
};

function properCase(text) {
  return text.replace(/[A-Za-z]+/g, (word) => PROPER_NOUNS[word.toLowerCase()] ?? word);
}

function lowerFirst(text) {
  // Keep acronyms / proper nouns that start with two capitals intact.
  if (/^[A-Z][A-Z]/.test(text)) return text;
  return text.length === 0 ? text : text[0].toLowerCase() + text.slice(1);
}

/**
 * Generate exactly five title variants, one per style, sorted by score.
 *
 * @param {{hook?:string, hookText?:string, topic?:string, niche?:string,
 *   platform?:string}} input
 * @returns {Array<{title:string, style:string, score:number, grade:string,
 *   flags:Array}>}
 */
export function generateTitleVariants(input = {}) {
  const opts = typeof input === 'string' ? { hook: input } : (input ?? {});
  const hook = cleanPhrase(opts.hook ?? opts.hookText ?? '');
  const platform = opts.platform ?? 'youtube-shorts';

  let subject = cleanPhrase(opts.topic ?? '');
  if (!subject && hook) {
    // Derive a subject from the hook's content keywords.
    const mechanismWords = new Set([
      'mistake', 'mistakes', 'secret', 'secrets', 'nobody', 'talks', 'talk',
      'costing', 'avoid', 'warning', 'wrong', 'hidden', 'trick', 'tricks',
      'believe', 'shocking', 'actually', 'instead', 'ruin', 'ruining',
    ]);
    const keywords = extractKeywords(hook)
      .filter((word) => !mechanismWords.has(word))
      .slice(0, 3);
    subject = keywords.join(' ');
  }
  if (!subject && typeof opts.niche === 'string' && opts.niche.trim()) {
    subject = cleanPhrase(opts.niche);
  }
  if (!subject) subject = 'this';
  subject = capPhrase(subject, 42);

  const subjectMid = properCase(lowerFirst(subject));
  const hookCore = hook ? capPhrase(hook.replace(/^(hey guys|welcome back)[,!\s]*/i, ''), 72) : '';
  // Templates that add "mistake(s)" use the subject without its own
  // trailing mistake(s), so "Roblox mistakes" never doubles up. With no
  // real subject, the fragments drop the subject entirely.
  const base = subjectMid.replace(/\s*mistakes?$/, '').trim();
  const hasSubject = base !== '' && base !== 'this';

  const templates = [
    {
      style: 'curiosity',
      title: hookCore && /^(why|how|what)\b/i.test(hookCore)
        ? `${capitalize(hookCore)}?`
        : `Why nobody talks about ${hasSubject ? subjectMid : 'this'}`,
    },
    {
      style: 'stakes',
      title: hasSubject
        ? `This ${base} mistake is costing you every week`
        : 'This mistake is costing you every week',
    },
    {
      style: 'contrarian',
      title: `Everything you know about ${hasSubject ? subjectMid : 'this'} is wrong`,
    },
    {
      style: 'list-number',
      title: hasSubject
        ? `3 ${base} mistakes you can fix today`
        : '3 mistakes you can fix today',
    },
    {
      style: 'direct-warning',
      title: hasSubject
        ? `Warning: avoid this ${base} mistake`
        : 'Warning: avoid this mistake',
    },
  ];

  const deduped = templates.map(({ style, title }) => ({
    style,
    title: capPhrase(title, 100),
  }));

  return deduped
    .map(({ style, title }, index) => {
      const scored = scoreTitle(title, { platform });
      return {
        title,
        style,
        score: scored.score,
        grade: scored.grade,
        flags: scored.flags,
        _index: index,
      };
    })
    .sort((a, b) => b.score - a.score || a._index - b._index)
    .map(({ _index, ...variant }) => variant);
}
