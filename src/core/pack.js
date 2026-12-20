/**
 * HookForge upload pack — everything needed at upload time, generated
 * deterministically and offline: scored title variants, YouTube Shorts
 * description/tags, Instagram Reels caption, hashtags, pinned comment,
 * alt text, an SEO filename, and a posting checklist.
 *
 * Both platform sections are always populated so a pack can be
 * cross-posted with convertPack(). Title/hashtag guidance is heuristic,
 * not a ranking guarantee.
 */

import { PLATFORM_NOTE, getPlatform, normalizePlatformId } from './platforms.js';
import { generateTitleVariants } from './title.js';
import { buildCaption } from './caption.js';
import { generateHashtags, extractKeywords } from './hashtags.js';

/** Lowercase hyphen slug: "Stop Doing This! (2026)" -> "stop-doing-this-2026". */
export function slugify(text) {
  const slug = String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip diacritics
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) return 'untitled-video';
  if (slug.length <= 80) return slug;
  const cut = slug.slice(0, 80);
  const lastHyphen = cut.lastIndexOf('-');
  return (lastHyphen > 20 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/, '') || 'untitled-video';
}

/** SEO-friendly upload filename, e.g. seoFilename('My Title!') -> 'my-title.mp4'. */
export function seoFilename(title, ext = 'mp4') {
  const cleanExt = String(ext ?? 'mp4').replace(/^\.+/, '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
  return `${slugify(title)}.${cleanExt}`;
}

function asTagList(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') return item.tag ?? item.hashtag ?? item.keyword ?? item.word ?? item.text ?? '';
      return '';
    })
    .map((s) => String(s).trim())
    .filter(Boolean);
}

function withHash(tag) {
  const clean = String(tag).trim().replace(/\s+/g, '');
  return clean.startsWith('#') ? clean : `#${clean}`;
}

function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = String(item).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function platformHashtags(hook, topic, niche, platformId) {
  let generated = {};
  try {
    generated = generateHashtags({ hook, topic, niche, platform: platformId }) ?? {};
  } catch {
    generated = {};
  }
  const all = dedupe(
    asTagList(generated.all?.length ? generated.all : [
      ...asTagList(generated.broad),
      ...asTagList(generated.niche),
      ...asTagList(generated.specific),
    ]).map(withHash),
  );
  let max = generated.recommendedCount?.max ?? generated.recommendedCount;
  try {
    max = getPlatform(platformId).hashtagRecommended?.max ?? max;
  } catch { /* keep generated guidance */ }
  const limit = Number.isFinite(max) && max > 0 ? max : all.length;
  return all.slice(0, limit);
}

function ctaLine(ctaGoal, platformId) {
  const goal = String(ctaGoal ?? 'comments').toLowerCase();
  const isInsta = platformId === 'instagram-reels';
  if (/subscri|follow|channel|growth/.test(goal)) {
    return isInsta
      ? 'Follow for one practical tip every day.'
      : 'Subscribe for one practical tip every day.';
  }
  if (/save/.test(goal)) return 'Save this so you can use it later.';
  if (/share/.test(goal)) return 'Share this with someone who needs it.';
  if (/link|click|download|buy|shop/.test(goal)) {
    return isInsta ? 'Link in bio for the full breakdown.' : 'Full breakdown linked in the description.';
  }
  return 'Tell me in the comments: which part surprised you most?';
}

const CTA_PATTERN = /\b(subscribe|follow|comment|save|share|link in bio|check the link|tell me)\b/i;

function ensureHookAndCta(text, hook, ctaGoal, platformId) {
  let out = String(text ?? '').trim();
  if (hook && !out.toLowerCase().includes(hook.trim().toLowerCase())) {
    out = out ? `${hook.trim()}\n\n${out}` : hook.trim();
  }
  if (!CTA_PATTERN.test(out)) {
    out = `${out}\n\n${ctaLine(ctaGoal, platformId)}`.trim();
  }
  return out;
}

function buildTags(hook, topic, niche, chosenTitle) {
  let keywords = [];
  try {
    keywords = asTagList(extractKeywords(`${hook} ${topic} ${chosenTitle}`));
  } catch {
    keywords = [];
  }
  const candidates = dedupe(
    [
      topic,
      niche !== 'general' ? niche : '',
      ...keywords,
      `${topic} tips`,
      `how to ${topic}`,
      topic.split(/\s+/).slice(0, 2).join(' '),
      'shorts',
    ]
      .map((t) => String(t ?? '').trim().toLowerCase().replace(/^#/, ''))
      .filter((t) => t.length >= 2 && t.length <= 60),
  );
  let budget = 500;
  try {
    budget = getPlatform('youtube-shorts').tagsMaxChars ?? 500;
  } catch { /* default 500 */ }
  const tags = [];
  let used = 0;
  for (const tag of candidates) {
    const cost = tag.length + (tags.length ? 2 : 0); // ", " separator
    if (used + cost > budget) continue;
    tags.push(tag);
    used += cost;
  }
  return { tags, tagsCharCount: tags.join(', ').length };
}

function postingChecklist(platform) {
  const target = platform === 'both' ? 'YouTube Shorts and Instagram Reels' : platform;
  return [
    { item: 'Rename the file', detail: 'Upload the SEO filename from this pack instead of IMG_0001.mp4.' },
    { item: 'Check the first 2 seconds', detail: 'Hook lands immediately, no logo/intro, payoff promised but held to the end.' },
    { item: 'Captions on', detail: 'Burned-in captions or an uploaded SRT/VTT track; readable size, ≤2 lines per cue.' },
    { item: 'Safe zones clear', detail: 'Captions and key visuals avoid the top/bottom platform UI overlays.' },
    { item: 'Cover frame', detail: 'Pick a clear cover/thumbnail frame with one subject and readable text.' },
    { item: `Upload to ${target}`, detail: 'Paste the title/caption, description, tags, and hashtags from this pack.' },
    { item: 'Alt text', detail: 'Add the alt text from this pack where the platform supports it.' },
    { item: 'Pin the comment', detail: 'Post and pin the pinned comment right after publishing to start replies.' },
    { item: 'Reply early', detail: 'Reply to comments in the first hour; ask a follow-up question in each reply.' },
    { item: 'Cross-post check', detail: 'If cross-posting, convert the pack (CTA/links/hashtags differ per platform) and remove watermarks.' },
  ];
}

/**
 * Generate a complete upload pack.
 * @param {object} input {hook, topic, niche='general', platform='both', ctaGoal}
 * Both youtube and instagram sections are always populated; `platform`
 * records the intended target ('both' or a canonical platform id).
 */
export function generateUploadPack(input = {}) {
  const hook = String(input?.hook ?? '').trim();
  const topic = String(input?.topic ?? '').trim() || hook || 'this topic';
  const niche = String(input?.niche ?? 'general').trim() || 'general';
  const ctaGoal = input?.ctaGoal ?? 'comments';
  const rawPlatform = String(input?.platform ?? 'both').trim().toLowerCase();
  const platform = rawPlatform === 'both' || rawPlatform === ''
    ? 'both'
    : (normalizePlatformId(rawPlatform) ?? 'both');

  const variants = [...(generateTitleVariants({ hook, topic, niche }) ?? [])]
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 5);
  const titles = variants;
  const chosenTitle = titles[0]?.title ?? hook ?? topic;

  const youtubeHashtags = platformHashtags(hook, topic, niche, 'youtube-shorts');
  const instagramHashtags = platformHashtags(hook, topic, niche, 'instagram-reels');

  const bullets = [
    `What most people get wrong about ${topic}`,
    'The exact fix, step by step',
    'What to do in the next 24 hours',
  ];

  let description = '';
  try {
    description = buildCaption({
      hook, topic, bullets, ctaGoal, hashtags: youtubeHashtags, platform: 'youtube-shorts',
    });
  } catch { description = ''; }
  description = ensureHookAndCta(description, hook, ctaGoal, 'youtube-shorts');
  if (youtubeHashtags.length && !description.includes(youtubeHashtags[0])) {
    description = `${description}\n\n${youtubeHashtags.join(' ')}`;
  }

  let caption = '';
  try {
    caption = buildCaption({
      hook, topic, bullets, ctaGoal, hashtags: [], platform: 'instagram-reels',
    });
  } catch { caption = ''; }
  caption = ensureHookAndCta(caption, hook, ctaGoal, 'instagram-reels');
  // Hashtags live in the first comment on Instagram, not the caption body.
  caption = caption.replace(/(?:\s+#[\p{L}\p{N}_]+){2,}\s*$/u, '').trim();

  const { tags, tagsCharCount } = buildTags(hook, topic, niche, chosenTitle);
  const filename = seoFilename(chosenTitle);

  const youtubePinned = `Which part of ${topic} should I break down next? Comment below — and subscribe for the follow-up.`;
  const instagramFirst = [
    `Which part of ${topic} should I break down next? Tell me below — and follow for the follow-up.`,
    instagramHashtags.join(' '),
  ].filter(Boolean).join('\n\n');
  const pinnedComment = platform === 'instagram-reels' ? instagramFirst : youtubePinned;

  const altText = (
    `Vertical video about ${topic}. ${hook ? `${hook.replace(/\s+/g, ' ')} ` : ''}` +
    'On-screen captions explain the key points step by step.'
  ).slice(0, 300).trim();

  const notes = [
    ...(PLATFORM_NOTE ? [String(PLATFORM_NOTE)] : []),
    'Titles, hashtags, and tags here are deterministic heuristics to start from — not a ranking or reach guarantee. Test variants against your own analytics.',
    'Both platform sections are populated; use convertPack() before cross-posting so CTAs, links, and hashtag counts match the target platform.',
  ];

  return {
    packVersion: '1.0',
    hook,
    topic,
    niche,
    platform,
    ctaGoal,
    titles,
    chosenTitle,
    youtube: {
      title: chosenTitle,
      description,
      tags,
      tagsCharCount,
      hashtags: youtubeHashtags,
      pinnedComment: youtubePinned,
      filename,
    },
    instagram: {
      caption,
      hashtags: instagramHashtags,
      firstComment: instagramFirst,
      altText,
      filename,
    },
    pinnedComment,
    altText,
    filename,
    tags,
    hashtags: platform === 'instagram-reels' ? instagramHashtags : youtubeHashtags,
    checklist: postingChecklist(platform),
    notes,
  };
}

const URL_PATTERN = /https?:\/\/[^\s)]+|www\.[^\s)]+/gi;

function swapCtaWording(text, toPlatform) {
  let out = String(text ?? '');
  const preserveCase = (replacement) => (match) =>
    match[0] === match[0].toUpperCase()
      ? replacement[0].toUpperCase() + replacement.slice(1)
      : replacement;
  if (toPlatform === 'instagram-reels') {
    out = out
      .replace(/\bsubscribers\b/gi, preserveCase('followers'))
      .replace(/\bsubscribe\b/gi, preserveCase('follow'))
      .replace(/\bsubscription\b/gi, preserveCase('follow'));
    // Links are not clickable in Reels captions.
    out = out.replace(URL_PATTERN, 'link in bio');
    out = out.replace(/(link in bio)(?:\s*[-–—:]\s*link in bio)+/gi, '$1');
    out = out.replace(/\blink in (the )?description\b/gi, 'link in bio');
    out = out.replace(/\bcheck the link below\b/gi, 'check the link in bio');
  } else {
    out = out
      .replace(/\bfollowers\b/gi, preserveCase('subscribers'))
      .replace(/\bfollow\b/gi, preserveCase('subscribe'))
      .replace(/\blink in bio\b/gi, 'link in the description');
  }
  return out;
}

function adjustHashtags(current, pack, toPlatform) {
  let recommended = { min: 0, max: Number.POSITIVE_INFINITY };
  try {
    recommended = getPlatform(toPlatform).hashtagRecommended ?? recommended;
  } catch { /* keep defaults */ }
  let tags = dedupe(asTagList(current).map(withHash));
  if (tags.length > recommended.max) {
    tags = tags.slice(0, recommended.max);
  } else if (tags.length < recommended.min) {
    const extra = platformHashtags(pack.hook ?? '', pack.topic ?? '', pack.niche ?? 'general', toPlatform);
    tags = dedupe([...tags, ...extra]).slice(0, Math.max(recommended.min, tags.length));
    if (Number.isFinite(recommended.max)) tags = tags.slice(0, recommended.max);
  }
  return tags;
}

/**
 * Convert a pack for cross-posting to another platform.
 * Returns a NEW pack; the input is not mutated. CTA wording is swapped
 * (subscribe <-> follow), links become 'link in bio' on Instagram
 * (and vice versa), and hashtag count is adjusted to target guidance.
 */
export function convertPack(pack, toPlatform) {
  const target = normalizePlatformId(String(toPlatform ?? '').trim().toLowerCase());
  if (!target) {
    throw new Error(
      `Unknown platform: ${JSON.stringify(toPlatform)}. Valid platforms: youtube-shorts, instagram-reels (aliases ok)`,
    );
  }
  const next = JSON.parse(JSON.stringify(pack ?? {}));
  next.convertedFrom = pack?.platform ?? null;
  next.platform = target;

  const sourceHashtags =
    target === 'instagram-reels'
      ? (next.instagram?.hashtags?.length ? next.instagram.hashtags : next.youtube?.hashtags ?? next.hashtags)
      : (next.youtube?.hashtags?.length ? next.youtube.hashtags : next.instagram?.hashtags ?? next.hashtags);
  const hashtags = adjustHashtags(sourceHashtags, next, target);
  next.hashtags = hashtags;

  if (next.youtube) {
    next.youtube.description = swapCtaWording(next.youtube.description, target);
    next.youtube.pinnedComment = swapCtaWording(next.youtube.pinnedComment, target);
    if (target === 'youtube-shorts') next.youtube.hashtags = hashtags;
  }
  if (next.instagram) {
    next.instagram.caption = swapCtaWording(next.instagram.caption, target);
    next.instagram.firstComment = swapCtaWording(next.instagram.firstComment, target);
    if (target === 'instagram-reels') {
      next.instagram.hashtags = hashtags;
      // Rebuild the hashtag block in the first comment to match guidance.
      const firstLines = String(next.instagram.firstComment ?? '')
        .split(/\n+/)
        .filter((line) => !/^\s*(#[\p{L}\p{N}_]+\s*)+$/u.test(line));
      next.instagram.firstComment = [...firstLines, hashtags.join(' ')].filter(Boolean).join('\n\n');
      // Reels have no title field: the chosen title becomes the caption's first line.
      const title = next.chosenTitle ?? next.youtube?.title;
      if (title && !next.instagram.caption.toLowerCase().includes(title.toLowerCase())) {
        next.instagram.caption = `${title}\n\n${next.instagram.caption}`.trim();
      }
    }
  }
  next.pinnedComment = swapCtaWording(next.pinnedComment, target);
  if (target === 'instagram-reels' && next.instagram?.firstComment) {
    next.pinnedComment = next.instagram.firstComment;
  } else if (target === 'youtube-shorts' && next.youtube?.pinnedComment) {
    next.pinnedComment = next.youtube.pinnedComment;
  }

  next.notes = [
    ...(Array.isArray(next.notes) ? next.notes : []),
    `Converted for ${target}: CTA wording, link handling, and hashtag count adjusted to that platform.`,
  ];
  return next;
}

/** Render a pack as Markdown with copy-paste code blocks. */
export function formatPackMarkdown(pack) {
  const p = pack ?? {};
  const block = (text) => ['```text', String(text ?? ''), '```'].join('\n');
  const lines = [
    `# Upload pack — ${p.chosenTitle ?? p.topic ?? 'Untitled'}`,
    '',
    `- Topic: ${p.topic ?? ''}`,
    `- Niche: ${p.niche ?? 'general'}`,
    `- Platform: ${p.platform ?? 'both'}`,
    `- Hook: ${p.hook ?? ''}`,
    `- Filename: \`${p.filename ?? ''}\``,
    '',
    '## Title variants (scored)',
    '',
    ...(p.titles ?? []).map(
      (t, i) => `${i + 1}. **${t.title}** — score ${t.score ?? '?'}${t.grade ? ` (${t.grade})` : ''}${t.style ? ` · ${t.style}` : ''}`,
    ),
    '',
    '## YouTube Shorts',
    '',
    '### Title',
    block(p.youtube?.title ?? p.chosenTitle),
    '',
    '### Description',
    block(p.youtube?.description),
    '',
    `### Tags (${p.youtube?.tagsCharCount ?? 0}/500 chars)`,
    block((p.youtube?.tags ?? p.tags ?? []).join(', ')),
    '',
    '### Hashtags',
    block((p.youtube?.hashtags ?? []).join(' ')),
    '',
    '### Pinned comment',
    block(p.youtube?.pinnedComment ?? p.pinnedComment),
    '',
    '## Instagram Reels',
    '',
    '### Caption',
    block(p.instagram?.caption),
    '',
    '### First comment (hashtags)',
    block(p.instagram?.firstComment),
    '',
    '### Hashtags',
    block((p.instagram?.hashtags ?? []).join(' ')),
    '',
    '### Alt text',
    block(p.instagram?.altText ?? p.altText),
    '',
    '## Posting checklist',
    '',
    ...(p.checklist ?? []).map((c) => `- [ ] **${c.item}** — ${c.detail}`),
    '',
    '## Notes',
    '',
    ...(p.notes ?? []).map((n) => `- ${n}`),
    '',
  ];
  return lines.join('\n');
}

/** Render a pack as plain text with labelled copy blocks. */
export function formatPackText(pack) {
  const p = pack ?? {};
  const sep = '='.repeat(60);
  const section = (label, body) => [sep, label, sep, String(body ?? ''), ''].join('\n');
  return [
    section('UPLOAD PACK', [
      `Chosen title: ${p.chosenTitle ?? ''}`,
      `Topic: ${p.topic ?? ''}`,
      `Niche: ${p.niche ?? 'general'}`,
      `Platform: ${p.platform ?? 'both'}`,
      `Hook: ${p.hook ?? ''}`,
      `Filename: ${p.filename ?? ''}`,
    ].join('\n')),
    section('TITLE VARIANTS (SCORED)', (p.titles ?? [])
      .map((t, i) => `${i + 1}. [${t.score ?? '?'}] ${t.title}`)
      .join('\n')),
    section('YOUTUBE SHORTS — TITLE', p.youtube?.title ?? p.chosenTitle),
    section('YOUTUBE SHORTS — DESCRIPTION', p.youtube?.description),
    section(`YOUTUBE SHORTS — TAGS (${p.youtube?.tagsCharCount ?? 0}/500 chars)`,
      (p.youtube?.tags ?? p.tags ?? []).join(', ')),
    section('YOUTUBE SHORTS — HASHTAGS', (p.youtube?.hashtags ?? []).join(' ')),
    section('YOUTUBE SHORTS — PINNED COMMENT', p.youtube?.pinnedComment ?? p.pinnedComment),
    section('INSTAGRAM REELS — CAPTION', p.instagram?.caption),
    section('INSTAGRAM REELS — FIRST COMMENT', p.instagram?.firstComment),
    section('INSTAGRAM REELS — HASHTAGS', (p.instagram?.hashtags ?? []).join(' ')),
    section('ALT TEXT', p.instagram?.altText ?? p.altText),
    section('POSTING CHECKLIST', (p.checklist ?? [])
      .map((c) => `[ ] ${c.item} — ${c.detail}`)
      .join('\n')),
    section('NOTES', (p.notes ?? []).map((n) => `- ${n}`).join('\n')),
  ].join('\n');
}
