import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSETS,
  COLORS,
  createSeededRng,
  hexToRgb01,
  parseSlatUnit,
  parseCellFraction,
  computeCoverCrop,
  designRectToViewportPercent,
  computeBandWaveHeight,
  computeCardInitialTransform,
  WHY_DESIGN_RECTS,
} from './savarraConfig';

test('seeded LCG produces deterministic sequence in [0, 1)', () => {
  const a = createSeededRng(7);
  const b = createSeededRng(7);
  for (let i = 0; i < 20; i++) {
    const va = a();
    const vb = b();
    assert.equal(va, vb);
    assert.ok(va >= 0 && va < 1);
  }
  const c = createSeededRng(11);
  assert.notEqual(createSeededRng(7)(), c());
});

test('Higgsfield asset URLs encode wrapper and use exact CDN paths', () => {
  assert.ok(ASSETS.dolly.startsWith('https://d8j0ntlcm91z4.cloudfront.net/'));
  assert.ok(ASSETS.dolly.endsWith('.mp4'));
  assert.ok(ASSETS.plateDesktop.startsWith('https://images.higgs.ai/?default=1&output=webp&url='));
  assert.ok(ASSETS.plateDesktop.includes('&w=2048&q=90'));
  assert.ok(ASSETS.plateMobile.includes('&w=1400&q=90'));
});

test('hexToRgb01 converts Campfire Umber tokens accurately', () => {
  const [r, g, b] = hexToRgb01(COLORS.dark);
  assert.ok(Math.abs(r - 0x12 / 255) < 1e-6);
  assert.ok(Math.abs(g - 0x0c / 255) < 1e-6);
  assert.ok(Math.abs(b - 0x07 / 255) < 1e-6);

  const [sr, sg, sb] = hexToRgb01(COLORS.stage);
  assert.ok(Math.abs(sr - 0xed / 255) < 1e-6);
  assert.ok(Math.abs(sg - 0xd9 / 255) < 1e-6);
  assert.ok(Math.abs(sb - 0xcf / 255) < 1e-6);
});

test('parseSlatUnit handles %, vw relative to canvas width, and px', () => {
  // 100vw x 200vh canvas at 1440x1800 GL px
  assert.equal(parseSlatUnit('50%', 1800, 1440, 1), 900);
  assert.equal(parseSlatUnit('33.33vw', 1800, 1440, 1), 1440 * 0.3333);
  assert.equal(parseSlatUnit(-33.33 + '%', 1440, 1440, 1), -1440 * 0.3333);
  assert.equal(parseSlatUnit(0, 1800, 1440, 1.5), 0);
  assert.equal(parseCellFraction('-2%'), -0.02);
  assert.equal(parseCellFraction('102%'), 1.02);
});

test('computeCoverCrop applies hero plate 40/2048 top and 1152/2048 height crop', () => {
  const rect = computeCoverCrop(2048, 2048, 1440, 900, 40 / 2048, 1152 / 2048);
  // Base region is 2048x1152 (16:9), destination is 1440x900 (16:10 -> narrower)
  assert.ok(Math.abs(rect.sy - 40) < 1e-6);
  assert.ok(Math.abs(rect.sh - 1152) < 1e-6);
  assert.ok(Math.abs(rect.sw - 1152 * (1440 / 900)) < 1e-6);
  assert.ok(rect.sx > 0);
});

test('designRectToViewportPercent preserves exact coordinates at 1440x900 and uniform scaling on wide viewports', () => {
  const atBase = designRectToViewportPercent(WHY_DESIGN_RECTS.egrets, 1440, 900);
  assert.ok(Math.abs(atBase.xNum - (130 / 1440) * 100) < 1e-6);
  assert.ok(Math.abs(atBase.yNum - (102 / 900) * 100) < 1e-6);
  assert.ok(Math.abs(atBase.wNum - (317 / 1440) * 100) < 1e-6);
  assert.ok(Math.abs(atBase.hNum - (316 / 900) * 100) < 1e-6);

  // At 1920x900, u = 1, centered horizontally by +240px
  const atWide = designRectToViewportPercent(WHY_DESIGN_RECTS.topAcacia, 1920, 900);
  assert.ok(Math.abs(atWide.xNum - ((240 + 1110) / 1920) * 100) < 1e-6);
  assert.ok(Math.abs(atWide.wNum - (300 / 1920) * 100) < 1e-6);
});

test('computeBandWaveHeight stays within expected normalized vertical band', () => {
  const rng = createSeededRng(11);
  for (let i = 0; i < 600; i++) {
    const h = computeBandWaveHeight(i, 600, rng());
    assert.ok(h > 0.15 && h < 0.6, `expected band height in (0.15, 0.6), got ${h}`);
  }
});

test('computeCardInitialTransform places cards off the right edge with seeded tilt and parity offset', () => {
  const rng = createSeededRng(3);
  const c0 = computeCardInitialTransform(0, 1440, 628, rng);
  const c1 = computeCardInitialTransform(1, 1440, 1050, rng);
  assert.equal(c0.x, 1440 - 628 + 40);
  assert.equal(c1.x, 1440 - 1050 + 40);
  assert.ok(Math.abs(c0.xPercent) >= 20 && Math.abs(c0.xPercent) <= 30);
  assert.ok(c0.yPercent === 85 || c0.yPercent === 95); // 75 + 15 +/- 5
  assert.ok(c1.yPercent === 55 || c1.yPercent === 65); // 75 - 15 +/- 5
  assert.ok(Math.abs(c0.rotation) >= 5 && Math.abs(c0.rotation) <= 10);
});
