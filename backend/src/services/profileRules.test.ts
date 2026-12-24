import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFallbackRoutines } from './aiFallbackService';
import {
  buildProfileSnapshot,
  evaluatePeriodRules,
  extractActiveGroups,
  resolvePlanManagement,
} from './profileRules';
import { generateStructuredRoutinesWithMeta } from './geminiService';
import { UserSkincareContext } from './contextService';

test('extractActiveGroups detects actives in currentRoutine while ignoring negations', () => {
  assert.deepEqual(
    extractActiveGroups('Fragrance-free cleanser, alcohol-free toner, no retinol, BHA 2% serum'),
    ['bha']
  );
  assert.deepEqual(
    extractActiveGroups('Gentle wash + Tretinoin 0.025% at night + Vitamin C in AM'),
    ['retinoid', 'vitamin_c']
  );
});

test('evaluatePeriodRules blocks clashes against currentRoutine actives and duplicate retinoids', () => {
  const res = evaluatePeriodRules(
    'PM',
    [
      {
        title: 'AHA Exfoliating Toner',
        keyIngredients: ['Glycolic Acid 5%'],
        instructions: 'Sweep over dry skin.',
      },
      {
        title: 'Retinol Night Serum',
        keyIngredients: ['Retinol 0.3%'],
        instructions: 'Apply 2 drops.',
      },
    ],
    {
      skinType: 'Combination',
      currentRoutine: 'Tretinoin 0.025% cream 3 nights/week',
    }
  );

  assert.ok(res.detectedCurrentActives.includes('retinoid'));
  assert.ok(res.blockingConflicts.some((c) => c.includes('already includes a retinoid')));
  assert.ok(res.blockingConflicts.some((c) => c.includes('aha') && c.includes('retinoid')));
});

test('evaluatePeriodRules blocks fragrance and drying alcohol for sensitive skinType', () => {
  const res = evaluatePeriodRules(
    'AM',
    [
      {
        title: 'Botanical Mist',
        keyIngredients: ['Lavender Oil', 'Alcohol Denat'],
        instructions: 'Spritz lightly.',
      },
    ],
    {
      skinType: 'Sensitive',
      currentRoutine: '',
    }
  );

  assert.ok(res.blockingConflicts.some((c) => c.includes('fragrance')));
  assert.ok(res.blockingConflicts.some((c) => c.includes('drying alcohol')));
  assert.ok(res.warnings.length > 0);
});

test('planManagement shapes step counts, pacing, and check-in cadence deterministically', () => {
  const customPlan = resolvePlanManagement({
    skinType: 'Sensitive',
    routineComplexity: 'Balanced (4–5 steps)',
    planManagement: {
      pacing: 'gentle',
      checkInCadence: 'every_other_day',
      maxAmSteps: 3,
      maxPmSteps: 5,
    },
  });

  const ctx: UserSkincareContext = {
    profile: {
      skinType: 'Sensitive',
      concerns: ['Redness'],
      sensitivities: ['Fragrance'],
      goals: ['Strengthen Barrier'],
      currentRoutine: 'Tretinoin 0.025% at night',
      planManagement: customPlan,
      detectedCurrentActives: ['retinoid'],
    },
    latestScan: {
      scanDate: '2026-12-25',
      overallScore: 74,
      strongestMetric: 'Luminosity',
      weakestMetric: 'Barrier Redness',
    },
  };

  const r1 = buildFallbackRoutines(ctx);
  const r2 = buildFallbackRoutines(ctx);
  assert.deepEqual(r1, r2);
  assert.equal(r1.am.steps.length, 3);
  assert.equal(r1.pm.steps.length, 5);
  assert.ok(r1.am.rationale.toLowerCase().includes('gentle'));
  assert.ok(r1.am.rationale.toLowerCase().includes('every-other-day'));

  const snap = buildProfileSnapshot(ctx.profile);
  assert.deepEqual(snap.detectedCurrentActives, ['retinoid']);
  assert.equal(snap.planManagement.maxAmSteps, 3);
  assert.equal(snap.planManagement.maxPmSteps, 5);
});

test('generateStructuredRoutinesWithMeta falls back when Gemini output clashes with currentRoutine', async () => {
  const ctx: UserSkincareContext = {
    profile: {
      skinType: 'Combination',
      concerns: ['Pore Texture'],
      sensitivities: [],
      goals: ['Smooth texture'],
      currentRoutine: 'Using Retinol 0.5% nightly',
      detectedCurrentActives: ['retinoid'],
      planManagement: resolvePlanManagement({ skinType: 'Combination' }),
    },
    latestScan: null,
  };

  const clashingMock = async () =>
    JSON.stringify({
      am: {
        name: 'AM',
        rationale: 'Morning protection routine.',
        steps: [
          { order: 1, category: 'Cleanser', title: 'Gentle Cleanser', keyIngredients: ['Glycerin'], instructions: 'Rinse gently.', explanation: 'Cleans without stripping.' },
          { order: 2, category: 'Moisturizer', title: 'Gel Cream', keyIngredients: ['Ceramides'], instructions: 'Apply evenly.', explanation: 'Locks in moisture.' },
          { order: 3, category: 'Sunscreen', title: 'Daily SPF 50+', keyIngredients: ['UV Filters'], instructions: 'Apply generously.', explanation: 'Protects skin.' },
        ],
      },
      pm: {
        name: 'PM',
        rationale: 'Evening exfoliation routine.',
        steps: [
          { order: 1, category: 'Cleanser', title: 'Gentle Cleanser', keyIngredients: ['Glycerin'], instructions: 'Rinse gently.', explanation: 'Cleans gently.' },
          { order: 2, category: 'Toner', title: 'BHA Clearing Toner', keyIngredients: ['Salicylic Acid'], instructions: 'Sweep gently.', explanation: 'Unclogs pores.' },
          { order: 3, category: 'Moisturizer', title: 'Night Cream', keyIngredients: ['Ceramides'], instructions: 'Apply evenly.', explanation: 'Supports barrier.' },
        ],
      },
    });

  const out = await generateStructuredRoutinesWithMeta(ctx, {
    generateFn: clashingMock,
  });
  assert.equal(out.aiSource, 'fallback');
  assert.equal(out.fallbackUsed, true);
  assert.equal(out.fallbackReason, 'provider_error');
  assert.ok(out.safetyNotes.some((n) => n.toLowerCase().includes('retinoid')));
});

