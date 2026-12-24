/**
 * Pure helpers for managing the user's currentRoutine shelf items in the Profile control center.
 */

export function parseShelfItems(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatShelfItems(items: string[]): string {
  return items
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
}

export function addShelfItem(existing: string[], nextItem: string): string[] {
  const clean = nextItem.trim().replace(/,+/g, ' ').replace(/\s+/g, ' ');
  if (!clean) return existing;
  const low = clean.toLowerCase();
  if (existing.some((item) => item.toLowerCase() === low)) return existing;
  return [...existing, clean].slice(0, 20);
}

export function removeShelfItem(existing: string[], target: string): string[] {
  const low = target.trim().toLowerCase();
  return existing.filter((item) => item.toLowerCase() !== low);
}

export function getSkinTypeSafetyHint(skinType?: string): string {
  const low = (skinType || '').trim().toLowerCase();
  if (low.includes('sensitiv')) {
    return 'Sensitive profile: fragrance, essential oils, and drying alcohols are automatically excluded; actives are paced gently (1–2x/week).';
  }
  if (low.includes('dry')) {
    return 'Dry profile: drying alcohols are excluded and exfoliating/drying actives are buffered with barrier hydration.';
  }
  if (low.includes('oily') || low.includes('combin')) {
    return 'Balanced hydration-sebum layering is prioritized to prevent stripping or congestion.';
  }
  if (low.includes('normal')) {
    return 'Gentle maintenance routine prioritizing daily SPF 50+ and consistent barrier hydration.';
  }
  return 'Select your skin type so GwangLab automatically applies matching safety rules and pacing.';
}

