/**
 * Normalizes `EXPO_PUBLIC_API_URL` so values both with and without a trailing `/api`
 * (or trailing `/`) resolve consistently to `<origin>/api`.
 */
export function normalizeApiBaseUrl(
  rawUrl: string | undefined,
  fallbackUrl: string
): string {
  const candidate = (rawUrl || '').trim().replace(/\/+$/, '');
  const base = candidate || fallbackUrl.trim().replace(/\/+$/, '');
  if (!base) return '/api';
  return /\/api$/i.test(base) ? base : `${base}/api`;
}

