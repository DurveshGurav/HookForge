/**
 * Caption / description checking and building for Shorts and Reels.
 *
 * The first line is the title on Reels and the preview on Shorts, so it
 * must hook, not greet. After that: readable line breaks, one clear CTA,
 * platform-correct link handling (clickable on YouTube, dead text on
 * Instagram — send people to the bio instead), and a focused hashtag
 * block. Offline and deterministic.
 */

import { getPlatform } from './platforms.js';
import { classifyHook, detectFillerOpener } from './classify.js';
import { tokenizeWords } from './pacing.js';
import { generateHashtags } from './hashtags.js';

const CTA_PATTERN =
  /\b(subscribe|follow|comment|share|save this|save for later|like this|hit like|tap like|turn on notifications|link in bio|check the link|join us|download|watch till the end|watch until the end)\b/gi;

const LINK_PATTERN = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
const MENTION_PATTERN = /@[\p{L}\p{N}_.]+/gu;
const HASHTAG_PATTERN = /#[\p{L}\p{N}_]+/gu;

function flag(code, severity, message, fix) {
  return { code, severity, message, fix };
}

function fixesFrom(flags) {
  return [...new Set(flags.map((f) => f.fix).filter(Boolean))];
}

function findAll(text, pattern, clean = (m) => m) {
  return [...text.matchAll(pattern)].map((m) => clean(m[0]));
}

function dedupeCaseInsensitive(values) {
  const seen = new Set();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isHookLikeLine(line) {
  if (!line || line.length < 12) return false;
  if (detectFillerOpener(line)) return false;
  if (/^(check out|link in bio|follow|subscribe)\b/i.test(line)) return false;
  const mechanism = classifyHook(line);
  if (mechanism.primary !== 'throat-clearing') return true;
  // A specific, concrete statement can still hook without a named mechanism.
  const contentWords = tokenizeWords(line).filter((w) => w.length >= 4);
  return contentWords.length >= 5 && /\d/.test(line);
}

/**
 * Check a caption/description against platform guidance.
 *
 * @param {string} text
 * @param {{platform?:string, keywords?:string[]}} [options]
 * @returns {{platform:string, score:number, charCount:number,
 *   charLimit:number, overLimit:boolean, firstLine:string,
 *   firstLineHasHook:boolean, hasCTA:boolean, ctas:string[], links:string[],
 *   mentions:string[], hashtags:string[], lineCount:number,
 *   flags:Array, fixes:string[]}}
 */
export function checkCaption(text, options = {}) {
  const platform = getPlatform(options?.platform ?? 'youtube-shorts');
  const caption = text === null || text === undefined ? '' : String(text);
  const charCount = caption.length;
  const charLimit = platform.captionMaxChars;
  const overLimit = charCount > charLimit;
  const lines = caption === '' ? [] : caption.split('\n');
  const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean);
  const firstLine = nonEmptyLines[0] ?? '';
  const firstLineHasHook = isHookLikeLine(firstLine);
  const ctas = dedupeCaseInsensitive(findAll(caption, CTA_PATTERN));
  const links = findAll(caption, LINK_PATTERN, (m) => m.replace(/[.,!?;:)\]]+$/, ''));
  const mentions = dedupeCaseInsensitive(findAll(caption, MENTION_PATTERN));
  const hashtags = findAll(caption, HASHTAG_PATTERN);
  const flags = [];

  const base = {
    platform: platform.id,
    charCount,
    charLimit,
    overLimit,
    firstLine,
    firstLineHasHook,
    hasCTA: ctas.length > 0,
    ctas,
    links,
    mentions,
    hashtags,
    lineCount: lines.length,
  };

  if (caption.trim() === '') {
    flags.push(flag(
      'empty-caption', 'fail',
      'Caption is empty — the first line is prime preview space on both platforms.',
      'Open with the hook, add a short value section, one CTA, and focused hashtags.',
    ));
    return { ...base, score: 0, flags, fixes: fixesFrom(flags) };
  }

  let penalty = 0;

  if (overLimit) {
    penalty += 40;
    flags.push(flag(
      'caption-over-limit', 'fail',
      `Caption is ${charCount} characters, over the ${platform.label} limit of ${charLimit} — it will be rejected or truncated.`,
      `Cut at least ${charCount - charLimit} characters, keeping the hook line, CTA, and hashtags.`,
    ));
  }

  if (!firstLineHasHook) {
    penalty += 20;
    flags.push(flag(
      'first-line-no-hook', 'warn',
      `First line ("${firstLine.slice(0, 60)}") does not read as a hook — it is the title/preview viewers decide on.`,
      'Make the first line a question, warning, number, or outcome, e.g. "3 mistakes costing you Robux every week".',
    ));
  }
  if (firstLine.length > 125) {
    penalty += 10;
    flags.push(flag(
      'first-line-too-long', 'info',
      `First line is ${firstLine.length} characters; feeds truncate it long before the end.`,
      'Keep the first line under ~125 characters and move detail below a line break.',
    ));
  }

  if (ctas.length === 0) {
    penalty += 15;
    flags.push(flag(
      'no-cta', 'warn',
      'No call to action found (follow/subscribe/comment/save/share).',
      platform.id === 'instagram-reels'
        ? 'Add one CTA, e.g. "Follow for more" or "Save this for later".'
        : 'Add one CTA, e.g. "Subscribe for more" or "Comment your take below".',
    ));
  } else if (ctas.length > 3) {
    penalty += 6;
    flags.push(flag(
      'too-many-ctas', 'info',
      `${ctas.length} different CTAs compete with each other; viewers do none of them.`,
      'Pick the one action that matters most for this video and cut the rest.',
    ));
  }

  if (links.length > 0 && !platform.linksClickable) {
    penalty += 15;
    flags.push(flag(
      'links-not-clickable', 'warn',
      `Links in ${platform.label} captions are not clickable (${links.join(', ')}) — viewers cannot tap them.`,
      'Move the link to your bio and say "link in bio" in the caption instead.',
    ));
  }

  const { min, max } = platform.hashtagRecommended;
  if (hashtags.length > platform.hashtagMax) {
    penalty += 15;
    flags.push(flag(
      'too-many-hashtags', 'fail',
      `${hashtags.length} hashtags exceeds the ${platform.label} maximum of ${platform.hashtagMax}.`,
      `Cut to at most ${platform.hashtagMax}, ideally ${min}–${max} focused tags.`,
    ));
  } else if (hashtags.length > max) {
    penalty += 8;
    flags.push(flag(
      'hashtags-above-recommended', 'info',
      `${hashtags.length} hashtags is above the recommended ${min}–${max} for ${platform.label}.`,
      `Trim to the ${min}–${max} most relevant hashtags.`,
    ));
  } else if (hashtags.length === 0) {
    penalty += 5;
    flags.push(flag(
      'no-hashtags', 'info',
      'No hashtags — the platform gets no topic signal from the caption.',
      `Add ${min}–${max} hashtags across broad, niche, and specific tiers.`,
    ));
  }

  if (mentions.length > 10) {
    penalty += 15;
    flags.push(flag(
      'too-many-mentions', 'warn',
      `${mentions.length} mentions reads as mention-spam and can hurt reach.`,
      'Mention only accounts actually in or credited by the video.',
    ));
  } else if (mentions.length > 5) {
    penalty += 8;
    flags.push(flag(
      'many-mentions', 'info',
      `${mentions.length} mentions is a lot for one caption.`,
      'Keep mentions to accounts actually featured or credited.',
    ));
  }

  const longestLine = Math.max(0, ...nonEmptyLines.map((l) => l.length));
  const avgLineLength = nonEmptyLines.length === 0
    ? 0
    : nonEmptyLines.reduce((sum, l) => sum + l.length, 0) / nonEmptyLines.length;
  if (longestLine > 300 || (charCount > 500 && nonEmptyLines.length <= 2) || avgLineLength > 200) {
    penalty += 12;
    flags.push(flag(
      'wall-of-text', 'warn',
      'Caption is a wall of text with few line breaks — hard to scan on a phone.',
      'Break it up: hook line, blank line, short bullet lines, CTA, then hashtags.',
    ));
  }

  const keywords = Array.isArray(options?.keywords) ? options.keywords : [];
  const missingKeywords = keywords
    .map((k) => String(k).trim())
    .filter(Boolean)
    .filter((k) => !caption.toLowerCase().includes(k.toLowerCase()));
  if (missingKeywords.length > 0) {
    penalty += Math.min(15, missingKeywords.length * 5);
    flags.push(flag(
      'missing-keywords', 'info',
      `Target keywords missing from the caption: ${missingKeywords.join(', ')}.`,
      'Work the missing keywords into the first line or bullets naturally — do not stuff them.',
    ));
  }

  return {
    ...base,
    score: Math.max(0, Math.min(100, Math.round(100 - penalty))),
    flags,
    fixes: fixesFrom(flags),
  };
}

const CTA_GOALS = new Set(['subscribe', 'follow', 'comment', 'save', 'share']);

function ctaLine(goal, platform) {
  const isReels = platform.id === 'instagram-reels';
  switch (goal) {
    case 'comment':
      return 'Comment your take below — I read every reply.';
    case 'save':
      return "Save this for later so you don't lose it.";
    case 'share':
      return 'Share this with someone who needs it.';
    case 'follow':
    case 'subscribe':
    default:
      // Same intent, platform-native wording.
      return isReels
        ? 'Follow for more — new reels every week.'
        : 'Subscribe for more — new videos every week.';
  }
}

function normalizeHashtagList(hashtags) {
  const raw = Array.isArray(hashtags)
    ? hashtags
    : typeof hashtags === 'string'
      ? hashtags.split(/[\s,]+/)
      : [];
  const cleaned = raw
    .map((tag) => String(tag).trim().toLowerCase().replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, ''))
    .filter(Boolean)
    .map((tag) => `#${tag}`);
  return dedupeCaseInsensitive(cleaned);
}

/**
 * Build a platform-correct caption/description string: hook first line,
 * blank line, bullet value points, one CTA line, hashtags at the end
 * (capped at the platform's recommended maximum). If no hashtags are
 * supplied they are generated from the hook/topic/niche.
 *
 * @param {{hook?:string, hookText?:string, topic?:string, niche?:string,
 *   bullets?:string[]|string, valuePoints?:string[]|string,
 *   cta?:string, ctaGoal?:string, hashtags?:string[]|string,
 *   platform?:string}} input
 * @returns {string}
 */
export function buildCaption(input = {}) {
  const opts = typeof input === 'string' ? { hook: input } : (input ?? {});
  const platform = getPlatform(opts.platform ?? 'youtube-shorts');

  const topic = String(opts.topic ?? '').trim();
  let hook = String(opts.hook ?? opts.hookText ?? '').replace(/\s+/g, ' ').trim();
  if (!hook) {
    hook = topic
      ? `Stop scrolling — this ${topic} tip actually matters`
      : 'Stop scrolling — this one actually matters';
  }

  const rawBullets = opts.bullets ?? opts.valuePoints ?? [];
  let bullets = (Array.isArray(rawBullets) ? rawBullets : String(rawBullets).split('\n'))
    .map((b) => String(b).replace(/\s+/g, ' ').trim().replace(/^[•\-*]\s*/, ''))
    .filter(Boolean);

  // `cta` may be a goal word or a ready-made line; ctaGoal wins if both set.
  const ctaInput = typeof opts.cta === 'string' ? opts.cta.trim() : '';
  const goalRaw = String(opts.ctaGoal ?? (CTA_GOALS.has(ctaInput.toLowerCase()) ? ctaInput : '')).toLowerCase();
  const cta = CTA_GOALS.has(goalRaw)
    ? ctaLine(goalRaw, platform)
    : ctaInput || ctaLine(platform.id === 'instagram-reels' ? 'follow' : 'subscribe', platform);

  let hashtags = normalizeHashtagList(opts.hashtags);
  if (hashtags.length === 0) {
    hashtags = generateHashtags({
      hook,
      topic,
      niche: opts.niche,
      platform: platform.id,
    }).all;
  }
  hashtags = hashtags.slice(0, platform.hashtagRecommended.max);

  const assemble = (bulletList) => {
    const parts = [hook];
    if (bulletList.length > 0) parts.push(bulletList.map((b) => `• ${b}`).join('\n'));
    parts.push(cta);
    if (hashtags.length > 0) parts.push(hashtags.join(' '));
    return parts.join('\n\n');
  };

  let caption = assemble(bullets);
  // Stay inside the platform limit: drop bullets from the end first,
  // then truncate the hook as a last resort, keeping CTA + hashtags.
  while (caption.length > platform.captionMaxChars && bullets.length > 0) {
    bullets = bullets.slice(0, -1);
    caption = assemble(bullets);
  }
  if (caption.length > platform.captionMaxChars) {
    const tail = `\n\n${cta}${hashtags.length ? `\n\n${hashtags.join(' ')}` : ''}`;
    const room = Math.max(0, platform.captionMaxChars - tail.length - 1);
    caption = `${hook.slice(0, room).trimEnd()}…${tail}`;
  }
  return caption;
}

/** Alias: on YouTube the same text is the description. */
export const buildDescription = buildCaption;
