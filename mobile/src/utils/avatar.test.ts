import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getUserInitials,
  MAX_AVATAR_BYTES,
  normalizePickerAvatarDataUrl,
  validateClientAvatarDataUrl,
} from './avatar';

test('getUserInitials handles full names, single names, and empty inputs', () => {
  assert.equal(getUserInitials('Sarvesh Kulkarni'), 'SK');
  assert.equal(getUserInitials('mina'), 'M');
  assert.equal(getUserInitials('  '), 'G');
  assert.equal(getUserInitials(null), 'G');
});

test('validateClientAvatarDataUrl accepts valid images and normalizes image/jpg', () => {
  const sample = Buffer.from('tiny-jpeg-bytes').toString('base64');
  const res = validateClientAvatarDataUrl(`data:image/jpg;base64,${sample}`);
  assert.equal(res.ok, true);
  assert.ok(res.dataUrl?.startsWith('data:image/jpeg;base64,'));
});

test('validateClientAvatarDataUrl rejects invalid MIME and oversized payloads', () => {
  const svg = validateClientAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=');
  assert.equal(svg.ok, false);
  assert.ok(svg.error);

  const big = Buffer.alloc(MAX_AVATAR_BYTES + 2048).toString('base64');
  const over = validateClientAvatarDataUrl(`data:image/png;base64,${big}`);
  assert.equal(over.ok, false);
  assert.ok(over.error?.includes('350 KB'));
});

test('normalizePickerAvatarDataUrl builds data URLs cleanly and rejects unsupported formats', () => {
  const ok = normalizePickerAvatarDataUrl({
    base64: Buffer.from('hello-png').toString('base64'),
    mimeType: 'image/png',
  });
  assert.equal(ok.ok, true);
  assert.ok(ok.dataUrl?.startsWith('data:image/png;base64,'));

  const badMime = normalizePickerAvatarDataUrl({
    base64: Buffer.from('gif').toString('base64'),
    mimeType: 'image/gif',
  });
  assert.equal(badMime.ok, false);

  const empty = normalizePickerAvatarDataUrl({ base64: '', mimeType: 'image/jpeg' });
  assert.equal(empty.ok, false);
});

test('sniffMimeFromBase64 corrects Expo Web PNG/WebP payloads labeled as image/jpeg', () => {
  const pngB64 = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]).toString('base64');
  const fixedPng = normalizePickerAvatarDataUrl({ base64: pngB64, mimeType: 'image/jpeg' });
  assert.equal(fixedPng.ok, true);
  assert.ok(fixedPng.dataUrl?.startsWith('data:image/png;base64,'));

  const webpB64 = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1').toString('base64');
  const fixedWebp = normalizePickerAvatarDataUrl({ base64: webpB64, mimeType: 'image/jpeg' });
  assert.equal(fixedWebp.ok, true);
  assert.ok(fixedWebp.dataUrl?.startsWith('data:image/webp;base64,'));
});

