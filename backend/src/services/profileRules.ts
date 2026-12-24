export type ActiveGroup =
  | 'retinoid'
  | 'aha'
  | 'bha'
  | 'benzoyl_peroxide'
  | 'vitamin_c'
  | 'azelaic_acid'
  | 'fragrance'
  | 'drying_alcohol';

export type PlanPacing = 'gentle' | 'balanced' | 'progressive';
export type CheckInCadence = 'daily' | 'every_other_day' | 'weekly';

export interface PlanManagementInput {
  pacing?: PlanPacing;
  checkInCadence?: CheckInCadence;
  maxAmSteps?: number;
  maxPmSteps?: number;
}

export interface ResolvedPlanManagement {
  pacing: PlanPacing;
  checkInCadence: CheckInCadence;
  maxAmSteps: number;
  maxPmSteps: number;
  introductionCadence: string;
  checkInLabel: string;
}

export interface ProfileSnapshot {
  skinType?: string;
  concerns: string[];
  sensitivities: string[];
  goals: string[];
  budget?: string;
  routineComplexity?: string;
  currentRoutine?: string;
  detectedCurrentActives: ActiveGroup[];
  planManagement: ResolvedPlanManagement;
  capturedAt: string;
}

export interface RoutineStepLike {
  order?: number;
  category?: string;
  title: string;
  productSuggestion?: string;
  keyIngredients: string[];
  instructions: string;
  explanation?: string;
}

export interface RuleConflictResult {
  blockingConflicts: string[];
  warnings: string[];
  detectedCurrentActives: ActiveGroup[];
  skinTypeBlockedGroups: ActiveGroup[];
  skinTypeCautionGroups: ActiveGroup[];
}

const ACTIVE_PATTERNS: Record<ActiveGroup, string[]> = {
  retinoid: ['retinoid', 'retinol', 'retinal', 'retinaldehyde', 'tretinoin', 'adapalene', 'differin'],
  aha: ['aha', 'glycolic acid', 'glycolic', 'lactic acid', 'mandelic acid', 'mandelic'],
  bha: ['bha', 'salicylic acid', 'salicylic', 'betaine salicylate'],
  benzoyl_peroxide: ['benzoyl peroxide'],
  vitamin_c: ['vitamin c', 'ascorbic acid', 'l-ascorbic', 'ascorbyl', 'ethyl ascorbic'],
  azelaic_acid: ['azelaic acid', 'azelaic'],
  fragrance: [
    'fragrance',
    'parfum',
    'perfume',
    'scented',
    'essential oil',
    'tea tree oil',
    'lavender oil',
    'peppermint oil',
    'eucalyptus oil',
    'citrus oil',
  ],
  drying_alcohol: [
    'alcohol denat',
    'denatured alcohol',
    'sd alcohol',
    'isopropyl alcohol',
    'ethanol',
  ],
};

// Negation-aware regex: ignores "alcohol-free", "fragrance free", "no retinol", "without aha", "unscented"
function matchesTermPositive(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `(?<!\\b(?:no|without|free\\s+of|avoid|skip)\\s{1,3})(?<![a-z0-9])${escaped}(?![a-z0-9])(?!\\s*[- ]?free\\b)`,
    'i'
  );
  return re.test(text);
}

/**
 * Extracts active ingredient families mentioned positively in free text (e.g., `currentRoutine` or step copy).
 */
export function extractActiveGroups(text?: string | null): ActiveGroup[] {
  if (!text || !text.trim()) return [];
  const found: ActiveGroup[] = [];
  for (const [group, terms] of Object.entries(ACTIVE_PATTERNS) as Array<[ActiveGroup, string[]]>) {
    if (terms.some((term) => matchesTermPositive(text, term))) {
      found.push(group);
    }
  }
  return found;
}

/**
 * Derives skin-type irritant blocks and caution groups deterministically.
 */
export function getSkinTypeRules(skinType?: string | null): {
  blocked: ActiveGroup[];
  caution: ActiveGroup[];
  notes: string[];
} {
  const low = (skinType || '').trim().toLowerCase();
  if (low.includes('sensitiv') || low.includes('reactive') || low.includes('compromised')) {
    return {
      blocked: ['fragrance', 'drying_alcohol'],
      caution: ['retinoid', 'aha', 'bha', 'benzoyl_peroxide', 'vitamin_c'],
      notes: [
        'Sensitive skin profile: fragrance and drying alcohols are excluded; introduce any active gently (1–2x/week) after patch-testing.',
      ],
    };
  }
  if (low.includes('dry') || low.includes('dehydrat')) {
    return {
      blocked: ['drying_alcohol'],
      caution: ['aha', 'bha', 'benzoyl_peroxide'],
      notes: [
        'Dry skin profile: drying alcohols are excluded and exfoliating/drying actives are paced gently with barrier support.',
      ],
    };
  }
  if (low.includes('oily') || low.includes('combo') || low.includes('combination')) {
    return {
      blocked: [],
      caution: [],
      notes: ['Balanced oil-hydration layering prioritized to avoid stripping or heavy congestion.'],
    };
  }
  return { blocked: [], caution: [], notes: [] };
}

function defaultStepCountForComplexity(complexity?: string): number {
  const low = (complexity || '').toLowerCase();
  if (low.includes('minimal') || low.includes('simple') || low.includes('3')) return 3;
  if (low.includes('detailed') || low.includes('full') || low.includes('6')) return 6;
  return 4;
}

function clampStepCount(n: number | undefined, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.min(7, Math.max(3, Math.round(n)));
}

/**
 * Resolves explicit `planManagement` preferences with safe deterministic defaults from `skinType` and `routineComplexity`.
 */
export function resolvePlanManagement(input: {
  planManagement?: PlanManagementInput | null;
  routineComplexity?: string;
  skinType?: string;
}): ResolvedPlanManagement {
  const pm = input.planManagement || {};
  const skinLow = (input.skinType || '').toLowerCase();
  const baseSteps = defaultStepCountForComplexity(input.routineComplexity);

  const defaultPacing: PlanPacing =
    skinLow.includes('sensitiv') || skinLow.includes('dry') || skinLow.includes('compromised')
      ? 'gentle'
      : 'balanced';

  const pacing: PlanPacing = pm.pacing ?? defaultPacing;
  const checkInCadence: CheckInCadence =
    pm.checkInCadence ?? (baseSteps <= 3 ? 'every_other_day' : 'daily');

  const maxAmSteps = clampStepCount(pm.maxAmSteps, baseSteps);
  const maxPmSteps = clampStepCount(pm.maxPmSteps, baseSteps);

  const introductionCadence =
    pacing === 'gentle'
      ? 'Introduce one new step per week; patch-test first and start actives 1–2x/week.'
      : pacing === 'progressive'
      ? 'Introduce actives every other night as tolerated while monitoring comfort.'
      : 'Introduce new steps every 3–5 days and keep daily barrier hydration steady.';

  const checkInLabel =
    checkInCadence === 'weekly'
      ? 'Weekly progress check-in'
      : checkInCadence === 'every_other_day'
      ? 'Every-other-day routine check-in'
      : 'Daily AM/PM check-in';

  return {
    pacing,
    checkInCadence,
    maxAmSteps,
    maxPmSteps,
    introductionCadence,
    checkInLabel,
  };
}

/**
 * Builds an immutable, explainable profile snapshot to store alongside scans and routines.
 */
export function buildProfileSnapshot(
  profile: {
    skinType?: string;
    concerns?: string[];
    sensitivities?: string[];
    goals?: string[];
    budget?: string;
    routineComplexity?: string;
    currentRoutine?: string;
    planManagement?: PlanManagementInput | null;
  } | null | undefined,
  now: Date = new Date()
): ProfileSnapshot {
  const p = profile || {};
  const detectedCurrentActives = extractActiveGroups(p.currentRoutine);
  const planManagement = resolvePlanManagement({
    planManagement: p.planManagement,
    routineComplexity: p.routineComplexity,
    skinType: p.skinType,
  });

  return {
    skinType: p.skinType,
    concerns: Array.isArray(p.concerns) ? [...p.concerns] : [],
    sensitivities: Array.isArray(p.sensitivities) ? [...p.sensitivities] : [],
    goals: Array.isArray(p.goals) ? [...p.goals] : [],
    budget: p.budget,
    routineComplexity: p.routineComplexity,
    currentRoutine: p.currentRoutine,
    detectedCurrentActives,
    planManagement,
    capturedAt: now.toISOString(),
  };
}

// Pairwise active clashes that risk irritation/over-exfoliation when stacked in the same period
const ACTIVE_CLASH_PAIRS: Array<{ a: ActiveGroup; b: ActiveGroup; reason: string }> = [
  { a: 'retinoid', b: 'aha', reason: 'avoid stacking retinoids with AHA exfoliants in the same routine' },
  { a: 'retinoid', b: 'bha', reason: 'avoid stacking retinoids with BHA exfoliants in the same routine' },
  { a: 'retinoid', b: 'benzoyl_peroxide', reason: 'avoid combining retinoids directly with benzoyl peroxide' },
  { a: 'aha', b: 'vitamin_c', reason: 'avoid stacking low-pH AHA exfoliants with vitamin C in the same routine' },
  { a: 'bha', b: 'vitamin_c', reason: 'avoid stacking low-pH BHA exfoliants with vitamin C in the same routine' },
];

function stepActiveGroups(step: RoutineStepLike): ActiveGroup[] {
  const text = [
    step.title,
    step.productSuggestion || '',
    step.instructions,
    step.explanation || '',
    ...step.keyIngredients,
  ].join(' ');
  return extractActiveGroups(text);
}

function prettyGroup(g: ActiveGroup): string {
  return g.replace(/_/g, ' ');
}

/**
 * Evaluates a set of routine steps for ONE period (AM or PM) against:
 *  - `skinType` irritant blocks & caution groups
 *  - `currentRoutine` active clashes & duplicate retinoid stacking
 *  - intra-period active stacking clashes
 */
export function evaluatePeriodRules(
  period: 'AM' | 'PM',
  steps: RoutineStepLike[],
  context: {
    skinType?: string;
    currentRoutine?: string;
  }
): RuleConflictResult {
  const blockingConflicts: string[] = [];
  const warnings: string[] = [];

  const detectedCurrentActives = extractActiveGroups(context.currentRoutine);
  const skinRules = getSkinTypeRules(context.skinType);
  warnings.push(...skinRules.notes);

  const periodActives = new Set<ActiveGroup>();
  const cautionSeen = new Set<ActiveGroup>();

  for (const step of steps) {
    const groups = stepActiveGroups(step);
    for (const g of groups) {
      periodActives.add(g);

      // 1. Skin-type irritant block
      if (skinRules.blocked.includes(g)) {
        blockingConflicts.push(
          `${period} step "${step.title}" contains ${prettyGroup(g)}, which is blocked for ${context.skinType || 'sensitive'} skin.`
        );
      }

      // 2. Skin-type caution active
      if (skinRules.caution.includes(g) && !cautionSeen.has(g)) {
        cautionSeen.add(g);
        warnings.push(
          `${period}: ${prettyGroup(g)} is a higher-irritation active for ${context.skinType || 'your'} skin — introduce slowly and patch-test.`
        );
      }

      // 3. Duplicate retinoid stacking when currentRoutine already uses one
      if (g === 'retinoid' && detectedCurrentActives.includes('retinoid')) {
        blockingConflicts.push(
          `${period} step "${step.title}" adds a retinoid, but your currentRoutine already includes a retinoid.`
        );
      }
    }
  }

  // 4. Intra-period clashes AND clashes with user's existing currentRoutine actives
  for (const pair of ACTIVE_CLASH_PAIRS) {
    const hasAInPlan = periodActives.has(pair.a);
    const hasBInPlan = periodActives.has(pair.b);
    const hasAInCurrent = detectedCurrentActives.includes(pair.a);
    const hasBInCurrent = detectedCurrentActives.includes(pair.b);

    if (hasAInPlan && hasBInPlan) {
      blockingConflicts.push(`${period} routine stacks ${prettyGroup(pair.a)} + ${prettyGroup(pair.b)}: ${pair.reason}.`);
    } else if (hasAInPlan && hasBInCurrent) {
      blockingConflicts.push(
        `${period} routine introduces ${prettyGroup(pair.a)} while your currentRoutine already uses ${prettyGroup(pair.b)}: ${pair.reason}.`
      );
    } else if (hasBInPlan && hasAInCurrent) {
      blockingConflicts.push(
        `${period} routine introduces ${prettyGroup(pair.b)} while your currentRoutine already uses ${prettyGroup(pair.a)}: ${pair.reason}.`
      );
    }
  }

  if (detectedCurrentActives.length > 0) {
    warnings.push(
      `Active(s) detected in your current routine: ${detectedCurrentActives.map(prettyGroup).join(', ')}. New steps are filtered to avoid clashes.`
    );
  }

  return {
    blockingConflicts: Array.from(new Set(blockingConflicts)),
    warnings: Array.from(new Set(warnings)),
    detectedCurrentActives,
    skinTypeBlockedGroups: skinRules.blocked,
    skinTypeCautionGroups: skinRules.caution,
  };
}

