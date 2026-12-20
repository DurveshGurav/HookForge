// Readymade Library (v5): counts, quality, API, CLI smoke, web wiring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LIBRARY, listLibrary, searchLibrary, fillTemplate, libraryStats, randomItem,
} from '../src/core/library.js';
import { analyzeHook } from '../src/core/analyze.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'web/index.html'), 'utf8');

test('library counts meet minimums, total 360+', () => {
  const stats = libraryStats();
  assert.ok(stats.byType.hook >= 120, `hooks ${stats.byType.hook}`);
  assert.ok(stats.byType.title >= 60, `titles ${stats.byType.title}`);
  assert.ok(stats.byType.caption >= 36, `captions ${stats.byType.caption}`);
  assert.ok(stats.byType.cta >= 40, `ctas ${stats.byType.cta}`);
  assert.ok(stats.byType.pinned >= 24, `pinned ${stats.byType.pinned}`);
  assert.ok(stats.byType.hashtags >= 27, `hashtags ${stats.byType.hashtags}`);
  assert.ok(stats.byType.script >= 18, `scripts ${stats.byType.script}`);
  assert.ok(stats.byType.thumbnail >= 36, `thumbnail ${stats.byType.thumbnail}`);
  assert.ok(stats.total >= 360, `total ${stats.total}`);
  assert.equal(stats.total, LIBRARY.length);
});

test('library ids unique, fields complete, placeholders well-formed', () => {
  const ids = new Set();
  for (const item of LIBRARY) {
    assert.ok(!ids.has(item.id), `duplicate id ${item.id}`);
    ids.add(item.id);
    assert.ok(item.text && item.example && item.style && item.platform, item.id);
    assert.ok(Array.isArray(item.niches) && item.niches.length, item.id);
    assert.ok(Array.isArray(item.tags) && item.tags.length, item.id);
    const opens = (item.text.match(/\{/g) || []).length;
    const wellFormed = (item.text.match(/\{[a-zA-Z][a-zA-Z0-9_]*\}/g) || []).length;
    assert.equal(opens, wellFormed, `malformed placeholder in ${item.id}`);
    assert.ok(!/\{[a-zA-Z]+\}/.test(item.example), `unfilled example ${item.id}`);
  }
});

test('hook templates span 6 mechanisms and 9 niches', () => {
  const hooks = listLibrary({ type: 'hook' });
  const mechs = new Set(hooks.map((h) => h.style));
  for (const m of ['curiosity-gap', 'contrarian-claim', 'stakes-outcome',
    'pattern-interrupt', 'direct-warning', 'list-number']) {
    assert.ok(mechs.has(m), `missing mechanism ${m}`);
    assert.ok(hooks.filter((h) => h.style === m).length >= 20, m);
  }
  for (const n of ['gaming', 'coding', 'finance', 'fitness', 'cooking',
    'study', 'comedy', 'product', 'general']) {
    assert.ok(listLibrary({ niche: n }).length >= 20, `niche ${n}`);
  }
  const sets = listLibrary({ type: 'hashtags' });
  for (const n of ['gaming', 'coding', 'finance', 'fitness', 'cooking',
    'study', 'comedy', 'product', 'general']) {
    assert.equal(sets.filter((s) => s.niches.includes(n)).length, 3, `hashtag sets ${n}`);
  }
});

test('example hooks score decently: median >= 60, none below 40', () => {
  const scores = listLibrary({ type: 'hook' })
    .map((h) => analyzeHook(h.example).overallScore)
    .sort((a, b) => a - b);
  const median = scores[Math.floor(scores.length / 2)];
  assert.ok(median >= 60, `median example hook score ${median}`);
  assert.ok(scores[0] >= 40, `lowest example hook score ${scores[0]}`);
});

test('list/search/fill/random API behaves', () => {
  assert.ok(listLibrary({ type: 'hooks' }).length >= 120, 'plural alias');
  assert.ok(listLibrary({ type: 'hook', niche: 'gaming', mechanism: 'stakes' })
    .every((i) => i.style === 'stakes-outcome' && i.niches.includes('gaming')));
  assert.ok(searchLibrary('roblox').length >= 10);
  assert.ok(searchLibrary('roblox trading').every((i) =>
    `${i.text} ${i.example} ${i.tags.join(' ')}`.toLowerCase().includes('roblox')));
  assert.equal(searchLibrary('zzzznotathing').length, 0);
  assert.equal(fillTemplate('Stop {mistake} in {topic}', { topic: 'Roblox' }),
    'Stop {mistake} in Roblox');
  assert.equal(fillTemplate('{topic} {topic}', { topic: 'Java' }), 'Java Java');
  assert.equal(randomItem('hook', () => 0).id, listLibrary({ type: 'hook' })[0].id);
  assert.ok(randomItem(null, () => 0.999).id);
  assert.equal(randomItem('nope', () => 0), null);
});

test('CLI library command: md, json, search, random', () => {
  const cli = join(root, 'src/cli/index.js');
  const md = execFileSync('node', [cli, 'library', '--type', 'hooks',
    '--niche', 'gaming', '--mechanism', 'stakes', '--limit', '3'], { encoding: 'utf8' });
  assert.match(md, /HookForge Library — 3 matching of 375/);
  assert.match(md, /hook-stakes-outcome-/);
  const json = JSON.parse(execFileSync('node', [cli, 'library',
    '--search', 'roblox', '--limit', '2', '--format', 'json'], { encoding: 'utf8' }));
  assert.ok(json.total >= 10 && json.shown === 2 && json.items[0].example);
  const one = JSON.parse(execFileSync('node', [cli, 'library', '--random',
    '--type', 'cta', '--format', 'json'], { encoding: 'utf8' }));
  assert.equal(one.shown, 1);
  assert.equal(one.items[0].type, 'cta');
});

test('web library view wiring: nav, route, controls, favorites, grids', () => {
  assert.equal((html.match(/id="view-library"/g) || []).length, 1);
  assert.match(html, /data-route="library" href="#\/library"/);
  assert.match(html, /"history", "library"\]/);
  for (const id of ['lib-topic', 'lib-search', 'lib-niche', 'lib-mechanism',
    'lib-grid', 'lib-count', 'lib-more', 'lib-shuffle', 'lib-toast']) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }
  assert.ok(html.includes('hookforge-favorites-v1'));
  assert.ok(html.includes('data-lib-type="favorites"'));
  assert.ok(html.includes('Alt+0'));
  // responsive library grid per device layout
  assert.match(html, /\.app\.layout-mobile \.lib-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(html, /\.app\.layout-tablet \.lib-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.match(html, /\.app\.layout-laptop \.lib-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/);
  assert.match(html, /\.app\.layout-pc \.lib-grid\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)\}/);
  // overflow guards (screenshot-bug lesson)
  assert.match(html, /\.lib-card\{[^}]*overflow:hidden;min-width:0;/);
  assert.match(html, /\.lib-card \.lib-text\{[^}]*overflow-wrap:anywhere/);
  // embedded data present, no duplicate ids overall
  assert.ok(html.includes('hook-curiosity-gap-01'));
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, new Set(ids).size, 'duplicate element ids');
  // prior screenshot fixes preserved
  assert.match(html, /\.stat-card \.mini-bar\{display:block;height:7px;/);
  assert.match(html, /\.donut-grade\{[^}]*max-width:122px;white-space:pre-line/);
});
