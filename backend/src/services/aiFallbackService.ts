import { z } from 'zod';
import { UserSkincareContext } from './contextService';
import { evaluatePeriodRules, getSkinTypeRules, resolvePlanManagement } from './profileRules';

export const routineStepSchema = z.object({
  order: z.number().int().min(1).max(10),
  category: z.string().min(1).max(60),
  title: z.string().min(1).max(120),
  productSuggestion: z.string().max(150).optional(),
  keyIngredients: z.array(z.string().min(1)).min(1).max(6),
  instructions: z.string().min(5).max(400),
  explanation: z.string().min(5).max(400),
});

export const generatedRoutinesSchema = z.object({
  am: z.object({
    name: z.string().min(1).max(120),
    rationale: z.string().min(10).max(600),
    steps: z.array(routineStepSchema).min(3).max(7),
  }),
  pm: z.object({
    name: z.string().min(1).max(120),
    rationale: z.string().min(10).max(600),
    steps: z.array(routineStepSchema).min(3).max(7),
  }),
});

export type GeneratedRoutinesOutput = z.infer<typeof generatedRoutinesSchema>;

export const COSMETIC_DISCLAIMER =
  'GwangLab provides cosmetic skincare education and image-based indicators only — not medical advice or a clinical diagnosis. Consult a qualified dermatologist for persistent or concerning symptoms.';

export interface FallbackIngredientRecord {
  name: string;
  koreanName?: string;
  category?: string;
  benefits?: string[];
  suitableFor?: string[];
  cautions?: string[];
  description?: string;
  howToUse?: string;
  pairWellWith?: string[];
  avoidWith?: string[];
}

// Common K-beauty ingredient synonym groups for strict sensitivity filtering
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
    'citrus oil',
  ],
  alcohol: ['alcohol denat', 'denatured alcohol', 'ethanol', 'sd alcohol', 'isopropyl alcohol', 'alcohol'],
  'aha/bha': ['aha', 'bha', 'salicylic acid', 'glycolic acid', 'lactic acid', 'mandelic acid'],
  aha: ['aha', 'glycolic acid', 'lactic acid', 'mandelic acid'],
  bha: ['bha', 'salicylic acid', 'betaine salicylate'],
  centella: ['centella', 'cica', 'madecassoside', 'asiaticoside', 'tiger grass'],
  'centella asiatica': ['centella', 'cica', 'madecassoside', 'asiaticoside', 'tiger grass'],
  'snail mucin': ['snail mucin', 'snail secretion', 'mucin'],
  niacinamide: ['niacinamide', 'vitamin b3', 'nicotinamide'],
  propolis: ['propolis', 'royal jelly'],
  mugwort: ['mugwort', 'artemisia'],
};

const MEDICAL_INTENT_RE =
  /\b(diagnos\w*|prescri\w*|infect\w*|melanoma|mole|bleed\w*|ooz\w*|pus|eczema|psoriasis|rosacea|shingles|fungal|ringworm|isotretinoin|accutane|tretinoin\s+dos\w*|antibiotic\w*|steroid\w*|cystic|allergic\s+reaction|anaphylax\w*|sudden\s+swelling|spreading\s+rash|persistent\s+lesion\w*)\b/i;

export function expandSensitivityTerms(sensitivities: string[]): string[] {
  const expanded = new Set<string>();
  for (const raw of sensitivities) {
    const clean = raw.trim().toLowerCase();
    if (!clean || clean === 'none' || clean.length < 2) continue;
    expanded.add(clean);
    for (const [key, synonyms] of Object.entries(SENSITIVITY_SYNONYMS)) {
      if (clean === key || clean.includes(key)) {
        for (const syn of synonyms) expanded.add(syn);
      }
    }
  }
  return Array.from(expanded);
}

function hasSensitivityTerm(haystack: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Match whole term boundaries (avoiding e.g. "unscented" matching "scented" or "alcohol-free" matching "alcohol")
  const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])(?!\\s*[- ]?free\\b)`, 'i');
  return re.test(haystack);
}

export function findSensitivityConflict(
  routines: GeneratedRoutinesOutput,
  sensitivities: string[]
): string | null {
  const terms = expandSensitivityTerms(sensitivities);
  if (terms.length === 0) return null;

  for (const period of ['am', 'pm'] as const) {
    for (const step of routines[period].steps) {
      const haystack = [
        step.title,
        step.productSuggestion || '',
        step.instructions,
        step.explanation,
        ...step.keyIngredients,
      ].join(' ');

      for (const term of terms) {
        if (hasSensitivityTerm(haystack, term)) {
          return `${period.toUpperCase()} step "${step.title}" mentions "${term}"`;
        }
      }
    }
  }
  return null;
}

export function isMedicalIntentQuery(message: string): boolean {
  return MEDICAL_INTENT_RE.test(message);
}

function isIngredientSafe(ingredient: string, blockedTerms: string[]): boolean {
  return !blockedTerms.some((term) => hasSensitivityTerm(ingredient, term));
}

function pickSafeIngredients(
  preferred: string[],
  blockedTerms: string[],
  fallbackPool: string[] = ['Glycerin', 'Ceramides', 'Panthenol', 'Squalane', 'Beta-Glucan']
): string[] {
  const safe = preferred.filter((item) => isIngredientSafe(item, blockedTerms));
  if (safe.length > 0) return safe.slice(0, 3);
  const safeFallback = fallbackPool.filter((item) => isIngredientSafe(item, blockedTerms));
  return safeFallback.length > 0 ? [safeFallback[0]] : ['Water-based Humectants'];
}

function heroIngredientsForContext(ctx: UserSkincareContext): {
  label: string;
  amSerum: string[];
  pmTreatment: string[];
} {
  const focus = [
    ctx.latestScan?.weakestMetric || '',
    ...(ctx.profile?.concerns || []),
  ]
    .join(' ')
    .toLowerCase();

  if (focus.includes('red') || focus.includes('barrier') || focus.includes('sensitiv')) {
    return {
      label: 'calm barrier support',
      amSerum: ['Centella Asiatica', 'Panthenol'],
      pmTreatment: ['Ceramides', 'Panthenol', 'Centella Asiatica'],
    };
  }
  if (focus.includes('tone') || focus.includes('dull') || focus.includes('lumin')) {
    return {
      label: 'gentle brightening and tone balance',
      amSerum: ['Niacinamide', 'Rice Extract'],
      pmTreatment: ['Niacinamide', 'Panthenol'],
    };
  }
  if (focus.includes('pore') || focus.includes('sebum') || focus.includes('oil') || focus.includes('texture')) {
    return {
      label: 'gentle oil-hydration balance',
      amSerum: ['Green Tea', 'Niacinamide'],
      pmTreatment: ['Green Tea', 'Hyaluronic Acid'],
    };
  }
  return {
    label: 'layered hydration and barrier comfort',
    amSerum: ['Hyaluronic Acid', 'Panthenol'],
    pmTreatment: ['Snail Mucin', 'Ceramides'],
  };
}

/**
 * Deterministic, sensitivity-safe AM/PM routine fallback (zero randomness, zero invented scores).
 */
export function buildFallbackRoutines(ctx: UserSkincareContext): GeneratedRoutinesOutput {
  const blocked = expandSensitivityTerms(ctx.profile?.sensitivities || []);
  const plan =
    ctx.profile?.planManagement ||
    resolvePlanManagement({
      routineComplexity: ctx.profile?.routineComplexity,
      skinType: ctx.profile?.skinType,
    });
  const skinRules = getSkinTypeRules(ctx.profile?.skinType);
  const amCount = plan.maxAmSteps;
  const pmCount = plan.maxPmSteps;
  const hero = heroIngredientsForContext(ctx);
  const budgetNote = ctx.profile?.budget ? ` Aligned with a ${ctx.profile.budget} preference.` : '';
  const skinNote = skinRules.notes[0] ? ` ${skinRules.notes[0]}` : '';
  const conf = ctx.latestScan?.confidence;
  const confCaveat =
    conf && (conf.level === 'medium' || conf.level === 'low')
      ? ` Capture confidence was ${conf.level} (${conf.score}/100), so consider retaking a straight-on well-lit scan.`
      : '';

  const baseRationale = `Rule-based K-beauty guide focusing on ${hero.label} (${plan.pacing} pacing; ${plan.checkInLabel}).${budgetNote}${skinNote}${confCaveat}`;

  const amPool = [
    {
      category: 'Cleanser',
      title: 'Low-pH Gentle Gel Cleanser',
      productSuggestion: 'Gentle foaming or gel cleanser (unscented)',
      keyIngredients: pickSafeIngredients(['Glycerin', 'Green Tea'], blocked),
      instructions: 'Massage onto damp skin with lukewarm water for 30 seconds and rinse gently.',
      explanation: 'Refreshes the skin surface without stripping natural barrier lipids.',
    },
    {
      category: 'Toner',
      title: 'Hydrating Comfort Toner',
      productSuggestion: 'Lightweight watery hydrating toner',
      keyIngredients: pickSafeIngredients(['Hyaluronic Acid', 'Panthenol'], blocked),
      instructions: 'Pat a few drops onto slightly damp skin immediately after cleansing.',
      explanation: 'Prepares the skin for better moisture layering.',
    },
    {
      category: 'Essence',
      title: 'Soothing Moisture Essence',
      productSuggestion: 'Lightweight balancing K-beauty essence',
      keyIngredients: pickSafeIngredients(['Beta-Glucan', 'Panthenol'], blocked),
      instructions: 'Press gently into cheeks and T-zone with warm palms.',
      explanation: 'Supports bouncy cosmetic radiance across dry and shiny zones.',
    },
    {
      category: 'Serum',
      title: 'Targeted Balancing Serum',
      productSuggestion: 'Gentle daily water-based serum',
      keyIngredients: pickSafeIngredients(hero.amSerum, blocked),
      instructions: 'Apply 2 to 3 drops evenly across face and neck before moisturizer.',
      explanation: `Supports ${hero.label} while avoiding listed sensitivities.`,
    },
    {
      category: 'Moisturizer',
      title: 'Lightweight Barrier Cream',
      productSuggestion: 'Gel-cream or lotion moisturizer',
      keyIngredients: pickSafeIngredients(['Ceramides', 'Squalane'], blocked),
      instructions: 'Smooth a thin layer over face, adding a bit extra on drier cheeks.',
      explanation: 'Seals in hydration without heavy buildup.',
    },
  ];

  const sunscreenStep = {
    category: 'Sunscreen',
    title: 'Daily Broad-Spectrum SPF 50+ PA++++',
    productSuggestion: 'Lightweight hydrating daily sunscreen',
    keyIngredients: pickSafeIngredients(['UV Filters', 'Hyaluronic Acid'], blocked),
    instructions: 'Apply two finger-lengths as your final AM step 15 minutes before sun exposure.',
    explanation: 'Essential daily protection to preserve even-looking tone and barrier comfort.',
  };

  let amSelected: typeof amPool = [];
  if (amCount <= 3) {
    amSelected = [amPool[0], amPool[4], sunscreenStep];
  } else if (amCount === 4) {
    amSelected = [amPool[0], amPool[3], amPool[4], sunscreenStep];
  } else if (amCount === 5) {
    amSelected = [amPool[0], amPool[1], amPool[3], amPool[4], sunscreenStep];
  } else {
    amSelected = [...amPool.slice(0, 5), sunscreenStep];
  }

  const pmPool = [
    {
      category: 'Cleanser',
      title: 'Gentle Evening Cleanser',
      productSuggestion: 'Mild non-stripping cream or gel cleanser',
      keyIngredients: pickSafeIngredients(['Glycerin', 'Ceramides'], blocked),
      instructions: 'Cleanse softly for 45 seconds to lift sunscreen and daily buildup, then pat dry.',
      explanation: 'Leaves skin clean without tightness before overnight care.',
    },
    {
      category: 'Toner',
      title: 'Calming Hydrating Toner',
      productSuggestion: 'Alcohol-free soothing toner',
      keyIngredients: pickSafeIngredients(['Panthenol', 'Beta-Glucan'], blocked),
      instructions: 'Layer 1 to 2 light palms of toner onto clean damp skin.',
      explanation: 'Replenishes surface comfort after evening cleansing.',
    },
    {
      category: 'Essence',
      title: 'Plumping Overnight Essence',
      productSuggestion: 'Hydrating cushion essence',
      keyIngredients: pickSafeIngredients(['Hyaluronic Acid', 'Glycerin'], blocked),
      instructions: 'Press evenly into skin focusing on drier areas.',
      explanation: 'Adds lightweight humectant hydration before richer steps.',
    },
    {
      category: 'Serum',
      title: 'Evening Repair Ampoule',
      productSuggestion: 'Soothing barrier ampoule',
      keyIngredients: pickSafeIngredients(hero.pmTreatment, blocked),
      instructions: 'Apply 2 to 3 drops onto damp skin and allow to absorb.',
      explanation: `Targets ${hero.label} gently during overnight rest.`,
    },
    {
      category: 'Moisturizer',
      title: 'Barrier Support Cream',
      productSuggestion: 'Ceramide-rich night moisturizer',
      keyIngredients: pickSafeIngredients(['Ceramides', 'Squalane', 'Panthenol'], blocked),
      instructions: 'Smooth generously across face and jawline as a protective seal.',
      explanation: 'Helps lock in moisture and calm the visible skin barrier overnight.',
    },
    {
      category: 'Sleeping Mask',
      title: 'Optional Occlusive Moisture Seal',
      productSuggestion: 'Lightweight sleeping pack for dry areas',
      keyIngredients: pickSafeIngredients(['Squalane', 'Glycerin'], blocked),
      instructions: 'Pat a pea-sized layer over cheeks or flaky patches if needed.',
      explanation: 'Adds extra overnight cushioning for dry or combination U-zones.',
    },
  ];

  const pmSelected =
    pmCount <= 3
      ? [pmPool[0], pmPool[3], pmPool[4]]
      : pmCount === 4
      ? [pmPool[0], pmPool[1], pmPool[3], pmPool[4]]
      : pmCount === 5
      ? pmPool.slice(0, 5)
      : pmPool.slice(0, 6);

  const built = generatedRoutinesSchema.parse({
    am: {
      name: 'Morning Protect Routine',
      rationale: baseRationale.slice(0, 580),
      steps: amSelected.map((s, idx) => ({ ...s, order: idx + 1 })),
    },
    pm: {
      name: 'Evening Repair Routine',
      rationale: `Overnight comfort and ${hero.label} — ${plan.introductionCadence}${confCaveat}`.slice(
        0,
        580
      ),
      steps: pmSelected.map((s, idx) => ({ ...s, order: idx + 1 })),
    },
  });

  // Safety guarantee: verify generated fallback never introduces active clashes or skin-type blocks
  const amCheck = evaluatePeriodRules('AM', built.am.steps, {
    skinType: ctx.profile?.skinType,
    currentRoutine: ctx.profile?.currentRoutine,
  });
  const pmCheck = evaluatePeriodRules('PM', built.pm.steps, {
    skinType: ctx.profile?.skinType,
    currentRoutine: ctx.profile?.currentRoutine,
  });
  if (amCheck.blockingConflicts.length > 0 || pmCheck.blockingConflicts.length > 0) {
    throw new Error('Fallback routine violated safety rules');
  }

  return built;
}

/**
 * Deterministic chat fallback — redirects medical queries and grounds answers strictly in real context.
 */
export function buildFallbackChatReply(userMessage: string, ctx: UserSkincareContext): string {
  const low = userMessage.toLowerCase();

  if (isMedicalIntentQuery(userMessage)) {
    return (
      'I can only share general cosmetic skincare education and cannot diagnose medical conditions, assess concerning symptoms, or recommend prescriptions. ' +
      'If you are noticing pain, bleeding, spreading rash, sudden swelling, cystic bumps, or persistent lesions, please consult a qualified dermatologist or healthcare professional.\n\n' +
      `_${COSMETIC_DISCLAIMER}_`
    );
  }

  const lines: string[] = [];
  const scan = ctx.latestScan;

  if (low.includes('score') || low.includes('scan') || low.includes('metric') || low.includes('zone') || low.includes('t-zone') || low.includes('u-zone')) {
    if (!scan) {
      lines.push(
        "You don't have a saved skin scan yet. Take your first bare-face scan in even natural lighting so I can summarize your real Glass Skin metrics and T-zone/U-zone balance."
      );
    } else {
      lines.push(
        `Based on your latest scan (${scan.scanDate}), your overall Glass Skin score is **${scan.overallScore}/100** (strongest: **${scan.strongestMetric}**, focus: **${scan.weakestMetric}**).`
      );
      if (scan.metrics) {
        lines.push(
          `Metrics: Luminosity ${scan.metrics.luminosity}, Hydration & Sebum ${scan.metrics.hydrationSebumBalance}, Pore Texture ${scan.metrics.poreTexture}, Tone Evenness ${scan.metrics.toneEvenness}, Barrier Redness ${scan.metrics.barrierRedness}.`
        );
      }
      if (scan.tZone && scan.uZone) {
        lines.push(
          `Zone balance: T-zone Hydration/Sebum **${scan.tZone.hydrationSebumBalance}** vs. U-zone **${scan.uZone.hydrationSebumBalance}**.`
        );
      }
      if (scan.confidence && scan.confidence.level !== 'high') {
        lines.push(
          `Note: capture confidence was **${scan.confidence.level} (${scan.confidence.score}/100)** — retaking straight-on in even light helps improve consistency.`
        );
      }
    }
  } else if (low.includes('routine') || low.includes('layer') || low.includes('order') || low.includes('toner') || low.includes('essence') || low.includes('serum')) {
    lines.push(
      'In Korean skincare, layer from **thinnest to thickest**: Cleanser → Toner → Essence → Serum → Moisturizer → Sunscreen (AM only).'
    );
    if (ctx.routines && ctx.routines.length > 0) {
      for (const r of ctx.routines) {
        lines.push(
          `**${r.period} (${r.name}):** ${r.steps.map((s) => `${s.order}. ${s.title}`).join(', ')}.`
        );
      }
    }
  } else if (low.includes('sensitiv') || low.includes('avoid')) {
    const sens = ctx.profile?.sensitivities || [];
    if (sens.length > 0) {
      lines.push(
        `Your profile lists these ingredients to avoid: **${sens.join(', ')}**. Always patch-test new products and double-check ingredient lists.`
      );
    } else {
      lines.push(
        'You have not listed any specific sensitivities yet. You can add them anytime in your Skin Profile so routines automatically exclude them.'
      );
    }
  } else {
    const hero = heroIngredientsForContext(ctx);
    const safeHeroes = pickSafeIngredients(
      [...hero.amSerum, ...hero.pmTreatment],
      expandSensitivityTerms(ctx.profile?.sensitivities || [])
    );
    lines.push(
      `The AI assistant is temporarily busy, so here is a quick guideline from your profile: focus on **${hero.label}** with gentle options like **${safeHeroes.join(', ')}**, and finish every AM routine with SPF 50+.`
    );
    if (scan) {
      lines.push(
        `Your latest scan (${scan.scanDate}) scored **${scan.overallScore}/100** with **${scan.weakestMetric}** as the primary focus area.`
      );
    }
  }

  lines.push(`_(Rule-based guidance while AI is temporarily unavailable. Cosmetic use only.)_`);
  return lines.join('\n\n');
}

/**
 * Grounded ingredient fallback built directly from real MongoDB Ingredient fields.
 */
export function buildFallbackIngredientExplanation(
  ingredient: FallbackIngredientRecord,
  ctx: UserSkincareContext
): string {
  const sensTerms = expandSensitivityTerms(ctx.profile?.sensitivities || []);
  const checkText = [ingredient.name, ingredient.koreanName || '', ingredient.category || ''].join(' ');
  const conflictTerm = sensTerms.find((term) => hasSensitivityTerm(checkText, term));

  const parts: string[] = [];
  parts.push(
    `**${ingredient.name}**${ingredient.koreanName ? ` (${ingredient.koreanName})` : ''}: ${
      ingredient.description || 'A widely used cosmetic K-beauty skincare ingredient.'
    }`
  );

  if (conflictTerm) {
    parts.push(
      `⚠️ **Sensitivity notice:** This ingredient overlaps with your listed sensitivity ("${conflictTerm}"). Consider skipping it or consulting a dermatologist before use.`
    );
  }
  if (ingredient.benefits && ingredient.benefits.length > 0) {
    parts.push(`Key cosmetic benefits: ${ingredient.benefits.slice(0, 3).join(', ')}.`);
  }
  if (ingredient.suitableFor && ingredient.suitableFor.length > 0) {
    parts.push(`Typically suited for: ${ingredient.suitableFor.join(', ')}.`);
  }
  if (ingredient.howToUse) {
    parts.push(`How to use: ${ingredient.howToUse}`);
  }
  if (ingredient.cautions && ingredient.cautions.length > 0) {
    parts.push(`Caution: ${ingredient.cautions[0]}`);
  }
  if (ctx.latestScan) {
    parts.push(
      `Your latest scan focus is ${ctx.latestScan.weakestMetric} (${ctx.latestScan.overallScore}/100 overall).`
    );
  }
  parts.push('_(Summary from GwangLab ingredient library while AI is temporarily unavailable. Cosmetic guidance only.)_');
  return parts.join('\n\n');
}
