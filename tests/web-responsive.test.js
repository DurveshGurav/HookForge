// Web responsive (v4) tests: Mobile / Tablet / Laptop / PC layout classes,
// Device Preview switcher wiring, breakpoint + scale pure helpers.
// Static checks mirror web-dashboard.test.js; helpers run headlessly in vm.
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

function loadHelpers() {
  const dash = scripts.find(s => s.includes('HookForgeDashboard'));
  assert.ok(dash, 'dashboard script present');
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(dash, sandbox);
  return sandbox.HookForgeDashboard;
}

test('responsive: layout class rules exist for all 4 device modes', () => {
  for (const mode of ['mobile', 'tablet', 'laptop', 'pc']) {
    assert.ok(html.includes(`.app.layout-${mode}{`), `layout-${mode} root rule`);
    assert.ok(html.includes(`.app.layout-${mode} .dash-stats`), `${mode} stats grid`);
    assert.ok(html.includes(`.app.layout-${mode} .tool-grid`), `${mode} tool grid`);
    assert.ok(html.includes(`.app.layout-${mode} main#main`), `${mode} content width`);
  }
  // Distinct nav per class: bottom tabs / icon rail / full sidebar widths.
  assert.ok(html.includes('.app.layout-mobile .tabbar{display:grid'), 'mobile bottom tabs');
  assert.ok(html.includes('.app.layout-tablet{grid-template-columns:84px'), 'tablet icon rail');
  assert.ok(html.includes('.app.layout-laptop{grid-template-columns:240px'), 'laptop sidebar');
  assert.ok(html.includes('.app.layout-pc{grid-template-columns:264px'), 'pc sidebar');
  assert.ok(html.includes('.app.layout-pc .dash-stats{grid-template-columns:repeat(6'), 'pc stats 6-col');
  assert.ok(html.includes('.app.layout-tablet .dash-stats{grid-template-columns:repeat(3'), 'tablet stats 3-col');
  assert.ok(html.includes('.app.layout-mobile .dash-stats{grid-template-columns:repeat(2'), 'mobile stats 2-col');
  assert.ok(html.includes('env(safe-area-inset-bottom)'), 'safe-area insets');
});

test('responsive: breakpoint constants match documented widths', () => {
  const { DEVICE_BREAKPOINTS, DEVICE_PREVIEWS, DEVICE_MODES } = loadHelpers();
  assert.deepEqual({ ...DEVICE_BREAKPOINTS },
    { mobileMax: 640, tabletMax: 1024, laptopMax: 1440 });
  assert.deepEqual([...DEVICE_MODES], ['mobile', 'tablet', 'laptop', 'pc']);
  assert.equal(DEVICE_PREVIEWS.mobile.width, 390);
  assert.equal(DEVICE_PREVIEWS.mobile.height, 844);
  assert.equal(DEVICE_PREVIEWS.tablet.width, 820);
  assert.equal(DEVICE_PREVIEWS.tablet.height, 1180);
  assert.equal(DEVICE_PREVIEWS.laptop.width, 1280);
  assert.equal(DEVICE_PREVIEWS.laptop.height, 800);
  assert.equal(DEVICE_PREVIEWS.pc.width, 1600);
  assert.equal(DEVICE_PREVIEWS.pc.height, 900);
});

test('responsive: layoutModeForWidth at every boundary', () => {
  const { layoutModeForWidth } = loadHelpers();
  const cases = [
    [320, 'mobile'], [390, 'mobile'], [640, 'mobile'],
    [641, 'tablet'], [820, 'tablet'], [1024, 'tablet'],
    [1025, 'laptop'], [1280, 'laptop'], [1440, 'laptop'],
    [1441, 'pc'], [1600, 'pc'], [1920, 'pc'],
  ];
  for (const [w, mode] of cases) assert.equal(layoutModeForWidth(w), mode, `${w}px`);
  assert.equal(layoutModeForWidth(undefined), 'laptop', 'junk width falls back safely');
  assert.equal(layoutModeForWidth(NaN), 'laptop');
});

test('responsive: resolveLayoutMode — forced preview beats viewport, auto follows it', () => {
  const { resolveLayoutMode } = loadHelpers();
  assert.equal(resolveLayoutMode('auto', 390), 'mobile');
  assert.equal(resolveLayoutMode('auto', 1920), 'pc');
  assert.equal(resolveLayoutMode('mobile', 1920), 'mobile', 'preview mobile on a PC screen');
  assert.equal(resolveLayoutMode('pc', 390), 'pc', 'preview PC on a phone screen');
  assert.equal(resolveLayoutMode('tablet', 1280), 'tablet');
  assert.equal(resolveLayoutMode('bogus', 820), 'tablet', 'unknown selection = auto');
  assert.equal(resolveLayoutMode(null, 820), 'tablet');
});

test('responsive: previewScale fits frame, never upscales', () => {
  const { previewScale, previewFrameSize } = loadHelpers();
  assert.equal(previewScale(414, 900, 1600, 1000), 1, 'fits: actual size');
  assert.equal(previewScale(1600, 900, 800, 900), 0.5, 'width-bound');
  assert.equal(previewScale(820, 1180, 1600, 590), 0.5, 'height-bound');
  assert.equal(previewScale(390, 844, 195, 2000), 0.5);
  assert.equal(previewScale(0, 0, 800, 600), 1, 'degenerate input safe');
  const mobile = previewFrameSize('mobile');
  assert.equal(mobile.totalWidth, 390 + 24, 'bezel added outside true layout width');
  assert.equal(mobile.totalHeight, 844 + 28 + 24, 'chrome + bezel outside app height');
  assert.equal(previewFrameSize('pc').totalWidth, 1606);
  assert.equal(previewFrameSize('auto'), null);
});

test('device preview: switcher, menu, frame and exit ids present + wired', () => {
  for (const id of ['app-root', 'device-switcher', 'device-toggle', 'device-menu',
    'device-readout', 'device-live', 'preview-stage', 'preview-bar',
    'preview-bar-label', 'preview-exit', 'preview-scaler', 'preview-frame',
    'preview-chrome']) {
    assert.ok(ids.includes(id), id);
  }
  for (const sel of ['auto', 'mobile', 'tablet', 'laptop', 'pc']) {
    assert.ok(html.includes(`data-device-preview="${sel}"`), `option ${sel}`);
  }
  for (const icon of ['i-device-auto', 'i-device-mobile', 'i-device-tablet',
    'i-device-laptop', 'i-device-pc']) {
    assert.ok(html.includes(`id="${icon}"`), icon);
  }
  assert.ok(html.includes('aria-pressed'), 'aria-pressed on options');
  assert.ok(html.includes('aria-controls="device-menu"'), 'toggle controls menu');
  // JS wiring: every $ id reference in the dashboard script exists.
  const dash = scripts.find(s => s.includes('HookForgeDashboard'));
  const idSet = new Set(ids);
  const refs = new Set([...dash.matchAll(/\$\("([^"]+)"\)/g)].map(m => m[1]));
  assert.deepEqual([...refs].filter(id => !idSet.has(id)), []);
});

test('device preview: Esc exits, Auto resets, selection never persisted', () => {
  const dash = scripts.find(s => s.includes('HookForgeDashboard'));
  assert.ok(dash.includes('e.key === "Escape"'), 'Esc handler present');
  assert.ok(dash.includes('if (previewSelection !== "auto") setPreview("auto", true)'),
    'Esc returns to Auto');
  assert.ok(dash.includes('var previewSelection = "auto"'), 'starts in Auto');
  assert.ok(!/localStorage[^;]*preview/i.test(dash), 'preview not written to localStorage');
  assert.ok(!dash.includes('hookforge-preview'), 'no preview storage key');
  assert.ok(dash.includes('addEventListener("resize", scheduleLayout)'), 'resize listener');
  assert.ok(dash.includes('matchMedia'), 'matchMedia breakpoint listeners');
  assert.ok(dash.includes('data-layout-mode'), 'mode exposed on app root');
});

test('device preview: frame chrome variants + scaling CSS present', () => {
  for (const marker of ['body.previewing .preview-frame[data-device="mobile"]',
    'body.previewing .preview-frame[data-device="tablet"]',
    'body.previewing .preview-frame[data-device="laptop"]',
    'body.previewing .preview-frame[data-device="pc"]',
    '.chrome-notch', '.chrome-dots', '.chrome-url',
    'transform-origin:top center', 'body.previewing .shell']) {
    assert.ok(html.includes(marker), marker);
  }
  // Still one self-contained offline file.
  assert.equal((html.match(/(?:src|href)\s*=\s*"https?:\/\/[^"]+/gi) || []).length, 0);
  const seen = new Set();
  assert.deepEqual(ids.filter(id => (seen.has(id) ? true : (seen.add(id), false))), [],
    'no duplicate ids after v4 additions');
});
