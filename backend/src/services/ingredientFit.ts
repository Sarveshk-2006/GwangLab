import type {
  ActiveGroup,
  ResolvedPlanManagement,
} from './profileRules';
import {
  extractActiveGroups,
  getSkinTypeRules,
  resolvePlanManagement,
} from './profileRules';

export type IngredientFitStatus =
  | 'strong_match'
  | 'good_with_pacing'
  | 'caution_layering'
  | 'not_ideal';

export interface EvaluableIngredient {
  _id?: string | { toString(): string };
  slug?: string;
  name: string;
  inciName?: string;
  category: string;
  role?: string;
  aliases?: string[];
  benefits: string[];
  targetConcerns?: string[];
  zoneAffinity?: string[];
  suitableFor?: string[];
  cautions?: string[];
  pairWellWith?: string[];
  avoidWith?: string[];
  synergies?: string[];
  routineConflicts?: string[];
  activeGroups?: string[];
  skinTypeCompatibility?: {
    oily?: 'recommended' | 'caution' | 'avoid';
    dry?: 'recommended' | 'caution' | 'avoid';
    combination?: 'recommended' | 'caution' | 'avoid';
    sensitive?: 'recommended' | 'caution' | 'avoid';
    normal?: 'recommended' | 'caution' | 'avoid';
    sensitivityFlags?: string[];
  };
  suggestedTiming?: {
    period?: 'AM' | 'PM' | 'both';
    frequency?: string;
    pacingNote?: string;
    spfRequired?: boolean;
  };
}

export interface EvaluableProfile {
  skinType?: string;
  concerns?: string[];
  sensitivities?: string[];
  currentRoutine?: string;
  goals?: string[];
  routineComplexity?: string;
  planManagement?: {
    pacing?: 'gentle' | 'balanced' | 'progressive';
    checkInCadence?: 'daily' | 'every_other_day' | 'weekly';
    maxAmSteps?: number;
    maxPmSteps?: number;
  } | null;
}

export interface EvaluableScan {
  overallScore?: number;
  weakestMetric?: string;
  strongestMetric?: string;
  createdAt?: string | Date;
  metrics?: {
    luminosity?: number;
    hydrationSebumBalance?: number;
    poreTexture?: number;
    toneEvenness?: number;
    barrierRedness?: number;
  } | null;
  zones?: Array<{
    zone: string;
    oilinessLevel?: number;
    rednessLevel?: number;
    textureLevel?: number;
    hydrationLevel?: number;
    levels?: {
      oiliness?: 'low' | 'moderate' | 'elevated';
      redness?: 'low' | 'moderate' | 'elevated';
      texture?: 'low' | 'moderate' | 'elevated';
      dehydration?: 'low' | 'moderate' | 'elevated';
    };
  }> | null;
}

export interface IngredientFitResult {
  status: IngredientFitStatus;
  label: string;
  score: number; // 0..100 deterministic fit score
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

const STATUS_LABELS: Record<IngredientFitStatus, string> = {
  strong_match: 'Strong Match',
  good_with_pacing: 'Good With Pacing',
  caution_layering: 'Caution / Check Layering',
  not_ideal: 'Not Ideal Right Now',
};

const SENSITIVITY_SYNONYMS: Record<string, string[]> = {
  retinoid: ['retinoid', 'retinol', 'retinal', 'retinaldehyde', 'tretinoin', 'adapalene', 'vitamin a'],
  retinol: ['retinoid', 'retinol', 'retinal', 'retinaldehyde', 'tretinoin', 'adapalene'],
  'vitamin c': ['vitamin c', 'ascorbic', 'l-ascorbic', 'ascorbyl', 'ethyl ascorbic'],
  ascorbic: ['vitamin c', 'ascorbic', 'l-ascorbic', 'ascorbyl'],
  aha: ['aha', 'glycolic', 'lactic', 'mandelic'],
  bha: ['bha', 'salicylic', 'betaine salicylate'],
  'aha/bha': ['aha', 'bha', 'aha/bha', 'glycolic', 'lactic', 'salicylic', 'mandelic'],
  fragrance: ['fragrance', 'parfum', 'perfume', 'scented'],
  'essential oil': ['essential oil', 'tea tree oil', 'tea tree', 'lavender oil', 'peppermint oil'],
  propolis: ['propolis', 'bee', 'honey', 'pollen', 'royal jelly'],
  bee: ['propolis', 'bee', 'honey', 'pollen'],
  'snail mucin': ['snail mucin', 'snail secretion', 'mollusk', 'dust mite'],
  niacinamide: ['niacinamide', 'vitamin b3', 'nicotinamide'],
  centella: ['centella', 'cica', 'apiaceae', 'madecassoside'],
  mugwort: ['mugwort', 'artemisia', 'asteraceae', 'ragweed'],
  ferment: ['ferment', 'galactomyces', 'yeast', 'sake'],
  azelaic: ['azelaic'],
  pha: ['pha', 'gluconolactone', 'lactobionic'],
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

const SOOTHING_CATEGORIES = ['barrier soothing', 'hydrators'];

function normalize(raw?: string | null): string {
  return (raw || '').trim().toLowerCase().replace(/[^a-z0-9/+\s-]+/g, ' ').replace(/\s+/g, ' ');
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

export function evaluateIngredientFit(
  ingredient: EvaluableIngredient,
  profile: EvaluableProfile | null | undefined,
  latestScan?: EvaluableScan | null,
  options?: { recentIrritation?: boolean }
): IngredientFitResult {
  const hasProfile = Boolean(profile && (profile.skinType || (profile.concerns && profile.concerns.length > 0) || (profile.sensitivities && profile.sensitivities.length > 0) || profile.currentRoutine));
  const skinTypeKey = detectSkinTypeKey(profile?.skinType);
  const hasSkinType = Boolean(skinTypeKey);
  const currentRoutineRaw = (profile?.currentRoutine || '').trim();
  const hasCurrentRoutine = currentRoutineRaw.length > 0;
  const hasScan = Boolean(latestScan && (latestScan.metrics || latestScan.weakestMetric));
  const hasZoneData = Boolean(latestScan?.zones && latestScan.zones.length > 0);

  const missingDataNotes: string[] = [];
  if (!hasProfile || !hasSkinType) {
    missingDataNotes.push(
      'Skin type and sensitivities are not saved yet — complete your Profile for personalized safety checks.'
    );
  }
  if (!hasCurrentRoutine) {
    missingDataNotes.push(
      'Your current routine shelf is empty — add products you already use to detect active clashes or overlaps.'
    );
  }
  if (!hasScan) {
    missingDataNotes.push(
      'No skin scan on file yet — take a scan to match ingredients against your T-zone, U-zone, and focus metrics.'
    );
  }

  const reasons: string[] = [];
  const cautionNotes: string[] = [];
  const routineConflictsFound: string[] = [];
  const sensitivityFlagsHit: string[] = [];
  const matchedSynergiesInRoutine: string[] = [];

  const ingTerms = [
    ingredient.name,
    ingredient.inciName || '',
    ...(ingredient.aliases || []),
  ]
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  // Detect if user already has this ingredient in their currentRoutine
  const inCurrentRoutine = hasCurrentRoutine
    ? ingTerms.some((t) => hasPositiveMention(currentRoutineRaw, t))
    : false;
  if (inCurrentRoutine) {
    reasons.push(`Already in your current routine (${ingredient.name} detected on your shelf).`);
  }

  // Synergies present in currentRoutine
  const synergiesPool = Array.from(
    new Set([...(ingredient.synergies || []), ...(ingredient.pairWellWith || [])])
  );
  if (hasCurrentRoutine) {
    for (const syn of synergiesPool) {
      if (syn.toLowerCase() !== ingredient.name.toLowerCase() && hasPositiveMention(currentRoutineRaw, syn)) {
        matchedSynergiesInRoutine.push(syn);
      }
    }
    if (matchedSynergiesInRoutine.length > 0) {
      reasons.push(
        `Pairs well with ${matchedSynergiesInRoutine.slice(0, 2).join(' & ')} already in your current routine.`
      );
    }
  }

  let score = 60;
  let hardAvoid = false;
  let needsCautionLayering = false;
  let needsPacing = false;

  // 1. Check user sensitivities
  const ingSensFlags = (ingredient.skinTypeCompatibility?.sensitivityFlags || []).map(normalize);
  const ingSearchBlob = normalize(
    [ingredient.name, ingredient.inciName || '', ...(ingredient.aliases || [])].join(' ')
  );
  for (const userSens of profile?.sensitivities || []) {
    const expanded = expandSensitivity(userSens);
    const matched = expanded.some(
      (term) =>
        ingSensFlags.some((flag) => flag === term || flag.includes(term) || term.includes(flag)) ||
        hasPositiveMention(ingSearchBlob, term)
    );
    if (matched) {
      sensitivityFlagsHit.push(userSens);
    }
  }
  if (sensitivityFlagsHit.length > 0) {
    hardAvoid = true;
    score -= 48;
    cautionNotes.push(
      `Matches your saved sensitivity preference: ${Array.from(new Set(sensitivityFlagsHit)).join(', ')}.`
    );
  }

  // 2. Check skin type compatibility
  const skinRules = getSkinTypeRules(profile?.skinType);
  const ingActiveGroups = (ingredient.activeGroups || []) as ActiveGroup[];
  if (skinTypeKey) {
    const compat = ingredient.skinTypeCompatibility?.[skinTypeKey];
    if (compat === 'avoid') {
      hardAvoid = true;
      score -= 38;
      cautionNotes.push(
        `Marked avoid for ${profile?.skinType} skin due to higher dryness or irritation risk.`
      );
    } else if (compat === 'caution') {
      needsPacing = true;
      score -= 10;
      cautionNotes.push(
        `Use with care on ${profile?.skinType} skin — patch-test first and pace introduction slowly.`
      );
    } else if (compat === 'recommended') {
      score += 14;
      reasons.push(`Well suited for your ${profile?.skinType} skin profile.`);
    }

    // Also honour profileRules blocked groups
    const blockedOverlap = ingActiveGroups.filter((g) => skinRules.blocked.includes(g));
    if (blockedOverlap.length > 0) {
      hardAvoid = true;
      score -= 35;
      cautionNotes.push(
        `Conflicts with your ${profile?.skinType} safety rule (${blockedOverlap.map(prettyGroup).join(', ')} excluded).`
      );
    }
  }

  // 3. Check active conflicts against currentRoutine
  const detectedCurrentActives = extractActiveGroups(currentRoutineRaw);
  const ingConflicts = ingredient.routineConflicts || [];
  if (detectedCurrentActives.length > 0) {
    for (const conflictGroup of ingConflicts) {
      if (detectedCurrentActives.includes(conflictGroup as ActiveGroup)) {
        const msg = `Your current routine uses ${prettyGroup(conflictGroup)} — avoid layering with ${ingredient.name} in the same routine step.`;
        routineConflictsFound.push(msg);
        needsCautionLayering = true;
        score -= 24;
      }
    }
    // Duplicate potent active warning (e.g., already on retinoid and opening Retinol)
    for (const group of ingActiveGroups) {
      if (
        (group === 'retinoid' || group === 'aha' || group === 'bha') &&
        detectedCurrentActives.includes(group)
      ) {
        const msg = `Duplicate ${prettyGroup(group)} active: your current routine already includes one. Avoid stacking both on the same night.`;
        routineConflictsFound.push(msg);
        needsCautionLayering = true;
        score -= 18;
      }
    }
    cautionNotes.push(...routineConflictsFound);
  }

  // 4. Match user's saved concerns
  const targetConcernsLow = (ingredient.targetConcerns || []).map(normalize);
  const userConcerns = (profile?.concerns || []).filter(Boolean);
  const matchedConcerns = userConcerns.filter((uc) => {
    const uLow = normalize(uc);
    return targetConcernsLow.some((tc) => tc.includes(uLow) || uLow.includes(tc));
  });
  if (matchedConcerns.length > 0) {
    score += Math.min(18, matchedConcerns.length * 9);
    reasons.push(`Directly targets your saved concern(s): ${matchedConcerns.slice(0, 3).join(', ')}.`);
  }

  // 5. Latest scan metrics & zone affinity
  const isSoothing = SOOTHING_CATEGORIES.includes(normalize(ingredient.category));
  const isPotentActive = ingActiveGroups.some(
    (g) => g === 'retinoid' || g === 'aha' || g === 'bha' || g === 'vitamin_c' || g === 'benzoyl_peroxide'
  );

  if (hasScan && latestScan) {
    const weakKey = normalizeMetricKey(latestScan.weakestMetric);
    if (weakKey) {
      const metricConcerns = METRIC_CONCERNS[weakKey] || [];
      const matchesWeak = metricConcerns.some((c) => targetConcernsLow.some((tc) => tc.includes(c)));
      const scoreVal = latestScan.metrics?.[weakKey as keyof NonNullable<EvaluableScan['metrics']>];
      if (matchesWeak) {
        score += 14;
        const scoreSuffix = typeof scoreVal === 'number' ? ` (${Math.round(scoreVal)}/100)` : '';
        reasons.push(
          `Supports your latest scan focus: ${METRIC_LABELS[weakKey] || weakKey}${scoreSuffix}.`
        );
      }
    }

    // Lower barrier redness score cautions potent actives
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
          `Extra helpful right now: your latest scan shows lower barrier comfort (${Math.round(barrierScore)}/100).`
        );
      }
    }

    // Real zone-level affinity feedback
    const zones = latestScan.zones || [];
    const zoneAffinity = ingredient.zoneAffinity || [];
    const tZone = zones.find((z) => z.zone === 'tZone');
    const uZone = zones.find((z) => z.zone === 'uZone');
    const underEye = zones.find((z) => z.zone === 'underEye');

    if (
      tZone &&
      zoneAffinity.includes('tZone') &&
      (tZone.levels?.oiliness === 'elevated' ||
        tZone.levels?.texture === 'elevated' ||
        (tZone.oilinessLevel ?? 0) >= 60)
    ) {
      score += 8;
      reasons.push(
        `Matches your T-zone scan findings (${tZone.levels?.oiliness === 'elevated' ? 'elevated oiliness' : 'texture/pore attention'}).`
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
        `Matches your U-zone scan findings (${uZone.levels?.redness === 'elevated' ? 'elevated redness' : 'dehydration support'}).`
      );
    }

    if (
      underEye &&
      zoneAffinity.includes('underEye') &&
      (underEye.levels?.dehydration === 'elevated' || (underEye.hydrationLevel ?? 100) <= 55)
    ) {
      score += 6;
      reasons.push('Gentle enough to support your under-eye hydration zone.');
    }
  }

  // 6. Recent irritation check-in signal
  if (options?.recentIrritation) {
    if (isPotentActive) {
      hardAvoid = true;
      score -= 32;
      cautionNotes.push(
        'Your recent check-in noted irritation/sensitivity — pause strong actives until skin feels steady.'
      );
    } else if (isSoothing) {
      score += 10;
      reasons.push(
        'Helpful recovery match after your recent check-in noted skin sensitivity or dryness.'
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
    if (isPotentActive || ingredient.suggestedTiming?.spfRequired) {
      if (resolvedPm.pacing === 'gentle') {
        needsPacing = true;
        planPacingSummary = `Gentle plan pacing: ${resolvedPm.introductionCadence}`;
      } else {
        planPacingSummary = `${resolvedPm.pacing.charAt(0).toUpperCase() + resolvedPm.pacing.slice(1)} plan pacing: ${ingredient.suggestedTiming?.frequency || resolvedPm.introductionCadence}`;
      }
    } else {
      planPacingSummary = `${resolvedPm.checkInLabel} — safe for steady daily layering.`;
    }
  }

  if (isPotentActive && !hardAvoid && !needsCautionLayering) {
    needsPacing = true;
  }

  const boundedScore = Math.max(5, Math.min(100, Math.round(score)));

  let status: IngredientFitStatus;
  if (hardAvoid) {
    status = 'not_ideal';
  } else if (needsCautionLayering) {
    status = 'caution_layering';
  } else if (needsPacing || (isPotentActive && hasProfile)) {
    status = 'good_with_pacing';
  } else if (boundedScore >= 72 || (!hasProfile && !hasScan && !isPotentActive)) {
    status = 'strong_match';
  } else {
    status = 'good_with_pacing';
  }

  // If user has zero profile AND zero scan, avoid falsely claiming personalized "Strong Match"
  if (!hasProfile && !hasScan) {
    status = 'good_with_pacing';
  }

  // Build concise, real layering guidance
  const timingPeriod = ingredient.suggestedTiming?.period || 'both';
  const timingText =
    timingPeriod === 'AM'
      ? 'Morning (AM)'
      : timingPeriod === 'PM'
      ? 'Evening (PM)'
      : 'AM & PM';
  const spfReminder = ingredient.suggestedTiming?.spfRequired
    ? ' Always pair with SPF 50+ in the morning.'
    : '';
  const synergyHint =
    matchedSynergiesInRoutine.length > 0
      ? ` Layer alongside your ${matchedSynergiesInRoutine[0]}.`
      : ingredient.synergies && ingredient.synergies.length > 0
      ? ` Pairs well with ${ingredient.synergies.slice(0, 2).join(' and ')}.`
      : '';

  const layeringGuidance =
    routineConflictsFound.length > 0
      ? `Use in a separate routine (AM vs PM) or alternate nights from conflicting actives in your shelf.${spfReminder}`
      : `${timingText} · ${ingredient.suggestedTiming?.frequency || 'Daily'}. ${ingredient.suggestedTiming?.pacingNote || ''}${synergyHint}${spfReminder}`.trim();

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
