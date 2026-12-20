// Web dashboard (v3) structure + pure-helper tests.
// Static wiring check: every id referenced from JS must exist in the HTML,
// ids must be unique, all 10 routed views + nav must be present, and the
// page must stay self-contained (0 external refs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'web/index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);

function loadDashboardHelpers() {
  const dash = scripts.find(s => s.includes('HookForgeDashboard'));
  assert.ok(dash, 'dashboard script present');
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(dash, sandbox);
  return sandbox.HookForgeDashboard;
}

test('web dashboard: all 10 routed views exist exactly once', () => {
  const routes = ['dashboard', 'hook', 'upload', 'safezone', 'thumbnail',
    'subtitles', 'compare', 'planner', 'history', 'library'];
  for (const r of routes) {
    assert.equal(ids.filter(id => id === `view-${r}`).length, 1, `view-${r}`);
    assert.ok(html.includes(`data-view="${r}"`), `data-view ${r}`);
    assert.ok(html.includes(`href="#/${r}"`), `nav link #/${r}`);
  }
});

test('web dashboard: no duplicate ids', () => {
  const seen = new Set();
  const dupes = ids.filter(id => (seen.has(id) ? true : (seen.add(id), false)));
  assert.deepEqual(dupes, []);
});

test('web dashboard: every JS id reference exists in the HTML', () => {
  const idSet = new Set(ids);
  const refs = new Set();
  for (const s of scripts) {
    for (const m of s.matchAll(/\$\("([^"]+)"\)/g)) refs.add(m[1]);
    for (const m of s.matchAll(/getElementById\("([^"]+)"\)/g)) refs.add(m[1]);
  }
  const missing = [...refs].filter(id => !idSet.has(id));
  assert.deepEqual(missing, [], `missing ids: ${missing.join(', ')}`);
});

test('web dashboard: self-contained, sidebar + tabbar + subtabs present', () => {
  assert.equal((html.match(/(?:src|href)\s*=\s*"https?:\/\/[^"]+/gi) || []).length, 0);
  for (const marker of ['class="sidebar"', 'class="tabbar"', 'id="tools-sheet"',
    'data-global-platform="both"', 'id="new-analysis"', 'id="dash-donut-ring"',
    'data-us-tab="titles"', 'data-us-panel="extras"', 'id="history-list"',
    'aria-current', 'prefers-reduced-motion']) {
    assert.ok(html.includes(marker), marker);
  }
});

test('web dashboard: v1/v2 tool ids all preserved', () => {
  for (const id of ['hook-input', 'dial-score', 'fixture-select', 'phone-preview',
    'zone-layer', 'report-file', 'ab-a-input', 'us-titles', 'us-yt-desc',
    'us-insta-caption', 'us-tags-broad', 'us-thumb-file', 'us-ready-pct',
    'us-sub-preview', 'us-plan-table', 'us-checklist']) {
    assert.ok(ids.includes(id), id);
  }
});

test('router: known, legacy, empty and unknown hashes', () => {
  const { parseRoute } = loadDashboardHelpers();
  assert.equal(parseRoute('#/dashboard'), 'dashboard');
  assert.equal(parseRoute('#/upload'), 'upload');
  assert.equal(parseRoute('#/history'), 'history');
  assert.equal(parseRoute('#analyzer'), 'hook');
  assert.equal(parseRoute('#preview'), 'safezone');
  assert.equal(parseRoute('#report'), 'history');
  assert.equal(parseRoute('#upload-studio'), 'upload');
  assert.equal(parseRoute(''), 'dashboard');
  assert.equal(parseRoute('#/nope'), 'dashboard');
  assert.equal(parseRoute(null), 'dashboard');
});

test('readiness aggregation: weighted, missing = neutral, grade bands', () => {
  const { aggregateReadiness, gradeFor } = loadDashboardHelpers();
  // demo-shaped items: hook 84/30, title 87/25, caption 100/20, tags 90/10, thumb missing/15
  const demo = aggregateReadiness([
    { score: 84, weight: 30 }, { score: 87, weight: 25 },
    { score: 100, weight: 20 }, { score: 90, weight: 10 },
    { score: null, weight: 15, missing: true }
  ]);
  assert.equal(demo.pct, 83);
  assert.equal(demo.grade, 'B');
  assert.equal(aggregateReadiness([]).pct, 0);
  assert.equal(aggregateReadiness([{ score: 'x', weight: 10 }]).pct, 50);
  assert.equal(gradeFor(85), 'A'); assert.equal(gradeFor(70), 'B');
  assert.equal(gradeFor(55), 'C'); assert.equal(gradeFor(40), 'D');
  assert.equal(gradeFor(39), 'F');
});

test('history serialization round-trips and migrates v0/junk safely', () => {
  const { serializeHistory, parseHistory } = loadDashboardHelpers();
  const entry = { id: '1', ts: 123, hook: 'Stop this mistake', topic: 'Roblox',
    niche: 'gaming', platform: 'both', preset: 'talking-head', title: 'T',
    hookScore: 84, readiness: 83 };
  const round = parseHistory(serializeHistory([entry]));
  assert.equal(round.length, 1);
  assert.equal(round[0].hook, entry.hook);
  assert.equal(round[0].hookScore, 84);
  assert.equal(parseHistory(JSON.stringify([entry])).length, 1, 'bare v0 array');
  assert.equal(parseHistory('not json').length, 0);
  assert.equal(parseHistory('').length, 0);
  assert.equal(parseHistory(JSON.stringify({ entries: [{ nope: 1 }, entry] })).length, 1);
});

test('demo data: strong Roblox hook scores 75+ in the web engine', () => {
  const { DEMO } = loadDashboardHelpers();
  const core = scripts.find(s => s.includes('function analyzeHook'));
  assert.ok(core, 'analyzer core script present');
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(core, sandbox);
  const report = sandbox.analyzeHook(DEMO.hook, {
    preset: 'talking-head', durationSeconds: 5, platform: 'shorts', safeZoneScore: 100
  });
  assert.ok(report.overallScore >= 75, `demo hook score ${report.overallScore}`);
  assert.equal(DEMO.niche, 'gaming');
});

test('regression: stat mini-bars are block-level (no giant gradient ovals)', () => {
  // Screenshot bug 2026-12-20: .mini-bar was an inline <span>, so height/
  // overflow were ignored and the block .mini-fill ballooned over the cards.
  assert.match(html, /\.stat-card \.mini-bar\{display:block;height:7px;/);
  assert.match(html, /\.stat-card \.mini-fill\{display:block;height:100%;/);
  assert.match(html, /\.stat-card\{[^}]*overflow:hidden;/);
});

test('regression: donut grade text stays inside the ring', () => {
  // Screenshot bug 2026-12-20: "Grade B · almost there" was wider than the
  // donut's inner circle and overlapped the ring on mobile.
  assert.match(html, /\.donut-center\{[^}]*padding:0 34px/);
  assert.match(html, /\.donut-grade\{[^}]*max-width:122px;white-space:pre-line/);
  assert.ok(html.includes('\\nalmost there'), 'grade label breaks onto two lines');
  assert.ok(!html.includes('· almost there'), 'no single-line grade label');
});
