export interface MatchableProduct {
  name: string;
  brand?: string;
  category: string;
  keyIngredients: string[];
  skinTypes: string[];
  concerns: string[];
  description?: string;
}

export interface MatchableProfile {
  skinType?: string;
  concerns?: string[];
  sensitivities?: string[];
}

export interface MatchableScan {
  weakestMetric?: string;
}

export interface ProductMatchResult {
  matchScore: number; // 0..100 integer
  matchReasons: string[];
  sensitivityWarnings: string[];
}

const SENSITIVITY_SYNONYMS: Record<string, string[]> = {
  'vitamin c': ['vitamin c', 'ascorbic acid', 'l-ascorbic', 'ascorbyl', 'ethyl ascorbic'],
  ascorbic: ['vitamin c', 'ascorbic acid', 'l-ascorbic', 'ascorbyl'],
  retinoid: ['retinoid', 'retinol', 'retinal', 'retinaldehyde', 'tretinoin', 'adapalene'],
  retinol: ['retinoid', 'retinol', 'retinal', 'retinaldehyde', 'tretinoin', 'adapalene'],
  fragrance: ['fragrance', 'parfum', 'perfume', 'scented'],
  parfum: ['fragrance', 'parfum', 'perfume', 'scented'],
  'essential oil': [
    'essential oil',
    'tea tree oil',
    'lavender oil',
    'peppermint oil',
    'eucalyptus oil',
  ],
  alcohol: ['alcohol denat', 'denatured alcohol', 'ethanol', 'sd alcohol', 'alcohol'],
  'aha/bha': ['aha', 'bha', 'salicylic acid', 'glycolic acid', 'lactic acid', 'mandelic acid'],
  aha: ['aha', 'glycolic acid', 'lactic acid', 'mandelic acid'],
  bha: ['bha', 'salicylic acid', 'betaine salicylate'],
  centella: ['centella', 'cica', 'madecassoside', 'asiaticoside', 'tiger grass'],
  'snail mucin': ['snail mucin', 'snail secretion', 'mucin'],
  niacinamide: ['niacinamide', 'vitamin b3', 'nicotinamide'],
  propolis: ['propolis', 'royal jelly'],
  mugwort: ['mugwort', 'artemisia'],
};

const WEAK_METRIC_HERO_INGREDIENTS: Array<{
  match: string[];
  label: string;
  heroes: string[];
}> = [
  {
    match: ['barrierredness', 'barrier redness', 'redness'],
    label: 'Barrier Redness focus',
    heroes: ['centella', 'ceramide', 'panthenol', 'mugwort'],
  },
  {
    match: ['toneevenness', 'tone evenness', 'luminosity'],
    label: 'Tone & radiance focus',
    heroes: ['niacinamide', 'rice', 'vitamin c', 'propolis'],
  },
  {
    match: ['hydrationsebumbalance', 'hydration', 'sebum'],
    label: 'Hydration-Sebum focus',
    heroes: ['green tea', 'hyaluronic', 'panthenol', 'snail mucin'],
  },
  {
    match: ['poretexture', 'pore texture', 'texture'],
    label: 'Pore & texture focus',
    heroes: ['niacinamide', 'green tea', 'snail mucin', 'bha'],
  },
];

function expandSensitivities(sensitivities: string[]): string[] {
  const expanded = new Set<string>();
  for (const raw of sensitivities) {
    const clean = raw.trim().toLowerCase();
    if (!clean || clean === 'none' || clean.length < 2) continue;
    expanded.add(clean);
    for (const [key, syns] of Object.entries(SENSITIVITY_SYNONYMS)) {
      if (clean === key || clean.includes(key)) {
        for (const s of syns) expanded.add(s);
      }
    }
  }
  return Array.from(expanded);
}

function hasTerm(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Word-boundary + negation guard (ignores e.g. "fragrance-free", "alcohol-free", "unscented")
  const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])(?!\\s*[- ]?free\\b)`, 'i');
  return re.test(text);
}

function normalizeConcern(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
}

/**
 * Pure deterministic cosmetic product matcher (zero randomness).
 */
export function scoreProductForUser(
  product: MatchableProduct,
  profile: MatchableProfile | null | undefined,
  latestScan?: MatchableScan | null
): ProductMatchResult {
  const matchReasons: string[] = [];
  const sensitivityWarnings: string[] = [];

  if (!profile && !latestScan?.weakestMetric) {
    return {
      matchScore: 50,
      matchReasons: [],
      sensitivityWarnings: [],
    };
  }

  let score = 50;

  // Skin type match
  const userSkinType = (profile?.skinType || '').trim().toLowerCase();
  if (userSkinType && userSkinType !== 'not sure') {
    const productTypes = product.skinTypes.map((t) => t.toLowerCase());
    if (productTypes.some((t) => t.includes(userSkinType) || t.includes('all skin'))) {
      score += 18;
      matchReasons.push(`Suited for ${profile?.skinType} skin`);
    }
  }

  // Concern overlap
  const userConcerns = (profile?.concerns || []).map(normalizeConcern).filter(Boolean);
  const productConcerns = product.concerns.map(normalizeConcern).filter(Boolean);
  const matchedConcerns = userConcerns.filter((uc) =>
    productConcerns.some((pc) => pc.includes(uc) || uc.includes(pc))
  );
  if (matchedConcerns.length > 0) {
    score += Math.min(20, matchedConcerns.length * 10);
    matchReasons.push(`Targets ${matchedConcerns.slice(0, 2).join(' & ')}`);
  }

  // Weakest scan metric hero ingredient match
  const weakKey = (latestScan?.weakestMetric || '').toLowerCase();
  if (weakKey) {
    const rule = WEAK_METRIC_HERO_INGREDIENTS.find((r) =>
      r.match.some((m) => weakKey.includes(m))
    );
    if (rule) {
      const ingText = product.keyIngredients.join(' ').toLowerCase();
      const matchedHero = rule.heroes.find((h) => ingText.includes(h));
      if (matchedHero) {
        score += 14;
        matchReasons.push(`Key ingredient supports your ${rule.label}`);
      }
    }
  }

  // Sensitivity conflict check (checks keyIngredients & description with negation guard)
  const blockedTerms = expandSensitivities(profile?.sensitivities || []);
  if (blockedTerms.length > 0) {
    const checkIngText = product.keyIngredients.join(' ');
    const checkFullText = [product.name, checkIngText, product.description || ''].join(' ');
    const flagged = new Set<string>();
    for (const term of blockedTerms) {
      if (hasTerm(checkIngText, term) || hasTerm(checkFullText, term)) {
        flagged.add(term);
      }
    }
    if (flagged.size > 0) {
      score -= 35;
      sensitivityWarnings.push(
        `Contains sensitivity match: ${Array.from(flagged).slice(0, 2).join(', ')}`
      );
    }
  }

  return {
    matchScore: Math.max(5, Math.min(100, Math.round(score))),
    matchReasons: matchReasons.slice(0, 3),
    sensitivityWarnings,
  };
}

