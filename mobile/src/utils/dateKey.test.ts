import assert from 'node:assert/strict';
import test from 'node:test';
import { getLocalDateKey } from './dateKey';

test('getLocalDateKey zero-pads single-digit months and days', () => {
  assert.equal(getLocalDateKey(new Date(2026, 0, 5, 9, 15, 0)), '2026-01-05');
  assert.equal(getLocalDateKey(new Date(2026, 8, 9, 12, 0, 0)), '2026-09-09');
  assert.equal(getLocalDateKey(new Date(2026, 11, 31, 23, 59, 59)), '2026-12-31');
});

test('getLocalDateKey uses local calendar components around midnight boundaries', () => {
  const justAfterMidnight = new Date(2026, 3, 15, 0, 5, 0);
  assert.equal(getLocalDateKey(justAfterMidnight), '2026-04-15');

  const justBeforeMidnight = new Date(2026, 3, 14, 23, 55, 0);
  assert.equal(getLocalDateKey(justBeforeMidnight), '2026-04-14');
});

