import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeHook, PRESETS, getPreset } from '../src/core/index.js';

const STRONG = "Stop doing this Roblox mistake — it's costing you 10,000 Robux every week";
const WEAK = "Hey guys welcome back to my channel, in today's video we are going to talk about some stuff";

test('strong hook scores high, weak throat-clearing scores low', () => {
  const s = analyzeHook(STRONG);
  const w = analyzeHook(WEAK);
  assert.ok(s.overallScore >= 75, `strong=${s.overallScore}`);
  assert.ok(w.overallScore <= 35, `weak=${w.overallScore}`);
  assert.equal(s.tier, 'strong');
  assert.equal(w.tier, 'weak');
  assert.equal(w.mechanism.primary, 'throat-clearing');
  assert.ok(w.flags.some((f) => /filler|throat/i.test(f.code + f.message)));
});

test('curiosity hook with number scores strong', () => {
  const r = analyzeHook('Why does nobody talk about this 3-second coding trick that fixes lag instantly?');
  assert.ok(r.overallScore >= 70, `score=${r.overallScore}`);
  assert.equal(r.mechanism.primary, 'curiosity-gap');
});

test('mechanism classification cases', () => {
  const cases = [
    ['Warning: this one mistake will ruin your exam revision tonight', 'direct-warning'],
    ['Everything you know about saving money is wrong — here is the proof', 'contrarian-claim'],
    ['I lost 5 kilos in 30 days without giving up rice, here is how', 'stakes-outcome'],
    ['Wait. Your phone is listening even when the screen is off', 'pattern-interrupt'],
  ];
  for (const [text, expected] of cases) {
    const r = analyzeHook(text);
    assert.equal(r.mechanism.primary, expected, `${text} -> ${r.mechanism.primary}`);
    assert.ok(r.mechanism.confidence > 0 && r.mechanism.confidence <= 1);
    assert.ok(Array.isArray(r.mechanism.signals));
  }
});

test('pacing flags at thresholds', () => {
  const rushed = analyzeHook(Array(23).fill('word').join(' ')); // 23/5 = 4.6 WPS
  assert.equal(rushed.pacing.status, 'rushed');
  assert.ok(rushed.pacing.wordsPerSecond > 4.2);
  assert.ok(rushed.flags.some((f) => /rush|pace|fast/i.test(f.code + f.message)));

  const sluggish = analyzeHook('Hello there friend'); // 3/5 = 0.6 WPS
  assert.equal(sluggish.pacing.status, 'sluggish');
  assert.ok(sluggish.pacing.wordsPerSecond < 1.8);

  const good = analyzeHook(STRONG);
  assert.equal(good.pacing.status, 'good');
  assert.ok(good.pacing.wps0to3 > 0 && good.pacing.wps0to5 > 0);
});

test('explicit duration changes pacing', () => {
  const r = analyzeHook('one two three four five six seven eight nine ten', { durationSeconds: 2 });
  assert.equal(r.pacing.durationSeconds, 2);
  assert.equal(r.pacing.durationEstimated, false);
  assert.equal(r.pacing.wordsPerSecond, 5);
});

test('empty input does not crash', () => {
  const r = analyzeHook('');
  assert.ok(r.overallScore < 45);
  assert.ok(r.flags.length > 0);
});

test('report shape: subScores, rewrites, recommendations', () => {
  const r = analyzeHook(WEAK);
  for (const k of ['hookStrength', 'pacing', 'clarity', 'payoff', 'specificity', 'safeZone']) {
    assert.ok(Number.isInteger(r.subScores[k]) && r.subScores[k] >= 0 && r.subScores[k] <= 100, k);
  }
  assert.equal(r.rewrites.length, 3);
  assert.equal(new Set(r.rewrites.map((x) => x.mechanism)).size, 3);
  for (const rw of r.rewrites) assert.ok(rw.text.length > 10 && !/^hey guys/i.test(rw.text));
  assert.ok(r.recommendations.length >= 1);
  assert.equal(r.schemaVersion, '1.0.0');
  assert.equal(r.meta.deterministic, true);
});

test('deterministic: same input, same report', () => {
  assert.deepEqual(analyzeHook(STRONG), analyzeHook(STRONG));
});

test('presets exist, weights sum to 1, unknown preset throws', () => {
  for (const id of ['talking-head', 'faceless-explainer', 'whiteboard-stickman', 'product-demo']) {
    const p = getPreset(id);
    const sum = Object.values(p.weights).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 0.001, `${id} weights=${sum}`);
    const r = analyzeHook(STRONG, { preset: id });
    assert.equal(r.meta.preset, id);
  }
  assert.throws(() => getPreset('nope'), /talking-head/);
  assert.throws(() => analyzeHook(STRONG, { preset: 'nope' }));
});
