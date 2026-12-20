import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeHook } from '../src/core/index.js';

const data = JSON.parse(readFileSync(new URL('../fixtures/hooks.json', import.meta.url), 'utf8'));
const hooks = data.hooks || data;
const scored = hooks.map((h) => ({ ...h, report: analyzeHook(h.text, { preset: h.preset || 'talking-head' }) }));

test('fixtures: 12+ annotated hooks across tiers and niches', () => {
  assert.ok(hooks.length >= 12, `count=${hooks.length}`);
  for (const tier of ['strong', 'mediocre', 'weak']) {
    assert.ok(hooks.filter((h) => h.expectedTier === tier).length >= 3, tier);
  }
  assert.ok(new Set(hooks.map((h) => h.niche)).size >= 5);
  assert.ok(hooks.some((h) => h.expectedMechanism === 'throat-clearing'));
  for (const h of hooks) assert.ok(h.id && h.text && h.notes, JSON.stringify(h));
});

test('fixture score stability: every strong beats every weak', () => {
  const strong = scored.filter((h) => h.expectedTier === 'strong');
  const weak = scored.filter((h) => h.expectedTier === 'weak');
  const mediocre = scored.filter((h) => h.expectedTier === 'mediocre');
  const minStrong = Math.min(...strong.map((h) => h.report.overallScore));
  const maxWeak = Math.max(...weak.map((h) => h.report.overallScore));
  assert.ok(minStrong > maxWeak, `minStrong=${minStrong} maxWeak=${maxWeak}\n` +
    scored.map((h) => `${h.expectedTier} ${h.report.overallScore} ${h.id}`).join('\n'));
  const avg = (arr) => arr.reduce((a, h) => a + h.report.overallScore, 0) / arr.length;
  assert.ok(avg(strong) > avg(mediocre) && avg(mediocre) > avg(weak),
    `avg strong=${avg(strong).toFixed(1)} mediocre=${avg(mediocre).toFixed(1)} weak=${avg(weak).toFixed(1)}`);
});

test('fixture tier bands are respected', () => {
  for (const h of scored) {
    if (h.expectedTier === 'strong') assert.ok(h.report.overallScore >= 65, `${h.id}=${h.report.overallScore}`);
    if (h.expectedTier === 'weak') assert.ok(h.report.overallScore <= 45, `${h.id}=${h.report.overallScore}`);
  }
});
