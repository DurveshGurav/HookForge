import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSafeZone, SAFE_ZONES, CAPTION_PLACEMENTS } from '../src/core/index.js';

test('zones defined for both platforms in 0-1000 space', () => {
  for (const platform of ['youtube-shorts', 'instagram-reels']) {
    assert.ok(Array.isArray(SAFE_ZONES[platform]) && SAFE_ZONES[platform].length >= 3);
    for (const z of SAFE_ZONES[platform]) {
      assert.ok(z.x >= 0 && z.y >= 0 && z.x + z.width <= 1000 && z.y + z.height <= 1000, JSON.stringify(z));
      assert.ok(z.id && z.label);
    }
  }
});

test('safe-center placement is safe on both platforms', () => {
  for (const platform of ['youtube-shorts', 'instagram-reels']) {
    const r = checkSafeZone(CAPTION_PLACEMENTS['safe-center'], platform);
    assert.equal(r.safe, true, `${platform}: ${JSON.stringify(r.violations)}`);
    assert.equal(r.violations.length, 0);
    assert.equal(r.score, 100);
  }
});

test('bottom placement violates bottom UI zone', () => {
  const r = checkSafeZone(CAPTION_PLACEMENTS.bottom, 'youtube-shorts');
  assert.equal(r.safe, false);
  assert.ok(r.violations.length >= 1);
  assert.ok(r.score < 100);
  for (const v of r.violations) assert.ok(v.overlapPercent > 0 && v.overlapPercent <= 100);
});

test('box exactly covering a zone reports 100% overlap for it', () => {
  const zone = SAFE_ZONES['youtube-shorts'][0];
  const r = checkSafeZone({ x: zone.x, y: zone.y, width: zone.width, height: zone.height }, 'youtube-shorts');
  const hit = r.violations.find((v) => v.zoneId === zone.id);
  assert.ok(hit, 'expected violation for covered zone');
  assert.equal(hit.overlapPercent, 100);
});

test('partial overlap math: half the box inside a zone = 50%', () => {
  const zone = SAFE_ZONES['instagram-reels'].find((z) => z.y === 0) || SAFE_ZONES['instagram-reels'][0];
  // Box straddling the zone's bottom edge: top half inside, bottom half outside
  // (only valid if nothing else covers the lower half; use narrow box at left).
  const box = { x: zone.x, y: zone.y + zone.height - 50, width: Math.min(200, zone.width), height: 100 };
  const r = checkSafeZone(box, 'instagram-reels');
  const hit = r.violations.find((v) => v.zoneId === zone.id);
  assert.ok(hit);
  assert.equal(hit.overlapPercent, 50);
});

test('platform aliases and invalid box handling', () => {
  assert.equal(checkSafeZone(CAPTION_PLACEMENTS.center, 'shorts').platform, 'youtube-shorts');
  assert.equal(checkSafeZone(CAPTION_PLACEMENTS.center, 'reels').platform, 'instagram-reels');
  assert.throws(() => checkSafeZone({ x: 0, y: 0, width: 0, height: 10 }), TypeError);
  assert.throws(() => checkSafeZone(null), TypeError);
  assert.throws(() => checkSafeZone(CAPTION_PLACEMENTS.center, 'tiktok-unknown'));
});
