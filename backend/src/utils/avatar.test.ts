import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_AVATAR_RAW_BYTES, validateAvatarDataUrl } from './avatar';
import { AppError } from './validation';

const TINY_JPEG_B64 = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]).toString('base64');

const TINY_PNG_B64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]).toString('base64');

const TINY_WEBP_B64 = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1').toString('base64');

test('validateAvatarDataUrl accepts valid JPEG, PNG, and WebP payloads and normalizes image/jpg', () => {
  const jpg = validateAvatarDataUrl(`data:image/jpg;base64,${TINY_JPEG_B64}`);
  assert.equal(jpg.mimeType, 'image/jpeg');
  assert.ok(jpg.dataUrl.startsWith('data:image/jpeg;base64,'));

  const png = validateAvatarDataUrl(`data:image/png;base64,${TINY_PNG_B64}`);
  assert.equal(png.mimeType, 'image/png');

  const webp = validateAvatarDataUrl(`data:image/webp;base64,${TINY_WEBP_B64}`);
  assert.equal(webp.mimeType, 'image/webp');
});

test('validateAvatarDataUrl normalizes real PNG/WebP bytes even if Expo Web labeled them image/jpeg', () => {
  const pngAsJpeg = validateAvatarDataUrl(`data:image/jpeg;base64,${TINY_PNG_B64}`);
  assert.equal(pngAsJpeg.mimeType, 'image/png');
  assert.ok(pngAsJpeg.dataUrl.startsWith('data:image/png;base64,'));

  const webpAsJpeg = validateAvatarDataUrl(`data:image/jpeg;base64,${TINY_WEBP_B64}`);
  assert.equal(webpAsJpeg.mimeType, 'image/webp');
  assert.ok(webpAsJpeg.dataUrl.startsWith('data:image/webp;base64,'));
});

test('validateAvatarDataUrl rejects SVG/non-image data URLs and spoofed scripts', () => {
  assert.throws(
    () => validateAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='),
    (err: unknown) => err instanceof AppError && err.statusCode === 400
  );

  const fakeJpg = Buffer.from('<script>alert(1)</script>').toString('base64');
  assert.throws(
    () => validateAvatarDataUrl(`data:image/jpeg;base64,${fakeJpg}`),
    (err: unknown) => err instanceof AppError && err.code === 'INVALID_AVATAR_SIGNATURE'
  );
});

test('validateAvatarDataUrl rejects oversized avatars with 413', () => {
  const bigBuf = Buffer.alloc(MAX_AVATAR_RAW_BYTES + 100);
  bigBuf[0] = 0xff;
  bigBuf[1] = 0xd8;
  bigBuf[2] = 0xff;
  assert.throws(
    () => validateAvatarDataUrl(`data:image/jpeg;base64,${bigBuf.toString('base64')}`),
    (err: unknown) => err instanceof AppError && err.statusCode === 413
  );
});
