import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORMS, PLATFORM_NOTE, getPlatform, normalizePlatformId } from '../src/core/platforms.js';
import { scoreTitle, generateTitleVariants } from '../src/core/title.js';
import { checkCaption, buildCaption, buildDescription } from '../src/core/caption.js';
import {
  NICHE_BANKS,
  extractKeywords,
  generateHashtags,
  checkHashtags,
} from '../src/core/hashtags.js';

const STRONG_TITLE = 'Stop doing this Roblox mistake — it is costing you 10,000 Robux every week';
const VAGUE_TITLE = 'Amazing video about stuff and things';
const CLICKBAIT_TITLE = "You won't believe this SHOCKING secret!!!";
const SPAM_TAGS = ['#fyp', '#viral', '#trending', '#foryou', '#foryoupage'];

function assertFlagShape(flags) {
  for (const flag of flags) {
    assert.equal(typeof flag.code, 'string');
    assert.ok(['info', 'warn', 'fail'].includes(flag.severity), flag.severity);
    assert.equal(typeof flag.message, 'string');
    assert.equal(typeof flag.fix, 'string');
  }
}

// --- platforms -----------------------------------------------------------

test('platform specs carry the contracted limits', () => {
  const yt = PLATFORMS['youtube-shorts'];
  const ig = PLATFORMS['instagram-reels'];
  assert.equal(yt.titleMaxChars, 100);
  assert.equal(ig.titleMaxChars, null);
  assert.equal(yt.descriptionMaxChars, 5000);
  assert.equal(ig.descriptionMaxChars, 2200);
  assert.equal(yt.captionMaxChars, 5000);
  assert.equal(ig.captionMaxChars, 2200);
  assert.equal(yt.hashtagMax, 15);
  assert.equal(ig.hashtagMax, 30);
  assert.deepEqual(yt.hashtagRecommended, { min: 3, max: 5 });
  assert.deepEqual(ig.hashtagRecommended, { min: 5, max: 15 });
  assert.equal(yt.tagsMaxChars, 500);
  assert.equal(ig.tagsMaxChars, null);
  for (const platform of [yt, ig]) {
    assert.equal(platform.aspectRatio, '9:16');
    assert.equal(platform.recommendedWidth, 1080);
    assert.equal(platform.recommendedHeight, 1920);
    assert.deepEqual(platform.fpsRecommended, { min: 24, max: 60 });
    assert.equal(platform.durationGuidance.maxSeconds, 180);
    assert.ok(platform.durationGuidance.idealMinSeconds < platform.durationGuidance.idealMaxSeconds);
    assert.equal(platform.mobileTitlePreviewChars, 40);
  }
  assert.equal(yt.linksClickable, true);
  assert.equal(ig.linksClickable, false);
  assert.match(PLATFORM_NOTE, /approximation/i);
  assert.match(PLATFORM_NOTE, /verify/i);
});

test('platform aliases normalize and unknown platforms throw', () => {
  for (const alias of ['youtube', 'yt', 'shorts', 'youtube-shorts', ' YouTube ']) {
    assert.equal(normalizePlatformId(alias), 'youtube-shorts', alias);
    assert.equal(getPlatform(alias).id, 'youtube-shorts', alias);
  }
  for (const alias of ['instagram', 'insta', 'reels', 'instagram-reels']) {
    assert.equal(normalizePlatformId(alias), 'instagram-reels', alias);
    assert.equal(getPlatform(alias).id, 'instagram-reels', alias);
  }
  assert.equal(normalizePlatformId('tiktok'), null);
  assert.equal(normalizePlatformId(undefined), null);
  assert.throws(() => getPlatform('tiktok'), /Unknown platform/);
});

// --- title scoring -------------------------------------------------------

test('strong title outscores vague and clickbait titles', () => {
  const strong = scoreTitle(STRONG_TITLE);
  const vague = scoreTitle(VAGUE_TITLE);
  const clickbait = scoreTitle(CLICKBAIT_TITLE);
  assert.ok(strong.score >= 70, `strong=${strong.score}`);
  assert.ok(strong.score > vague.score + 30, `${strong.score} vs ${vague.score}`);
  assert.ok(strong.score > clickbait.score + 20, `${strong.score} vs ${clickbait.score}`);
  assert.equal(strong.signals.hasNumber, true);
  assert.equal(strong.signals.keywordFrontLoaded, true);
  assert.equal(strong.signals.clickbaitRisk, 'low');
  assert.equal(clickbait.signals.clickbaitRisk, 'high');
  assert.ok(clickbait.flags.some((f) => f.code.startsWith('clickbait')));
  assert.ok(vague.signals.vagueWords.includes('stuff'));
  assert.ok(vague.flags.some((f) => f.code === 'vague-words'));
  assertFlagShape(strong.flags);
  assertFlagShape(vague.flags);
  assertFlagShape(clickbait.flags);
});

test('title truncation preview shows the first 40 chars plus ellipsis', () => {
  const long = scoreTitle(STRONG_TITLE);
  assert.equal(long.truncated, true);
  assert.equal(long.truncationPreview, `${STRONG_TITLE.slice(0, 40)}…`);
  const short = scoreTitle('3 stretches for desk workers');
  assert.equal(short.truncated, false);
  assert.equal(short.truncationPreview, '3 stretches for desk workers');
  assert.equal(short.maxChars, 100);
  assert.equal(scoreTitle('3 stretches', { platform: 'insta' }).maxChars, null);
});

test('empty and over-limit titles fail without crashing', () => {
  const empty = scoreTitle('');
  assert.equal(empty.score, 0);
  assert.equal(empty.grade, 'F');
  assert.ok(empty.flags.some((f) => f.severity === 'fail'));
  assert.equal(scoreTitle(undefined).score, 0);
  const over = scoreTitle('Roblox '.repeat(20).trim());
  assert.ok(over.length > 100);
  assert.ok(over.flags.some((f) => f.code === 'title-over-limit' && f.severity === 'fail'));
});

test('all-caps and emoji spam are penalized', () => {
  const caps = scoreTitle('THIS ROBLOX MISTAKE COSTS YOU ROBUX EVERY WEEK');
  assert.ok(caps.signals.capsRatio > 0.5);
  assert.ok(caps.flags.some((f) => f.code === 'all-caps'));
  const emoji = scoreTitle('3 Roblox mistakes 🔥🔥🔥🔥 costing you Robux');
  assert.equal(emoji.signals.emojiCount, 4);
  assert.ok(emoji.flags.some((f) => f.code === 'too-many-emoji'));
});

// --- title variants ------------------------------------------------------

test('title variants: exactly five styles, sorted by score, within limit', () => {
  const variants = generateTitleVariants({
    hook: 'Stop doing this Roblox mistake costing you Robux',
    topic: 'Roblox mistakes',
    niche: 'roblox',
  });
  assert.equal(variants.length, 5);
  assert.deepEqual(
    new Set(variants.map((v) => v.style)),
    new Set(['curiosity', 'stakes', 'contrarian', 'list-number', 'direct-warning']),
  );
  for (let i = 1; i < variants.length; i += 1) {
    assert.ok(variants[i - 1].score >= variants[i].score, 'sorted desc');
  }
  for (const variant of variants) {
    assert.ok(variant.title.length <= 100, variant.title);
    assert.ok(!/mistakes? mistake/i.test(variant.title), variant.title);
    assert.ok(variant.title.toLowerCase().includes('roblox'), variant.title);
    assert.ok(['A', 'B', 'C', 'D', 'F'].includes(variant.grade));
    assertFlagShape(variant.flags);
  }
  assert.equal(new Set(variants.map((v) => v.title)).size, 5, 'distinct titles');
});

test('title variants derive a subject from the hook when topic is missing', () => {
  const variants = generateTitleVariants({ hookText: 'Why nobody talks about compound interest' });
  assert.equal(variants.length, 5);
  assert.ok(variants.every((v) => v.title.toLowerCase().includes('compound interest')));
  const bare = generateTitleVariants({});
  assert.equal(bare.length, 5);
  assert.ok(bare.every((v) => v.title.length > 0 && v.title.length <= 100));
  // Deterministic: same input, same output.
  assert.deepEqual(generateTitleVariants({ topic: 'saving money' }), generateTitleVariants({ topic: 'saving money' }));
});

// --- caption checking ----------------------------------------------------

const CAPTION_WITH_LINK = [
  '3 Roblox mistakes costing you Robux every week',
  '',
  'Full guide: https://example.com/roblox-guide',
  '',
  'Subscribe for more',
  '',
  '#roblox #gaming #robloxtips',
].join('\n');

test('caption link is fine on YouTube but flagged on Instagram', () => {
  const yt = checkCaption(CAPTION_WITH_LINK, { platform: 'youtube-shorts' });
  assert.deepEqual(yt.links, ['https://example.com/roblox-guide']);
  assert.ok(!yt.flags.some((f) => f.code === 'links-not-clickable'));
  const ig = checkCaption(CAPTION_WITH_LINK, { platform: 'instagram-reels' });
  const linkFlag = ig.flags.find((f) => f.code === 'links-not-clickable');
  assert.ok(linkFlag, 'insta link flag present');
  assert.match(linkFlag.fix, /link in bio/i);
  assert.ok(ig.score < yt.score);
  assertFlagShape(ig.flags);
});

test('caption CTA, first-line hook, and hashtag extraction', () => {
  const result = checkCaption(CAPTION_WITH_LINK);
  assert.equal(result.firstLine, '3 Roblox mistakes costing you Robux every week');
  assert.equal(result.firstLineHasHook, true);
  assert.equal(result.hasCTA, true);
  assert.ok(result.ctas.some((cta) => /subscribe/i.test(cta)));
  assert.deepEqual(result.hashtags, ['#roblox', '#gaming', '#robloxtips']);
  assert.equal(result.overLimit, false);
  assert.equal(result.charLimit, 5000);

  const weak = checkCaption('Hey guys welcome back to my channel\n\nsome stuff about things');
  assert.equal(weak.firstLineHasHook, false);
  assert.equal(weak.hasCTA, false);
  assert.ok(weak.flags.some((f) => f.code === 'first-line-no-hook'));
  assert.ok(weak.flags.some((f) => f.code === 'no-cta'));
  assert.ok(weak.score < result.score);
});

test('caption over the platform limit fails; empty caption scores zero', () => {
  const over = checkCaption('x'.repeat(2300), { platform: 'instagram-reels' });
  assert.equal(over.overLimit, true);
  assert.equal(over.charLimit, 2200);
  assert.ok(over.flags.some((f) => f.code === 'caption-over-limit' && f.severity === 'fail'));
  // The same text fits a YouTube description.
  assert.equal(checkCaption('x'.repeat(2300), { platform: 'youtube-shorts' }).overLimit, false);
  const empty = checkCaption('');
  assert.equal(empty.score, 0);
  assert.ok(empty.flags.some((f) => f.severity === 'fail'));
});

test('caption keyword presence and wall-of-text are flagged', () => {
  const missing = checkCaption(CAPTION_WITH_LINK, { keywords: ['roblox', 'compound interest'] });
  assert.ok(missing.flags.some((f) => f.code === 'missing-keywords'));
  const wall = checkCaption(`Why nobody talks about this ${'very long caption text '.repeat(30)}`);
  assert.ok(wall.flags.some((f) => f.code === 'wall-of-text'));
});

// --- caption building ----------------------------------------------------

test('caption builder assembles hook, bullets, CTA, and hashtags', () => {
  const caption = buildCaption({
    hook: '3 Roblox mistakes costing you Robux',
    topic: 'Roblox mistakes',
    niche: 'roblox',
    bullets: ['Fix your spawn point', 'Stop buying the wrong gear'],
    ctaGoal: 'save',
    platform: 'instagram-reels',
  });
  const lines = caption.split('\n');
  assert.equal(lines[0], '3 Roblox mistakes costing you Robux');
  assert.ok(caption.includes('• Fix your spawn point'));
  assert.ok(caption.includes('• Stop buying the wrong gear'));
  assert.match(caption, /Save this for later/);
  assert.match(lines[lines.length - 1], /^#\S+( #\S+)*$/);
  assert.ok(!SPAM_TAGS.some((tag) => caption.includes(tag)));
  // The built caption should pass its own checker cleanly on Instagram.
  const checked = checkCaption(caption, { platform: 'instagram-reels' });
  assert.equal(checked.hasCTA, true);
  assert.equal(checked.firstLineHasHook, true);
  assert.equal(checked.overLimit, false);
});

test('caption builder uses platform-native follow/subscribe wording', () => {
  const yt = buildCaption({ hook: 'How compound interest works', topic: 'compound interest', niche: 'finance' });
  assert.match(yt, /Subscribe for more/);
  const ig = buildCaption({
    hook: 'How compound interest works',
    topic: 'compound interest',
    niche: 'finance',
    platform: 'instagram-reels',
    ctaGoal: 'subscribe',
  });
  assert.match(ig, /Follow for more/);
  assert.ok(!/Subscribe/.test(ig));
  assert.equal(buildDescription, buildCaption);
});

test('caption builder caps hashtags at the recommended maximum', () => {
  const many = Array.from({ length: 12 }, (_, i) => `#tag${i}`);
  const caption = buildCaption({ hook: '3 tips that work', hashtags: many, platform: 'youtube-shorts' });
  const tagLine = caption.split('\n').at(-1);
  assert.equal(tagLine.split(' ').length, 5);
});

// --- hashtags ------------------------------------------------------------

test('niche banks cover the contracted niches with tiered lowercase tags', () => {
  for (const niche of ['gaming', 'roblox', 'coding', 'finance', 'fitness', 'cooking', 'study', 'comedy', 'product', 'general']) {
    const bank = NICHE_BANKS[niche];
    assert.ok(bank, niche);
    for (const tier of ['broad', 'niche', 'specific']) {
      assert.ok(bank[tier].length >= 5, `${niche}.${tier}`);
      for (const tag of bank[tier]) {
        assert.match(tag, /^#[a-z0-9_]+$/, tag);
        assert.ok(!SPAM_TAGS.includes(tag), tag);
      }
    }
  }
});

test('extractKeywords removes stopwords, dedupes, preserves order', () => {
  assert.deepEqual(
    extractKeywords('The secret to growing your Roblox game fast, fast!'),
    ['secret', 'growing', 'roblox', 'game', 'fast'],
  );
  assert.deepEqual(extractKeywords(''), []);
  assert.deepEqual(extractKeywords(null), []);
});

test('generated hashtags are tiered, deduped, keyword-derived, spam-free', () => {
  const result = generateHashtags({
    hook: 'Stop doing this Roblox mistake costing you Robux',
    topic: 'Roblox mistakes',
    niche: 'roblox',
    platform: 'instagram-reels',
  });
  assert.ok(result.broad.length > 0);
  assert.ok(result.niche.length > 0);
  assert.ok(result.specific.length > 0);
  assert.deepEqual(result.all, [...result.broad, ...result.niche, ...result.specific]);
  assert.equal(new Set(result.all).size, result.all.length, 'deduped');
  assert.ok(result.specific.includes('#robloxmistakes'), result.specific.join(' '));
  assert.ok(!result.all.some((tag) => SPAM_TAGS.includes(tag)));
  assert.deepEqual(result.recommendedCount, { min: 5, max: 15 });
  assert.ok(result.all.length >= 5 && result.all.length <= 15);
});

test('generated hashtags respect platform maximums and counts', () => {
  const yt = generateHashtags({ topic: 'compound interest', niche: 'finance', platform: 'youtube-shorts' });
  assert.ok(yt.all.length >= 3 && yt.all.length <= 5, yt.all.join(' '));
  assert.deepEqual(yt.recommendedCount, { min: 3, max: 5 });
  const clamped = generateHashtags({ niche: 'gaming', platform: 'youtube-shorts', count: 99 });
  assert.ok(clamped.all.length <= 15);
  assert.ok(clamped.flags.some((f) => f.code === 'hashtag-count-clamped'));
  const exact = generateHashtags({ niche: 'coding', platform: 'instagram-reels', count: 6 });
  assert.equal(exact.all.length, 6);
  assertFlagShape(clamped.flags);
});

test('checkHashtags flags spam chains, duplicates, invalid, and overflow', () => {
  const spam = checkHashtags('#fyp #viral #trending #foryou #roblox', { platform: 'instagram-reels' });
  assert.ok(spam.flags.some((f) => f.code === 'spammy-hashtags'));
  const clean = checkHashtags(
    ['#roblox', '#gaming', '#robloxtips', '#robloxmistakes', '#robuxtips'],
    { platform: 'youtube-shorts' },
  );
  assert.equal(clean.score, 100);
  assert.ok(spam.score < clean.score);
  assertFlagShape(spam.flags);

  const dupes = checkHashtags(['#roblox', '#Roblox', '#gaming', '#robloxtips', '#robuxtips'], { platform: 'youtube-shorts' });
  assert.ok(dupes.flags.some((f) => f.code === 'duplicate-hashtags'));

  const invalid = checkHashtags(['#hello-world', 'nohash', '#gaming', '#roblox', '#tips'], { platform: 'youtube-shorts' });
  assert.ok(invalid.flags.some((f) => f.code === 'invalid-hashtag-format'));

  const overflow = checkHashtags(
    Array.from({ length: 16 }, (_, i) => `#tag${i}`),
    { platform: 'youtube-shorts' },
  );
  assert.ok(overflow.flags.some((f) => f.code === 'too-many-hashtags' && f.severity === 'fail'));

  const none = checkHashtags('', { platform: 'youtube-shorts' });
  assert.equal(none.count, 0);
  assert.ok(none.flags.some((f) => f.code === 'no-hashtags' && f.severity === 'info'));
});
