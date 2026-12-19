import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFallbackChatReply,
  buildFallbackIngredientExplanation,
  buildFallbackRoutines,
  findSensitivityConflict,
  generatedRoutinesSchema,
  isMedicalIntentQuery,
} from './aiFallbackService';
import { UserSkincareContext } from './contextService';

const baseCtx: UserSkincareContext = {
  profile: {
    skinType: 'combination',
    concerns: ['redness', 'dullness'],
    sensitivities: ['Vitamin C', 'Centella Asiatica', 'Fragrance', 'Alcohol'],
    goals: ['calm glass skin'],
    budget: 'budget-friendly',
    routineComplexity: 'balanced',
  },
  latestScan: {
    scanDate: '2026-04-15',
    algorithmVersion: 'kglow-mp478-lab-v2.0.0',
    overallScore: 83,
    strongestMetric: 'barrierRedness',
    weakestMetric: 'toneEvenness',
    confidence: {
      score: 79,
      level: 'medium',
      reasons: ['Mild head turn detected'],
    },
    metrics: {
      luminosity: 84,
      hydrationSebumBalance: 82,
      poreTexture: 88,
      toneEvenness: 65,
      barrierRedness: 95,
    },
    tZone: {
      zone: 'tZone',
      luminosity: 85,
      hydrationSebumBalance: 78,
      poreTexture: 86,
      toneEvenness: 66,
      barrierRedness: 94,
    },
    uZone: {
      zone: 'uZone',
      luminosity: 83,
      hydrationSebumBalance: 86,
      poreTexture: 90,
      toneEvenness: 64,
      barrierRedness: 96,
    },
  },
  routines: [
    {
      period: 'AM',
      name: 'Morning Protect',
      steps: [
        { order: 1, category: 'Cleanser', title: 'Gentle Gel Cleanser', keyIngredients: ['Glycerin'] },
      ],
    },
  ],
};

test('buildFallbackRoutines passes schema, adapts to routineComplexity, avoids sensitivities, and caveats medium confidence', () => {
  for (const [complexity, expectedSteps] of [
    ['minimal', 3],
    ['balanced', 4],
    ['detailed', 6],
  ] as const) {
    const ctx: UserSkincareContext = {
      ...baseCtx,
      profile: {
        ...baseCtx.profile!,
        routineComplexity: complexity,
      },
    };
    const routines = buildFallbackRoutines(ctx);
    assert.doesNotThrow(() => generatedRoutinesSchema.parse(routines));
    assert.equal(routines.am.steps.length, expectedSteps);
    assert.equal(routines.pm.steps.length, expectedSteps);
    assert.equal(routines.am.steps[routines.am.steps.length - 1].category, 'Sunscreen');

    // No listed sensitivities (including synonyms or negated wording false-positives)
    assert.equal(findSensitivityConflict(routines, ctx.profile!.sensitivities), null);

    // Budget note and medium confidence caveat included
    assert.ok(routines.am.rationale.includes('budget-friendly'));
    assert.ok(routines.am.rationale.toLowerCase().includes('medium'));
    assert.ok(routines.pm.rationale.toLowerCase().includes('medium'));
  }
});

test('buildFallbackRoutines is deterministic for identical inputs', () => {
  const first = buildFallbackRoutines(baseCtx);
  const second = buildFallbackRoutines(baseCtx);
  assert.deepEqual(first, second);
});

test('buildFallbackRoutines handles null profile and null latestScan cleanly', () => {
  const routines = buildFallbackRoutines({ profile: null, latestScan: null });
  assert.doesNotThrow(() => generatedRoutinesSchema.parse(routines));
  assert.equal(routines.am.steps.length, 4);
  assert.equal(routines.pm.steps.length, 4);
  assert.equal(routines.am.steps[routines.am.steps.length - 1].category, 'Sunscreen');
});

test('findSensitivityConflict detects synonym matches and ignores "-free"/"unscented" negations', () => {
  const routines = generatedRoutinesSchema.parse({
    am: {
      name: 'Morning Protect',
      rationale: 'Balanced daily care routine.',
      steps: [
        {
          order: 1,
          category: 'Cleanser',
          title: 'Unscented Alcohol-Free Cleanser',
          keyIngredients: ['Glycerin'],
          instructions: 'Rinse gently with lukewarm water.',
          explanation: 'Gentle daily cleanse without irritation.',
        },
        {
          order: 2,
          category: 'Serum',
          title: 'Brightening Drops',
          keyIngredients: ['L-Ascorbic Acid'],
          instructions: 'Apply two drops before moisturizer.',
          explanation: 'Supports cosmetic brightness.',
        },
        {
          order: 3,
          category: 'Sunscreen',
          title: 'SPF 50+ Fluid',
          keyIngredients: ['UV Filters'],
          instructions: 'Apply evenly every morning.',
          explanation: 'Protects skin from UV exposure.',
        },
      ],
    },
    pm: {
      name: 'Evening Repair',
      rationale: 'Overnight hydration support.',
      steps: [
        {
          order: 1,
          category: 'Cleanser',
          title: 'Mild Cream Cleanser',
          keyIngredients: ['Ceramides'],
          instructions: 'Massage gently and rinse.',
          explanation: 'Removes sunscreen softly.',
        },
        {
          order: 2,
          category: 'Treatment',
          title: 'Overnight Renewal',
          keyIngredients: ['Panthenol'],
          instructions: 'Smooth onto clean skin.',
          explanation: 'Calms dry areas overnight.',
        },
        {
          order: 3,
          category: 'Moisturizer',
          title: 'Barrier Seal Cream',
          keyIngredients: ['Squalane'],
          instructions: 'Apply a generous layer at night.',
          explanation: 'Locks in hydration.',
        },
      ],
    },
  });

  // Negated labels should NOT trigger false positives
  assert.equal(findSensitivityConflict(routines, ['Fragrance', 'Alcohol']), null);
  // Synonym match MUST trigger conflict
  const vitCConflict = findSensitivityConflict(routines, ['Vitamin C']);
  assert.ok(vitCConflict && vitCConflict.toLowerCase().includes('ascorbic'));
});

test('buildFallbackChatReply redirects medical queries and grounds score answers without inventing data', () => {
  assert.equal(isMedicalIntentQuery('Can you diagnose melanoma on my cheek?'), true);
  assert.equal(isMedicalIntentQuery('What is my eczema prescription dose?'), true);
  assert.equal(isMedicalIntentQuery('Should toner go before serum?'), false);

  const medReply = buildFallbackChatReply('Can you diagnose my spreading rash?', baseCtx);
  assert.ok(medReply.toLowerCase().includes('dermatologist'));
  assert.ok(medReply.toLowerCase().includes('cannot diagnose'));

  const scoreReply = buildFallbackChatReply('Explain my latest scan score and T-zone', baseCtx);
  assert.ok(scoreReply.includes('83/100'));
  assert.ok(scoreReply.includes('78'));
  assert.ok(scoreReply.includes('86'));
  assert.ok(scoreReply.toLowerCase().includes('medium'));

  const noScanReply = buildFallbackChatReply('What is my scan score?', {
    profile: null,
    latestScan: null,
  });
  assert.ok(noScanReply.toLowerCase().includes("don't have a saved skin scan"));
  assert.ok(!/\/100/.test(noScanReply));

  const layerReply = buildFallbackChatReply('What order should I layer my routine?', baseCtx);
  assert.ok(layerReply.toLowerCase().includes('thinnest to thickest'));
  assert.ok(layerReply.includes('Gentle Gel Cleanser'));
});

test('buildFallbackIngredientExplanation uses real record fields and flags sensitivity overlap', () => {
  const explanation = buildFallbackIngredientExplanation(
    {
      name: 'Ascorbic Acid',
      koreanName: '아스코르빅애씨드',
      category: 'Antioxidant',
      description: 'Water-soluble Vitamin C form used for cosmetic radiance.',
      benefits: ['Brightening', 'Antioxidant care'],
      suitableFor: ['dull', 'combination'],
      howToUse: 'Apply 2 drops in the AM before sunscreen.',
      cautions: ['Patch test on sensitive skin.'],
    },
    baseCtx
  );

  assert.ok(explanation.includes('Ascorbic Acid'));
  assert.ok(explanation.includes('Sensitivity notice'));
  assert.ok(explanation.includes('Brightening'));
  assert.ok(explanation.includes('Patch test'));
  assert.ok(explanation.includes('83/100'));
});

