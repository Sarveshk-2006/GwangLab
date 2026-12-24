export type IngredientVisualGroup =
  | 'hydrators'
  | 'barrier-soothing'
  | 'brightening-antioxidant'
  | 'exfoliating-acids'
  | 'sebum-pore'
  | 'repair-actives';

export type CompatibilityRating = 'recommended' | 'caution' | 'avoid';
export type ZoneAffinityTag = 'tZone' | 'uZone' | 'underEye' | 'fullFace';

export type IngredientFitStatus =
  | 'strong_match'
  | 'good_with_pacing'
  | 'caution_layering'
  | 'not_ideal';

export interface IngredientFitResult {
  status: IngredientFitStatus;
  label: string;
  score: number;
  inCurrentRoutine: boolean;
  matchedSynergiesInRoutine: string[];
  routineConflictsFound: string[];
  sensitivityFlagsHit: string[];
  reasons: string[];
  cautionNotes: string[];
  layeringGuidance: string;
  missingDataNotes: string[];
  dataCompleteness: {
    hasProfile: boolean;
    hasSkinType: boolean;
    hasCurrentRoutine: boolean;
    hasScan: boolean;
    hasZoneData: boolean;
  };
  planPacingSummary: string | null;
}

export interface IngredientItem {
  _id: string;
  slug?: string;
  name: string;
  inciName?: string;
  koreanName?: string;
  category: string;
  role?: string;
  visualGroup?: IngredientVisualGroup;
  imageUrl?: string;
  imageAlt?: string;
  visualCaption?: string;
  aliases?: string[];
  benefits: string[];
  targetConcerns?: string[];
  zoneAffinity?: ZoneAffinityTag[];
  suitableFor: string[];
  cautions: string[];
  description: string;
  howToUse: string;
  pairWellWith: string[];
  avoidWith: string[];
  synergies?: string[];
  routineConflicts?: string[];
  activeGroups?: string[];
  skinTypeCompatibility?: {
    oily?: CompatibilityRating;
    dry?: CompatibilityRating;
    combination?: CompatibilityRating;
    sensitive?: CompatibilityRating;
    normal?: CompatibilityRating;
    sensitivityFlags?: string[];
  };
  suggestedTiming?: {
    period?: 'AM' | 'PM' | 'both';
    frequency?: string;
    pacingNote?: string;
    spfRequired?: boolean;
  };
  concentrationNote?: string;
  isFavorite: boolean;
  skinFit?: IngredientFitResult;
}

export interface IngredientContextSummary {
  hasProfile: boolean;
  skinType: string | null;
  hasCurrentRoutine: boolean;
  hasScan: boolean;
  weakestMetric: string | null;
  recentIrritation: boolean;
}

export type IngredientViewMode = 'all' | 'best_fit' | 'in_routine' | 'favorites';
export type IngredientSortMode = 'best_fit' | 'az' | 'category';

export interface IngredientFilterOptions {
  query?: string;
  category?: string;
  concern?: string;
  viewMode?: IngredientViewMode;
  sortMode?: IngredientSortMode;
}

export function getFitTone(status?: IngredientFitStatus): {
  bg: string;
  border: string;
  text: string;
  shortLabel: string;
} {
  switch (status) {
    case 'strong_match':
      return { bg: '#EDF4EA', border: '#8FA885', text: '#365031', shortLabel: 'Strong Match' };
    case 'good_with_pacing':
      return { bg: '#F4EFFA', border: '#C2B1D8', text: '#4B3E5E', shortLabel: 'Good w/ Pacing' };
    case 'caution_layering':
      return { bg: '#FDF3E8', border: '#D49A6A', text: '#7C4D25', shortLabel: 'Check Layering' };
    case 'not_ideal':
      return { bg: '#FBECEE', border: '#C46C72', text: '#8C353C', shortLabel: 'Not Ideal' };
    default:
      return { bg: '#F5EFEA', border: '#DFD2C7', text: '#6D5E60', shortLabel: 'Neutral' };
  }
}

export function getVisualGroupMeta(group?: IngredientVisualGroup): {
  bg: string;
  accent: string;
  label: string;
  glyph: 'droplet' | 'leaf' | 'sparkles' | 'flask' | 'breeze' | 'moon';
} {
  switch (group) {
    case 'hydrators':
      return { bg: '#F4F7FA', accent: '#6B8CA6', label: 'Hydration', glyph: 'droplet' };
    case 'brightening-antioxidant':
      return { bg: '#FBF4E8', accent: '#B88B4E', label: 'Brightening', glyph: 'sparkles' };
    case 'exfoliating-acids':
      return { bg: '#F3EEF9', accent: '#7D669C', label: 'Exfoliant', glyph: 'flask' };
    case 'sebum-pore':
      return { bg: '#EFF5EE', accent: '#5E7F5B', label: 'Pore Care', glyph: 'breeze' };
    case 'repair-actives':
      return { bg: '#F9EEF2', accent: '#A85D79', label: 'Renewal', glyph: 'moon' };
    case 'barrier-soothing':
    default:
      return { bg: '#F3F6F0', accent: '#6D8567', label: 'Barrier', glyph: 'leaf' };
  }
}

export function formatZoneLabel(zone: ZoneAffinityTag): string {
  switch (zone) {
    case 'tZone':
      return 'T-Zone';
    case 'uZone':
      return 'U-Zone';
    case 'underEye':
      return 'Under-Eye';
    case 'fullFace':
    default:
      return 'Full Face';
  }
}

export function formatTimingShort(period?: 'AM' | 'PM' | 'both'): string {
  if (period === 'AM') return 'AM';
  if (period === 'PM') return 'PM';
  return 'AM & PM';
}

export function formatMetricName(raw?: string | null): string | null {
  if (!raw) return null;
  const low = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (low.includes('barrier') || low.includes('redness')) return 'Barrier Redness';
  if (low.includes('hydration') || low.includes('sebum')) return 'Hydration-Sebum';
  if (low.includes('pore') || low.includes('texture')) return 'Pore & Texture';
  if (low.includes('tone') || low.includes('evenness')) return 'Tone Evenness';
  if (low.includes('luminos') || low.includes('radianc')) return 'Luminosity';
  return raw;
}

export function deriveCategories(items: IngredientItem[]): string[] {
  const unique = Array.from(new Set(items.map((i) => i.category).filter(Boolean))).sort();
  return ['All', ...unique];
}

export function deriveConcerns(items: IngredientItem[]): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const c of item.targetConcerns || []) {
      counts.set(c, (counts.get(c) || 0) + 1);
    }
  }
  const sorted = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label]) => label);
  return ['All', ...sorted];
}

const STATUS_RANK: Record<IngredientFitStatus, number> = {
  strong_match: 4,
  good_with_pacing: 3,
  caution_layering: 2,
  not_ideal: 1,
};

export function filterAndSortIngredients(
  items: IngredientItem[],
  options: IngredientFilterOptions
): IngredientItem[] {
  const q = (options.query || '').trim().toLowerCase();
  const category = options.category && options.category !== 'All' ? options.category : null;
  const concern = options.concern && options.concern !== 'All' ? options.concern : null;
  const viewMode = options.viewMode || 'all';
  const sortMode = options.sortMode || 'best_fit';

  const filtered = items.filter((ing) => {
    if (viewMode === 'favorites' && !ing.isFavorite) return false;
    if (viewMode === 'in_routine' && !ing.skinFit?.inCurrentRoutine) return false;
    if (
      viewMode === 'best_fit' &&
      ing.skinFit &&
      ing.skinFit.status !== 'strong_match' &&
      ing.skinFit.status !== 'good_with_pacing'
    ) {
      return false;
    }

    if (category && ing.category !== category) return false;
    if (concern && !(ing.targetConcerns || []).some((c) => c.toLowerCase() === concern.toLowerCase())) {
      return false;
    }

    if (q) {
      const hay = [
        ing.name,
        ing.inciName || '',
        ing.koreanName || '',
        ing.category,
        ing.role || '',
        ing.description,
        ...(ing.benefits || []),
        ...(ing.targetConcerns || []),
        ...(ing.aliases || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortMode === 'az') return a.name.localeCompare(b.name);
    if (sortMode === 'category') {
      const catCmp = a.category.localeCompare(b.category);
      return catCmp !== 0 ? catCmp : a.name.localeCompare(b.name);
    }
    // best_fit: rank status first, then score, then alphabetical
    const rankA = a.skinFit ? STATUS_RANK[a.skinFit.status] : 0;
    const rankB = b.skinFit ? STATUS_RANK[b.skinFit.status] : 0;
    if (rankB !== rankA) return rankB - rankA;
    const scoreA = a.skinFit?.score ?? 0;
    const scoreB = b.skinFit?.score ?? 0;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.name.localeCompare(b.name);
  });
}

export function appendIngredientToRoutineText(
  currentRoutine: string | undefined | null,
  ingredientName: string
): { nextValue: string; alreadyPresent: boolean } {
  const existing = (currentRoutine || '')
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const low = ingredientName.trim().toLowerCase();
  const alreadyPresent = existing.some((item) => item.toLowerCase() === low);
  if (alreadyPresent) {
    return { nextValue: existing.join(', '), alreadyPresent: true };
  }
  const nextList = [...existing, ingredientName.trim()].slice(0, 20);
  return { nextValue: nextList.join(', '), alreadyPresent: false };
}

export function resolveVisualGroupFallback(
  group?: IngredientVisualGroup,
  category?: string
): IngredientVisualGroup {
  if (group) return group;
  const low = (category || '').toLowerCase();
  if (low.includes('hydrat')) return 'hydrators';
  if (low.includes('bright') || low.includes('tone') || low.includes('antioxid')) {
    return 'brightening-antioxidant';
  }
  if (low.includes('exfoli') || low.includes('acid')) return 'exfoliating-acids';
  if (low.includes('sebum') || low.includes('pore') || low.includes('blemish')) {
    return 'sebum-pore';
  }
  if (low.includes('repair') || low.includes('renew') || low.includes('glow')) {
    return 'repair-actives';
  }
  return 'barrier-soothing';
}

