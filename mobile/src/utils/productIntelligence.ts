import type {
  CompatibilityRating,
  IngredientFitStatus,
  ZoneAffinityTag,
} from './ingredientIntelligence';

export type ProductVisualGroup =
  | 'cleansers'
  | 'toners-essences'
  | 'serums-treatments'
  | 'moisturizers'
  | 'sunscreens';

export type ProductRoutineSlot = 'AM' | 'PM' | 'both';
export type ProductViewMode = 'all' | 'best_fit' | 'in_routine' | 'saved';
export type ProductSortMode = 'best_fit' | 'brand' | 'category';
export type ProductSlotFilter = 'ALL' | 'AM' | 'PM';

export interface ProductFitResult {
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

export interface ProductItem {
  _id: string;
  slug?: string;
  name: string;
  brand: string;
  category: string;
  routineSlot?: ProductRoutineSlot;
  visualGroup?: ProductVisualGroup;
  imageUrl?: string;
  imageAlt?: string;
  visualCaption?: string;
  keyIngredients: string[];
  keyIngredientSlugs?: string[];
  benefits?: string[];
  targetConcerns?: string[];
  zoneAffinity?: ZoneAffinityTag[];
  skinTypes: string[];
  skinTypeFit?: {
    oily?: CompatibilityRating;
    dry?: CompatibilityRating;
    combination?: CompatibilityRating;
    sensitive?: CompatibilityRating;
    normal?: CompatibilityRating;
    sensitivityFlags?: string[];
  };
  concerns: string[];
  conflictsWith?: string[];
  activeGroups?: string[];
  synergies?: string[];
  pacingNotes?: string;
  spfRequired?: boolean;
  description: string;
  howToUse: string;
  size?: string;
  price?: number;
  currency?: string;
  priceVerified: boolean;
  source: string;
  verificationDate: string;
  isWishlisted: boolean;
  skinFit?: ProductFitResult;
}

export interface ProductContextSummary {
  hasProfile: boolean;
  skinType: string | null;
  pacing: string | null;
  hasCurrentRoutine: boolean;
  hasScan: boolean;
  weakestMetric: string | null;
  recentIrritation: boolean;
}

export interface ProductFilterOptions {
  query?: string;
  category?: string;
  slot?: ProductSlotFilter;
  viewMode?: ProductViewMode;
  sortMode?: ProductSortMode;
}

export function getProductVisualMeta(group?: ProductVisualGroup): {
  bg: string;
  accent: string;
  label: string;
} {
  switch (group) {
    case 'cleansers':
      return { bg: '#F2F6F8', accent: '#6B8CA6', label: 'Cleanser' };
    case 'toners-essences':
      return { bg: '#F1F6F0', accent: '#5F8260', label: 'Toner & Essence' };
    case 'moisturizers':
      return { bg: '#FAF2EC', accent: '#A67A5B', label: 'Moisturizer' };
    case 'sunscreens':
      return { bg: '#FCF6E9', accent: '#B88B4E', label: 'SPF Protection' };
    case 'serums-treatments':
    default:
      return { bg: '#F8EEF2', accent: '#A85D79', label: 'Serum & Treatment' };
  }
}

export function resolveProductVisualFallback(
  group?: ProductVisualGroup,
  category?: string
): ProductVisualGroup {
  if (group) return group;
  const low = (category || '').toLowerCase();
  if (low.includes('cleans')) return 'cleansers';
  if (low.includes('toner') || low.includes('essence')) return 'toners-essences';
  if (low.includes('moistur') || low.includes('cream')) return 'moisturizers';
  if (low.includes('sunscreen') || low.includes('spf')) return 'sunscreens';
  return 'serums-treatments';
}

export function deriveProductCategories(items: ProductItem[]): string[] {
  const order = ['Cleanser', 'Toner', 'Essence', 'Serum / Ampoule', 'Moisturizer', 'Sunscreen'];
  const unique = Array.from(new Set(items.map((p) => p.category).filter(Boolean))).sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b);
  });
  return ['All', ...unique];
}

const STATUS_RANK: Record<IngredientFitStatus, number> = {
  strong_match: 4,
  good_with_pacing: 3,
  caution_layering: 2,
  not_ideal: 1,
};

export function filterAndSortProducts(
  items: ProductItem[],
  options: ProductFilterOptions
): ProductItem[] {
  const q = (options.query || '').trim().toLowerCase();
  const category = options.category && options.category !== 'All' ? options.category : null;
  const slot = options.slot || 'ALL';
  const viewMode = options.viewMode || 'all';
  const sortMode = options.sortMode || 'best_fit';

  const filtered = items.filter((p) => {
    if (viewMode === 'saved' && !p.isWishlisted) return false;
    if (viewMode === 'in_routine' && !p.skinFit?.inCurrentRoutine) return false;
    if (
      viewMode === 'best_fit' &&
      p.skinFit &&
      p.skinFit.status !== 'strong_match' &&
      p.skinFit.status !== 'good_with_pacing'
    ) {
      return false;
    }

    if (category && p.category !== category) return false;
    if (slot === 'AM' && p.routineSlot === 'PM') return false;
    if (slot === 'PM' && p.routineSlot === 'AM') return false;

    if (q) {
      const hay = [
        p.name,
        p.brand,
        p.category,
        p.description,
        ...(p.keyIngredients || []),
        ...(p.benefits || []),
        ...(p.targetConcerns || []),
        ...(p.concerns || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortMode === 'brand') {
      const bCmp = a.brand.localeCompare(b.brand);
      return bCmp !== 0 ? bCmp : a.name.localeCompare(b.name);
    }
    if (sortMode === 'category') {
      const cCmp = a.category.localeCompare(b.category);
      return cCmp !== 0 ? cCmp : a.brand.localeCompare(b.brand);
    }
    const rA = a.skinFit ? STATUS_RANK[a.skinFit.status] : 0;
    const rB = b.skinFit ? STATUS_RANK[b.skinFit.status] : 0;
    if (rB !== rA) return rB - rA;
    const sA = a.skinFit?.score ?? 0;
    const sB = b.skinFit?.score ?? 0;
    if (sB !== sA) return sB - sA;
    return a.name.localeCompare(b.name);
  });
}

export function appendProductToRoutineText(
  currentRoutine: string | undefined | null,
  productName: string
): { nextValue: string; alreadyPresent: boolean } {
  const existing = (currentRoutine || '')
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const low = productName.trim().toLowerCase();
  const alreadyPresent = existing.some((item) => item.toLowerCase() === low);
  if (alreadyPresent) {
    return { nextValue: existing.join(', '), alreadyPresent: true };
  }
  const nextList = [...existing, productName.trim()].slice(0, 20);
  return { nextValue: nextList.join(', '), alreadyPresent: false };
}

