import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AppError,
  assertValidObjectId,
  escapeRegex,
  resolveDateKey,
} from './validation';

test('escapeRegex trims, escapes metacharacters, and truncates to maxLength', () => {
  assert.equal(escapeRegex('  centella.*(cica)+[v2]?  '), 'centella\\.\\*\\(cica\\)\\+\\[v2\\]\\?');
  assert.equal(escapeRegex('a'.repeat(150), 20).length, 20);
  assert.equal(escapeRegex('niacinamide$1^2{3}|4\\5'), 'niacinamide\\$1\\^2\\{3\\}\\|4\\\\5');
});

test('assertValidObjectId accepts valid 24-hex ObjectIds and rejects malformed inputs', () => {
  const valid = '507f1f77bcf86cd799439011';
  assert.equal(assertValidObjectId(valid, 'scanId'), valid);

  for (const bad of ['', 'invalid', '12charstring', '507f1f77bcf86cd79943901z', 123, null, undefined]) {
    assert.throws(
      () => assertValidObjectId(bad, 'scanId'),
      (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'INVALID_OBJECT_ID'
    );
  }
});

test('resolveDateKey defaults to current UTC date when omitted', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  assert.equal(resolveDateKey(undefined, now), '2026-12-19');
  assert.equal(resolveDateKey('', now), '2026-12-19');
});

test('resolveDateKey accepts dates within +-1 day of current UTC date', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  assert.equal(resolveDateKey('2026-12-18', now), '2026-12-18');
  assert.equal(resolveDateKey('2026-12-19', now), '2026-12-19');
  assert.equal(resolveDateKey('2026-12-20', now), '2026-12-20');
});

test('resolveDateKey rejects invalid format, impossible calendar dates, and out-of-range dates', () => {
  const now = new Date('2026-12-19T12:00:00Z');

  assert.throws(
    () => resolveDateKey('19-12-2026', now),
    (err: unknown) => err instanceof AppError && err.statusCode === 400
  );
  assert.throws(
    () => resolveDateKey('2026-02-30', now),
    (err: unknown) => err instanceof AppError && err.statusCode === 400
  );
  assert.throws(
    () => resolveDateKey('2026-12-17', now),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'DATE_KEY_OUT_OF_RANGE'
  );
  assert.throws(
    () => resolveDateKey('2026-12-21', now),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'DATE_KEY_OUT_OF_RANGE'
  );
});

