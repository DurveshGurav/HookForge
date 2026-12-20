import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  slugify,
  seoFilename,
  generateUploadPack,
  convertPack,
  formatPackMarkdown,
  formatPackText,
} from '../src/core/pack.js';
import { uploadReadiness } from '../src/core/checklist.js';
import { postingPlan, formatPlanMarkdown } from '../src/core/planner.js';

const INPUT = {
  hook: "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week",
  topic: 'Roblox mistakes',
  niche: 'gaming',
  platform: 'both',
  ctaGoal: 'subscribe',
};

test('slugify / seoFilename', () => {
  assert.equal(slugify('Stop Doing This! (2026)'), 'stop-doing-this-2026');
  assert.equal(slugify("It's a Café & Bar"), 'its-a-cafe-and-bar');
  assert.equal(slugify(''), 'untitled-video');
  assert.equal(seoFilename('My Great Title!'), 'my-great-title.mp4');
  assert.equal(seoFilename('My Title', '.mov'), 'my-title.mov');
});

test('generateUploadPack: complete pack, both platforms populated', () => {
  const pack = generateUploadPack(INPUT);
  assert.equal(pack.packVersion, '1.0');
  assert.equal(pack.hook, INPUT.hook);
  assert.equal(pack.topic, INPUT.topic);
  assert.equal(pack.niche, 'gaming');
  assert.equal(pack.platform, 'both');

  assert.equal(pack.titles.length, 5);
  const scores = pack.titles.map((t) => t.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a), 'titles sorted desc');
  assert.equal(pack.chosenTitle, pack.titles[0].title);
  assert.ok(pack.chosenTitle.length > 0);

  // YouTube section
  assert.equal(pack.youtube.title, pack.chosenTitle);
  assert.ok(pack.youtube.description.includes(INPUT.hook), 'description contains hook');
  assert.match(pack.youtube.description, /subscribe|comment|follow/i, 'description has a CTA');
  assert.ok(pack.youtube.tags.length > 0);
  assert.ok(pack.youtube.tagsCharCount <= 500, `tagsCharCount=${pack.youtube.tagsCharCount}`);
  assert.equal(pack.youtube.tagsCharCount, pack.youtube.tags.join(', ').length);
  assert.ok(pack.youtube.hashtags.length >= 3 && pack.youtube.hashtags.length <= 5);
  assert.ok(pack.youtube.hashtags.every((h) => h.startsWith('#')));
  assert.ok(pack.youtube.pinnedComment.length > 0);

  // Instagram section
  assert.ok(pack.instagram.caption.includes(INPUT.hook), 'caption contains hook');
  assert.ok(pack.instagram.hashtags.length >= 5 && pack.instagram.hashtags.length <= 15);
  assert.ok(pack.instagram.firstComment.includes('#'));
  assert.ok(pack.instagram.altText.length > 0);

  // Top-level mirrors + checklist + notes
  assert.equal(pack.filename, seoFilename(pack.chosenTitle));
  assert.match(pack.filename, /^[a-z0-9-]+\.mp4$/);
  assert.ok(pack.altText.length > 0);
  assert.ok(pack.pinnedComment.length > 0);
  assert.deepEqual(pack.tags, pack.youtube.tags);
  assert.ok(pack.checklist.length >= 5);
  for (const entry of pack.checklist) {
    assert.ok(entry.item && entry.detail);
  }
  assert.ok(pack.notes.length >= 1);
});

test('generateUploadPack: defaults do not crash', () => {
  const pack = generateUploadPack({ hook: 'Wait. Your phone is listening' });
  assert.equal(pack.niche, 'general');
  assert.equal(pack.platform, 'both');
  assert.equal(pack.titles.length, 5);
  assert.ok(pack.youtube.description.length > 0);
  assert.ok(pack.instagram.caption.length > 0);
});

test('convertPack to Instagram: follow CTA, link in bio, hashtags, title first line', () => {
  const pack = generateUploadPack(INPUT);
  pack.youtube.description += '\n\nFull guide: https://example.com/guide — subscribe for more';
  const before = JSON.stringify(pack);

  const insta = convertPack(pack, 'instagram');
  assert.equal(JSON.stringify(pack), before, 'input not mutated');
  assert.equal(insta.platform, 'instagram-reels');
  assert.equal(insta.chosenTitle, pack.chosenTitle);
  assert.ok(insta.instagram.caption.startsWith(pack.chosenTitle), 'title is caption first line');
  assert.doesNotMatch(insta.instagram.caption, /\bsubscribe\b/i);
  assert.doesNotMatch(insta.youtube.description, /https?:\/\//, 'links removed');
  assert.match(insta.youtube.description, /link in bio/i);
  assert.match(insta.youtube.description, /\bfollow\b/i);
  assert.ok(insta.instagram.hashtags.length >= 5 && insta.instagram.hashtags.length <= 15,
    `hashtags=${insta.instagram.hashtags.length}`);
});

test('convertPack to YouTube: subscribe CTA, link in description, fewer hashtags', () => {
  const pack = generateUploadPack({ ...INPUT, platform: 'instagram-reels', ctaGoal: 'follow' });
  const yt = convertPack(pack, 'yt');
  assert.equal(yt.platform, 'youtube-shorts');
  assert.equal(yt.chosenTitle, pack.chosenTitle);
  assert.doesNotMatch(yt.youtube.description, /\bfollow\b/i);
  assert.doesNotMatch(yt.youtube.pinnedComment, /\bfollow\b/i);
  assert.ok(yt.youtube.hashtags.length >= 3 && yt.youtube.hashtags.length <= 5,
    `hashtags=${yt.youtube.hashtags.length}`);
  assert.throws(() => convertPack(pack, 'tiktok'), /Unknown platform/);
});

test('formatPackMarkdown / formatPackText contain the chosen title and sections', () => {
  const pack = generateUploadPack(INPUT);
  const md = formatPackMarkdown(pack);
  assert.ok(md.includes(pack.chosenTitle));
  assert.match(md, /## YouTube Shorts/);
  assert.match(md, /## Instagram Reels/);
  assert.match(md, /```text/);
  assert.ok(md.includes(pack.youtube.description));

  const text = formatPackText(pack);
  assert.ok(text.includes(pack.chosenTitle));
  assert.match(text, /YOUTUBE SHORTS — DESCRIPTION/);
  assert.match(text, /INSTAGRAM REELS — CAPTION/);
  assert.match(text, /POSTING CHECKLIST/);
});

test('uploadReadiness: empty input is all warns, low readiness, no crash', () => {
  const result = uploadReadiness();
  assert.ok(result.readinessPercent < 50, `readiness=${result.readinessPercent}`);
  assert.equal(result.score, result.readinessPercent);
  assert.ok(result.items.length >= 8);
  assert.ok(result.items.every((i) => i.status === 'warn'));
  assert.ok(result.items.every((i) => /not checked/i.test(i.fix)));
  assert.equal(result.fixes.length, result.items.length);
  const weightSum = result.items.reduce((a, i) => a + i.weight, 0);
  assert.equal(weightSum, 100);
  const hook = result.items.find((i) => i.key === 'hook');
  assert.ok(result.items.every((i) => i.key === 'hook' || i.weight < hook.weight),
    'hook has the highest weight');
});

test('uploadReadiness: partial input, fixes ordered by impact', () => {
  const result = uploadReadiness({ hookScore: 20, titleScore: 95 });
  const hook = result.items.find((i) => i.key === 'hook');
  const title = result.items.find((i) => i.key === 'title');
  assert.equal(hook.status, 'fail');
  assert.equal(title.status, 'pass');
  // Weak hook (weight 25) should be the top fix.
  assert.equal(result.fixes[0], hook.fix);
  const impacts = result.items
    .filter((i) => i.status !== 'pass')
    .map((i) => i.impact)
    .sort((a, b) => b - a);
  assert.deepEqual(
    result.fixes,
    result.items.filter((i) => i.status !== 'pass')
      .sort((a, b) => b.impact - a.impact).map((i) => i.fix),
  );
  assert.ok(impacts[0] >= impacts[impacts.length - 1]);
});

test('uploadReadiness: strong inputs beat weak inputs; flexible shapes', () => {
  const strong = uploadReadiness({
    hookReport: { overallScore: 92 },
    title: 'Stop Doing This Roblox Mistake (10,000 Robux)',
    caption: 'Stop doing this Roblox mistake. Here is the fix.\n\nSubscribe for daily tips. #shorts',
    hashtags: ['#roblox', '#gaming', '#shorts', '#robloxtips'],
    safeZoneScore: 95,
    videoSpecs: [{ status: 'pass' }, { status: 'pass' }, { score: 90 }],
    loudness: { meanVolumeDb: -15, maxVolumeDb: -2 },
    thumbnail: { status: 'pass', flags: [] },
    subtitles: true,
    platform: 'youtube-shorts',
  });
  const weak = uploadReadiness({
    hookScore: 25,
    titleScore: 30,
    captionScore: 35,
    hashtagScore: 20,
    safeZoneScore: 40,
    videoSpecs: { pass: 1, warn: 1, fail: 3 },
    loudness: { meanVolumeDb: -30, maxVolumeDb: -0.1 },
    thumbnail: { status: 'fail', flags: [{ severity: 'fail' }] },
    subtitles: false,
  });
  assert.ok(strong.readinessPercent > weak.readinessPercent,
    `strong=${strong.readinessPercent} weak=${weak.readinessPercent}`);
  assert.ok(strong.readinessPercent >= 75, `strong=${strong.readinessPercent}`);
  assert.ok(weak.readinessPercent < 50, `weak=${weak.readinessPercent}`);
  assert.ok(['A', 'B'].includes(strong.grade));
});

test('postingPlan: niche windows, weekly calendar, honest note', () => {
  const gaming = postingPlan({ niche: 'gaming' });
  assert.equal(gaming.niche, 'gaming');
  assert.equal(gaming.timezone, 'Asia/Kolkata');
  assert.match(gaming.note, /starting points/i);
  assert.match(gaming.note, /analytics/i);
  assert.match(gaming.note, /no algorithm guarantee/i);
  assert.ok(gaming.windows.length >= 3);
  for (const w of gaming.windows) {
    assert.ok(w.day && w.timeRange && w.label && w.reason);
  }
  assert.equal(gaming.weeklyCalendar.length, 7);
  for (const day of gaming.weeklyCalendar) {
    assert.ok(day.day && day.window && day.focus);
  }
  // Gaming leans evening/weekend; fitness leans early morning.
  assert.match(gaming.windows.map((w) => w.timeRange).join(' '), /19:00|20:00/);
  const fitness = postingPlan({ niche: 'fitness', timezone: 'America/New_York' });
  assert.equal(fitness.timezone, 'America/New_York');
  assert.match(fitness.windows[0].timeRange, /^0[56]:/);
  // Unknown niche falls back to general without crashing.
  assert.equal(postingPlan({ niche: 'underwater-basket-weaving' }).niche, 'general');
  assert.equal(postingPlan().niche, 'general');

  const md = formatPlanMarkdown(gaming);
  assert.match(md, /\| Day \|/);
  assert.ok(md.includes('Asia/Kolkata'));
  assert.ok(md.includes(gaming.windows[0].timeRange));
});
