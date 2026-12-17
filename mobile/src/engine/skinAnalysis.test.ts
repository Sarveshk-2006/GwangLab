import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeRgbaImage, ALGORITHM_VERSION, rgbToLab } from './skinAnalysis';

function makeSyntheticFaceRgba(width = 160, height = 200): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      // Warm skin tone with slight deterministic texture variation
      const wave = ((x * 7 + y * 13) % 15) - 7;
      data[idx] = Math.min(255, Math.max(0, 212 + wave));
      data[idx + 1] = Math.min(255, Math.max(0, 165 + wave));
      data[idx + 2] = Math.min(255, Math.max(0, 140 + wave));
      data[idx + 3] = 255;
    }
  }
  return data;
}

test('rgbToLab converts pure white to L* ~ 100', () => {
  const lab = rgbToLab(255, 255, 255);
  assert.ok(lab.L > 99 && lab.L <= 100.1);
});

test('analyzeRgbaImage is deterministic (same image analysed twice -> identical scores)', () => {
  const rgba = makeSyntheticFaceRgba();
  const first = analyzeRgbaImage(160, 200, rgba);
  const second = analyzeRgbaImage(160, 200, rgba);

  assert.equal(first.algorithmVersion, ALGORITHM_VERSION);
  assert.equal(first.overallScore, second.overallScore);
  assert.deepEqual(first.metrics, second.metrics);
  assert.deepEqual(first.heatmapGrid, second.heatmapGrid);
});

test('analyzeRgbaImage computes overallScore as rounded equal-weighted mean of 5 metrics', () => {
  const rgba = makeSyntheticFaceRgba();
  const res = analyzeRgbaImage(160, 200, rgba);
  const expected = Math.round(
    (res.metrics.luminosity +
      res.metrics.hydrationSebumBalance +
      res.metrics.poreTexture +
      res.metrics.toneEvenness +
      res.metrics.barrierRedness) /
      5
  );
  assert.equal(res.overallScore, expected);
  assert.equal(res.zones.length, 8);
  assert.equal(res.heatmapGrid.oiliness.length, 144);
});

test('quality check rejects dark/non-face image', () => {
  const dark = new Uint8Array(160 * 200 * 4).fill(10);
  const res = analyzeRgbaImage(160, 200, dark);
  assert.equal(res.quality.passed, false);
  assert.ok(res.quality.issues.some((i) => i.code === 'NO_FACE' || i.code === 'TOO_DARK'));
});
