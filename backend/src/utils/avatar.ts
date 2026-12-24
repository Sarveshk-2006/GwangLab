import { AppError } from './validation';

export const MAX_AVATAR_RAW_BYTES = 350 * 1024; // 350 KB decoded binary cap
const AVATAR_DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i;

export type AllowedAvatarMime = 'image/jpeg' | 'image/png' | 'image/webp';

function detectMimeFromMagicBytes(buf: Buffer): AllowedAvatarMime | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Validates and normalizes a user profile picture data URL.
 * Strictly requires valid JPEG, PNG, or WebP binary magic bytes (rejecting SVG, HTML, GIF, etc.)
 * and normalizes the stored MIME type to match the verified bytes (handles Expo Web canvas quirks).
 */
export function validateAvatarDataUrl(rawInput: string): {
  dataUrl: string;
  mimeType: AllowedAvatarMime;
  byteLength: number;
} {
  const trimmed = rawInput.trim();
  const match = AVATAR_DATA_URL_RE.exec(trimmed);
  if (!match) {
    throw new AppError(
      'Profile photo must be a valid JPEG, PNG, or WebP image.',
      400,
      'INVALID_AVATAR_FORMAT'
    );
  }

  const cleanB64 = match[2].replace(/\s+/g, '');

  if (!cleanB64 || Math.ceil((cleanB64.length * 3) / 4) > MAX_AVATAR_RAW_BYTES + 16) {
    throw new AppError(
      'Profile photo exceeds the 350 KB size limit. Please pick a smaller image.',
      413,
      'AVATAR_TOO_LARGE'
    );
  }

  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0) {
    throw new AppError('Profile photo payload is empty.', 400, 'EMPTY_AVATAR');
  }
  if (buf.length > MAX_AVATAR_RAW_BYTES) {
    throw new AppError(
      'Profile photo exceeds the 350 KB size limit. Please pick a smaller image.',
      413,
      'AVATAR_TOO_LARGE'
    );
  }

  const detectedMime = detectMimeFromMagicBytes(buf);
  if (!detectedMime) {
    throw new AppError(
      'Unsupported or corrupted image file. Please upload a valid JPEG, PNG, or WebP photo.',
      400,
      'INVALID_AVATAR_SIGNATURE'
    );
  }

  return {
    dataUrl: `data:${detectedMime};base64,${buf.toString('base64')}`,
    mimeType: detectedMime,
    byteLength: buf.length,
  };
}
