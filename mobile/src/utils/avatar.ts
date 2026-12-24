export const MAX_AVATAR_BYTES = 350 * 1024; // 350 KB binary limit matching backend
const DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;

export function getUserInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'G';
  return clean
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function estimateBase64Bytes(cleanB64: string): number {
  const stripped = cleanB64.replace(/\s+/g, '').replace(/=+$/, '');
  return Math.floor((stripped.length * 3) / 4);
}

/**
 * Sniffs the true image MIME type from common base64 magic prefixes.
 * Prevents Expo Web manipulator/picker mismatches (e.g. PNG/WebP bytes labeled image/jpeg).
 */
export function sniffMimeFromBase64(cleanB64: string): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const head = cleanB64.replace(/\s+/g, '').slice(0, 20);
  if (head.startsWith('/9j/')) return 'image/jpeg';
  if (head.startsWith('iVBORw0KGgo')) return 'image/png';
  if (head.startsWith('UklGR')) return 'image/webp';
  return null;
}

export function validateClientAvatarDataUrl(raw: string): {
  ok: boolean;
  dataUrl?: string;
  error?: string;
} {
  const match = DATA_URL_RE.exec((raw || '').trim());
  if (!match) {
    return {
      ok: false,
      error: 'Please choose a JPEG, PNG, or WebP image.',
    };
  }
  const declaredMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const cleanB64 = match[2].replace(/\s+/g, '');
  if (!cleanB64) {
    return { ok: false, error: 'Selected image was empty. Please try another photo.' };
  }
  if (estimateBase64Bytes(cleanB64) > MAX_AVATAR_BYTES) {
    return {
      ok: false,
      error: 'Photo is still over 350 KB after resizing. Please choose a smaller photo.',
    };
  }
  const sniffed = sniffMimeFromBase64(cleanB64);
  const finalMime = sniffed || declaredMime;
  return {
    ok: true,
    dataUrl: `data:${finalMime};base64,${cleanB64}`,
  };
}

export function normalizePickerAvatarDataUrl(input: {
  base64?: string | null;
  mimeType?: string | null;
}): { ok: boolean; dataUrl?: string; error?: string } {
  const b64 = (input.base64 || '').trim();
  if (!b64) {
    return { ok: false, error: 'Could not read image bytes. Please choose another photo.' };
  }
  if (b64.startsWith('data:')) {
    return validateClientAvatarDataUrl(b64);
  }
  const sniffed = sniffMimeFromBase64(b64);
  const rawMime = (input.mimeType || 'image/jpeg').toLowerCase();
  const declaredMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const effectiveMime = sniffed || declaredMime;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(effectiveMime)) {
    return { ok: false, error: 'Unsupported format. Please select a JPEG, PNG, or WebP image.' };
  }
  return validateClientAvatarDataUrl(`data:${effectiveMime};base64,${b64}`);
}
