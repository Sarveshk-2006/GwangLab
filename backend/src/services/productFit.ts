import type { EvaluableProfile, EvaluableScan } from './ingredientFit';
import {
  extractActiveGroups,
  getSkinTypeRules,
  resolvePlanManagement,
  type ActiveGroup,
  type ResolvedPlanManagement,
} from './profileRules';

export type ProductFitStatus =
  | 'strong_match'
  | 'good_with_pacing'
  | 'caution_layering'
  | 'not_ideal';

export interface EvaluableProduct {
  _id?: string | { toString(): string };
  slug?: string;
  name: string;
  brand?: string;
  category: string;
  routineSlot?: 'AM' | 'PM' | 'both';
  keyIngredients: string[];
  keyIngredientSlugs?: string[];
  targetConcerns?: string[];
  concerns?: string[];
  zoneAffinity?: string[];
  skinTypes?: string[];
  skinTypeFit?: {
    oily?: 'recommended' | 'caution' | 'avoid';
    dry?: 'recommended' | 'caution' | 'avoid';
    combination?: 'recommended' | 'caution' | 'avoid';
    sensitive?: 'recommended' | 'caution' | 'avoid';
    normal?: 'recommended' | 'caution' | 'avoid';
    sensitivityFlags?: string[];
  };
  conflictsWith?: string[];
  activeGroups?: string[];
  synergies?: string[];
  pacingNotes?: string;
  spfRequired?: boolean;
  description?: string;
}

export interface ProductFitResult {
  status: ProductFitStatus;
  label: string;
  score: number; // 0..100 deterministic score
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

const STATUS_LABELS: Record<ProductFitStatus, string> = {
  strong_match: 'Strong Match',
  good_with_pacing: 'Good With Pacing',
  caution_layering: 'Caution / Check Layering',
  not_ideal: 'Not Ideal Right Now',
};

const SENSITIVITY_SYNONYMS: Record<string, string[]> = {
  retinoid: ['retinoid', 'retinol', 'retinal', 'retinaldehyde', 'tretinoin', 'adapalene'],
  retinol: ['retinoid', 'retinol', 'retinal', 'retinaldehyde', 'tretinoin', 'adapalene'],
  'vitamin c': ['vitamin c', 'ascorbic', 'l-ascorbic', 'ascorbyl', 'ethyl ascorbic'],
  ascorbic: ['vitamin c', 'ascorbic', 'l-ascorbic', 'ascorbyl'],
  aha: ['aha', 'glycolic', 'lactic', 'mandelic'],
  bha: ['bha', 'salicylic', 'betaine salicylate'],
  'aha/bha': ['aha', 'bha', 'aha/bha', 'glycolic', 'lactic', 'salicylic', 'mandelic'],
  fragrance: ['fragrance', 'parfum', 'perfume', 'scented'],
  'essential oil': ['essential oil', 'tea tree oil', 'tea tree', 'lavender oil', 'peppermint oil'],
  propolis: ['propolis', 'bee', 'honey', 'pollen'],
  bee: ['propolis', 'bee', 'honey', 'pollen'],
  'snail mucin': ['snail mucin', 'snail secretion', 'mollusk', 'dust mite'],
  niacinamide: ['niacinamide', 'vitamin b3', 'nicotinamide'],
  centella: ['centella', 'cica', 'madecassoside'],
  mugwort: ['mugwort', 'artemisia', 'asteraceae', 'ragweed'],
  ferment: ['ferment', 'galactomyces', 'yeast', 'probiotics'],
  heartleaf: ['heartleaf', 'houttuynia'],
};

const METRIC_LABELS: Record<string, string> = {
  luminosity: 'Luminosity',
  hydrationSebumBalance: 'Hydration-Sebum Balance',
  poreTexture: 'Pore & Texture',
  toneEvenness: 'Tone Evenness',
  barrierRedness: 'Barrier Redness',
};

const METRIC_CONCERNS: Record<string, string[]> = {
  luminosity: ['dullness', 'uneven tone', 'fine lines'],
  hydrationSebumBalance: ['dehydration', 'dryness', 'oiliness', 'tightness'],
  poreTexture: ['pores', 'texture', 'oiliness', 'blemishes'],
  toneEvenness: ['uneven tone', 'dullness'],
  barrierRedness: ['redness', 'barrier care', 'sensitivity'],
};

const SOOTHING_CATEGORIES = ['moisturizer', 'cleanser', 'toner', 'essence'];

function normalize(raw?: string | null): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/+\s-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function prettyGroup(g: string): string {
  return g.replace(/_/g, ' ');
}

function hasPositiveMention(text: string, term: string): boolean {
  const clean = term.trim();
  if (clean.length < 2) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `(?<!\\b(?:no|without|free\\s+of|avoid|skip)\\s{1,3})(?<![a-z0-9])${escaped}(?![a-z0-9])(?!\\s*[- ]?free\\b)`,
    'i'
  );
  return re.test(text);
}

function detectSkinTypeKey(
  rawSkinType?: string | null
): 'oily' | 'dry' | 'combination' | 'sensitive' | 'normal' | null {
  const low = normalize(rawSkinType);
  if (!low || low === 'not sure') return null;
  if (low.includes('sensitiv') || low.includes('reactive') || low.includes('compromised')) {
    return 'sensitive';
  }
  if (low.includes('comb')) return 'combination';
  if (low.includes('oily')) return 'oily';
  if (low.includes('dry') || low.includes('dehydrat')) return 'dry';
  if (low.includes('normal')) return 'normal';
  return null;
}

function normalizeMetricKey(raw?: string): string | null {
  if (!raw) return null;
  const low = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (low.includes('barrier') || low.includes('redness')) return 'barrierRedness';
  if (low.includes('hydration') || low.includes('sebum')) return 'hydrationSebumBalance';
  if (low.includes('pore') || low.includes('texture')) return 'poreTexture';
  if (low.includes('tone') || low.includes('evenness')) return 'toneEvenness';
  if (low.includes('luminos') || low.includes('radianc')) return 'luminosity';
  return null;
}

function expandSensitivity(raw: string): string[] {
  const clean = normalize(raw);
  if (!clean || clean === 'none') return [];
  const hits = new Set<string>([clean]);
  for (const [key, syns] of Object.entries(SENSITIVITY_SYNONYMS)) {
    if (clean === key || clean.includes(key) || key.includes(clean)) {
      for (const s of syns) hits.add(s);
    }
  }
  return Array.from(hits);
}

export function evaluateProductFit(
  product: EvaluableProduct,
  profile: EvaluableProfile | null | undefined,
  latestScan?: EvaluableScan | null,
  options?: { recentIrritation?: boolean }
): ProductFitResult {
  const hasProfile = Boolean(
    profile &&
      (profile.skinType ||
        (profile.concerns && profile.concerns.length > 0) ||
        (profile.sensitivities && profile.sensitivities.length > 0) ||
        profile.currentRoutine)
  );
  const skinTypeKey = detectSkinTypeKey(profile?.skinType);
  const hasSkinType = Boolean(skinTypeKey);
  const currentRoutineRaw = (profile?.currentRoutine || '').trim();
  const hasCurrentRoutine = currentRoutineRaw.length > 0;
  const hasScan = Boolean(latestScan && (latestScan.metrics || latestScan.weakestMetric));
  const hasZoneData = Boolean(latestScan?.zones && latestScan.zones.length > 0);

  const missingDataNotes: string[] = [];
  if (!hasProfile || !hasSkinType) {
    missingDataNotes.push(
      'Skin type and sensitivities are not saved yet — update your Profile for personalized safety checks.'
    );
  }
  if (!hasCurrentRoutine) {
    missingDataNotes.push(
      'Your current routine shelf is empty — add existing products to detect active conflicts or overlaps.'
    );
  }
  if (!hasScan) {
    missingDataNotes.push(
      'No skin scan on file yet — take a scan to match products to your T-zone, U-zone, and focus metrics.'
    );
  }

  const reasons: string[] = [];
  const cautionNotes: string[] = [];
  const routineConflictsFound: string[] = [];
  const sensitivityFlagsHit: string[] = [];
  const matchedSynergiesInRoutine: string[] = [];

  // Detect if product is already in user's currentRoutine
  const inCurrentRoutine = hasCurrentRoutine
    ? hasPositiveMention(currentRoutineRaw, product.name) ||
      (product.brand
        ? hasPositiveMention(currentRoutineRaw, `${product.brand} ${product.name}`)
        : false)
    : false;
  if (inCurrentRoutine) {
    reasons.push(`Already on your current routine shelf (${product.name}).`);
  }

  // Synergies in current routine
  if (hasCurrentRoutine && product.synergies) {
    for (const syn of product.synergies) {
      if (hasPositiveMention(currentRoutineRaw, syn)) {
        matchedSynergiesInRoutine.push(syn);
      }
    }
    if (matchedSynergiesInRoutine.length > 0) {
      reasons.push(
        `Layers smoothly with ${matchedSynergiesInRoutine.slice(0, 2).join(' & ')} already in your routine.`
      );
    }
  }

  let score = 60;
  let hardAvoid = false;
  let needsCautionLayering = false;
  let needsPacing = false;

  // 1. Check explicit sensitivities against flags, keyIngredients, and description
  const prodSensFlags = (product.skinTypeFit?.sensitivityFlags || []).map(normalize);
  const checkBlob = normalize(
    [product.name, ...(product.keyIngredients || []), product.description || ''].join(' ')
  );
  for (const userSens of profile?.sensitivities || []) {
    const expanded = expandSensitivity(userSens);
    const matched = expanded.some(
      (term) =>
        prodSensFlags.some((flag) => flag === term || flag.includes(term) || term.includes(flag)) ||
        hasPositiveMention(checkBlob, term)
    );
    if (matched) {
      sensitivityFlagsHit.push(userSens);
    }
  }
  if (sensitivityFlagsHit.length > 0) {
    hardAvoid = true;
    score -= 46;
    cautionNotes.push(
      `Matches your saved sensitivity preference: ${Array.from(new Set(sensitivityFlagsHit)).join(', ')}.`
    );
  }

  // 2. Skin-type fit check
  const skinRules = getSkinTypeRules(profile?.skinType);
  const prodActiveGroups = (product.activeGroups || []) as ActiveGroup[];
  if (skinTypeKey) {
    const rating = product.skinTypeFit?.[skinTypeKey];
    if (rating === 'avoid') {
      hardAvoid = true;
      score -= 36;
      cautionNotes.push(
        `Marked avoid for ${profile?.skinType} skin due to higher irritation or dryness risk.`
      );
    } else if (rating === 'caution') {
      needsPacing = true;
      score -= 8;
      cautionNotes.push(
        `Use with care on ${profile?.skinType} skin — patch-test first and adjust layer amount.`
      );
    } else if (rating === 'recommended') {
      score += 14;
      reasons.push(`Well suited for your ${profile?.skinType} skin profile.`);
    }

    const blockedOverlap = prodActiveGroups.filter((g) => skinRules.blocked.includes(g));
    if (blockedOverlap.length > 0) {
      hardAvoid = true;
      score -= 32;
      cautionNotes.push(
        `Conflicts with your ${profile?.skinType} safety rule (${blockedOverlap.map(prettyGroup).join(', ')} excluded).`
      );
    }
  }

  // 3. Active conflicts against currentRoutine
  const detectedCurrentActives = extractActiveGroups(currentRoutineRaw);
  if (detectedCurrentActives.length > 0) {
    for (const conflictGroup of product.conflictsWith || []) {
      if (detectedCurrentActives.includes(conflictGroup as ActiveGroup)) {
        routineConflictsFound.push(
          `Your current routine uses ${prettyGroup(conflictGroup)} — avoid layering with ${product.name} in the same step.`
        );
        needsCautionLayering = true;
        score -= 22;
      }
    }
    for (const group of prodActiveGroups) {
      if (
        (group === 'retinoid' || group === 'aha' || group === 'bha') &&
        detectedCurrentActives.includes(group) &&
        !inCurrentRoutine
      ) {
        routineConflictsFound.push(
          `Duplicate ${prettyGroup(group)} active: your current routine already includes one. Avoid stacking both on the same night.`
        );
        needsCautionLayering = true;
        score -= 18;
      }
    }
    cautionNotes.push(...routineConflictsFound);
  }

  // 4. Match saved concerns
  const targetConcerns = Array.from(
    new Set([...(product.targetConcerns || []), ...(product.concerns || [])])
  ).map(normalize);
  const userConcerns = (profile?.concerns || []).filter(Boolean);
  const matchedConcerns = userConcerns.filter((uc) => {
    const uLow = normalize(uc);
    return targetConcerns.some((tc) => tc.includes(uLow) || uLow.includes(tc));
  });
  if (matchedConcerns.length > 0) {
    score += Math.min(18, matchedConcerns.length * 9);
    reasons.push(`Targets your saved concern(s): ${matchedConcerns.slice(0, 3).join(', ')}.`);
  }

  // 5. Latest scan metrics & zone affinity
  const isPotentActive = prodActiveGroups.some(
    (g) => g === 'retinoid' || g === 'aha' || g === 'bha' || g === 'vitamin_c' || g === 'benzoyl_peroxide'
  );
  const isSoothing =
    !isPotentActive &&
    (SOOTHING_CATEGORIES.includes(normalize(product.category)) ||
      (product.keyIngredients || []).some((k) =>
        ['centella', 'ceramide', 'panthenol', 'mugwort', 'heartleaf', 'beta-glucan'].some((s) =>
          k.toLowerCase().includes(s)
        )
      ));

  if (hasScan && latestScan) {
    const weakKey = normalizeMetricKey(latestScan.weakestMetric);
    if (weakKey) {
      const metricConcerns = METRIC_CONCERNS[weakKey] || [];
      const matchesWeak = metricConcerns.some((c) => targetConcerns.some((tc) => tc.includes(c)));
      const scoreVal = latestScan.metrics?.[weakKey as keyof NonNullable<EvaluableScan['metrics']>];
      if (matchesWeak) {
        score += 14;
        const suffix = typeof scoreVal === 'number' ? ` (${Math.round(scoreVal)}/100)` : '';
        reasons.push(
          `Supports your latest scan focus: ${METRIC_LABELS[weakKey] || weakKey}${suffix}.`
        );
      }
    }

    const barrierScore = latestScan.metrics?.barrierRedness;
    if (typeof barrierScore === 'number' && barrierScore < 60) {
      if (isPotentActive) {
        needsCautionLayering = true;
        score -= 22;
        cautionNotes.push(
          `Latest scan shows lower barrier comfort (${Math.round(barrierScore)}/100) — pause strong actives until redness calms.`
        );
      } else if (isSoothing) {
        score += 10;
        reasons.push(
          `Extra supportive right now: latest scan barrier comfort is ${Math.round(barrierScore)}/100.`
        );
      }
    }

    const zones = latestScan.zones || [];
    const zoneAffinity = product.zoneAffinity || [];
    const tZone = zones.find((z) => z.zone === 'tZone');
    const uZone = zones.find((z) => z.zone === 'uZone');
    if (
      tZone &&
      zoneAffinity.includes('tZone') &&
      (tZone.levels?.oiliness === 'elevated' ||
        tZone.levels?.texture === 'elevated' ||
        (tZone.oilinessLevel ?? 0) >= 60)
    ) {
      score += 8;
      reasons.push(
        `Matches your T-zone scan findings (${tZone.levels?.oiliness === 'elevated' ? 'elevated oiliness' : 'pore/texture focus'}).`
      );
    }
    if (
      uZone &&
      zoneAffinity.includes('uZone') &&
      (uZone.levels?.redness === 'elevated' ||
        uZone.levels?.dehydration === 'elevated' ||
        (uZone.rednessLevel ?? 0) >= 58)
    ) {
      score += 8;
      reasons.push(
        `Matches your U-zone scan findings (${uZone.levels?.redness === 'elevated' ? 'elevated redness' : 'dehydration care'}).`
      );
    }
  }

  // 6. Recent check-in irritation
  if (options?.recentIrritation) {
    if (isPotentActive) {
      hardAvoid = true;
      score -= 32;
      cautionNotes.push(
        'Recent check-in noted irritation/sensitivity — hold strong actives until skin feels steady.'
      );
    } else if (isSoothing) {
      score += 10;
      reasons.push(
        'Calming pick after your recent check-in noted sensitivity or dryness.'
      );
    }
  }

  // 7. Plan Management pacing integration
  let planPacingSummary: string | null = null;
  let resolvedPm: ResolvedPlanManagement | null = null;
  if (profile) {
    resolvedPm = resolvePlanManagement({
      planManagement: profile.planManagement,
      routineComplexity: profile.routineComplexity,
      skinType: profile.skinType,
    });
    if (isPotentActive || product.spfRequired) {
      if (resolvedPm.pacing === 'gentle') {
        needsPacing = true;
        planPacingSummary = `Gentle pacing (${resolvedPm.maxAmSteps} AM / ${resolvedPm.maxPmSteps} PM max steps): introduce slowly, 1–2x/week after patch-testing.`;
      } else {
        planPacingSummary = `${resolvedPm.pacing.charAt(0).toUpperCase() + resolvedPm.pacing.slice(1)} pacing (${resolvedPm.maxAmSteps} AM / ${resolvedPm.maxPmSteps} PM max steps): ${product.pacingNotes || resolvedPm.introductionCadence}`;
      }
    } else {
      planPacingSummary = `${resolvedPm.checkInLabel} (${resolvedPm.maxAmSteps} AM / ${resolvedPm.maxPmSteps} PM steps) — safe daily staple.`;
    }
  }

  if (isPotentActive && !hardAvoid && !needsCautionLayering) {
    needsPacing = true;
  }

  const boundedScore = Math.max(5, Math.min(100, Math.round(score)));

  let status: ProductFitStatus;
  if (hardAvoid) {
    status = 'not_ideal';
  } else if (needsCautionLayering) {
    status = 'caution_layering';
  } else if (needsPacing || (isPotentActive && hasProfile)) {
    status = 'good_with_pacing';
  } else if (boundedScore >= 72) {
    status = 'strong_match';
  } else {
    status = 'good_with_pacing';
  }

  if (!hasProfile && !hasScan) {
    status = 'good_with_pacing';
  }

  const slotLabel =
    product.routineSlot === 'AM'
      ? 'Morning (AM)'
      : product.routineSlot === 'PM'
      ? 'Evening (PM)'
      : 'AM & PM';
  const spfNote = product.spfRequired ? ' Always pair with SPF 50+ the next morning.' : '';
  const layeringGuidance =
    routineConflictsFound.length > 0
      ? `Separate into opposite AM/PM slots or alternate nights away from conflicting actives on your shelf.${spfNote}`
      : `${slotLabel}. ${product.pacingNotes || 'Patch-test before full-face layering.'}${spfNote}`;

  return {
    status,
    label: STATUS_LABELS[status],
    score: boundedScore,
    inCurrentRoutine,
    matchedSynergiesInRoutine: Array.from(new Set(matchedSynergiesInRoutine)),
    routineConflictsFound: Array.from(new Set(routineConflictsFound)),
    sensitivityFlagsHit: Array.from(new Set(sensitivityFlagsHit)),
    reasons: Array.from(new Set(reasons)),
    cautionNotes: Array.from(new Set(cautionNotes)),
    layeringGuidance,
    missingDataNotes,
    dataCompleteness: {
      hasProfile,
      hasSkinType,
      hasCurrentRoutine,
      hasScan,
      hasZoneData,
    },
    planPacingSummary,
  };
}

