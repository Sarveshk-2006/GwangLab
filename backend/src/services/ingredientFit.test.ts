import assert from 'node:assert/strict';
import test from 'node:test';
import { INGREDIENT_CATALOG } from '../seed/ingredientCatalog';
import { evaluateIngredientFit } from './ingredientFit';

const bySlug = (slug: string) => {
  const found = INGREDIENT_CATALOG.find((i) => i.slug === slug);
  assert.ok(found, `Missing catalog ingredient: ${slug}`);
  return found;
};

test('catalog contains 30 structured ingredients with required metadata', () => {
  assert.equal(INGREDIENT_CATALOG.length, 30);
  const slugs = new Set(INGREDIENT_CATALOG.map((i) => i.slug));
  assert.equal(slugs.size, INGREDIENT_CATALOG.length, 'Slugs must be unique');

  for (const ing of INGREDIENT_CATALOG) {
    assert.ok(ing.name.trim().length > 0);
    assert.ok(ing.inciName.trim().length > 0);
    assert.ok(ing.category.trim().length > 0);
    assert.ok(ing.role.trim().length > 0);
    assert.ok(ing.imageAlt.trim().length > 0);
    assert.ok(ing.visualCaption.trim().length > 0);
    assert.ok(ing.benefits.length >= 2);
    assert.ok(ing.targetConcerns.length >= 2);
    assert.ok(ing.zoneAffinity.length >= 1);
    assert.ok(ing.skinTypeCompatibility.oily);
    assert.ok(ing.skinTypeCompatibility.sensitive);
    assert.ok(ing.suggestedTiming.period);
    assert.ok(ing.suggestedTiming.pacingNote);
  }
});

test('missing profile and scan data produces honest missing-data notes without fake personalization', () => {
  const fit = evaluateIngredientFit(bySlug('centella-asiatica'), null, null);
  assert.equal(fit.dataCompleteness.hasProfile, false);
  assert.equal(fit.dataCompleteness.hasScan, false);
  assert.ok(fit.missingDataNotes.length >= 2);
  assert.equal(fit.inCurrentRoutine, false);
  assert.equal(fit.routineConflictsFound.length, 0);
});

test('sensitive skin + recent scan barrierRedness focus marks Centella as Strong Match', () => {
  const fit = evaluateIngredientFit(
    bySlug('centella-asiatica'),
    {
      skinType: 'Sensitive',
      concerns: ['Redness', 'Barrier care'],
      sensitivities: ['Fragrance'],
      currentRoutine: 'Ceramides moisturizer, Hyaluronic Acid serum',
      planManagement: { pacing: 'gentle', checkInCadence: 'daily' },
    },
    {
      overallScore: 68,
      weakestMetric: 'barrierRedness',
      metrics: { barrierRedness: 55, hydrationSebumBalance: 72 },
      zones: [{ zone: 'uZone', levels: { redness: 'elevated' } }],
    }
  );
  assert.equal(fit.status, 'strong_match');
  assert.equal(fit.label, 'Strong Match');
  assert.ok(fit.score >= 85);
  assert.ok(fit.matchedSynergiesInRoutine.length >= 1);
  assert.ok(fit.reasons.some((r) => r.includes('Sensitive')));
  assert.ok(fit.reasons.some((r) => r.includes('Barrier Redness')));
  assert.ok(fit.reasons.some((r) => r.includes('U-zone')));
});

test('retinol in currentRoutine triggers Caution / Check Layering on Salicylic Acid (BHA)', () => {
  const fit = evaluateIngredientFit(
    bySlug('salicylic-acid'),
    {
      skinType: 'Oily',
      concerns: ['Pores', 'Oiliness'],
      currentRoutine: 'Night retinol cream, gentle cleanser',
    },
    {
      weakestMetric: 'poreTexture',
      metrics: { poreTexture: 65, barrierRedness: 78 },
      zones: [{ zone: 'tZone', levels: { oiliness: 'elevated' } }],
    }
  );
  assert.equal(fit.status, 'caution_layering');
  assert.equal(fit.label, 'Caution / Check Layering');
  assert.ok(fit.routineConflictsFound.length >= 1);
  assert.ok(fit.routineConflictsFound[0].toLowerCase().includes('retinoid'));
});

test('negation phrases like "no retinol" do NOT trigger false conflict or shelf detection', () => {
  const fit = evaluateIngredientFit(bySlug('salicylic-acid'), {
    skinType: 'Oily',
    concerns: ['Pores'],
    currentRoutine: 'Fragrance-free gel cleanser, no retinol, niacinamide serum',
  });
  assert.equal(fit.routineConflictsFound.length, 0);
  assert.equal(fit.inCurrentRoutine, false);
  assert.ok(fit.matchedSynergiesInRoutine.includes('Niacinamide'));
});

test('explicit sensitivity flag marks Retinol or Propolis as Not Ideal Right Now', () => {
  const propolisFit = evaluateIngredientFit(bySlug('propolis'), {
    skinType: 'Dry',
    sensitivities: ['Bee products / Honey'],
    currentRoutine: 'Ceramide cream',
  });
  assert.equal(propolisFit.status, 'not_ideal');
  assert.equal(propolisFit.label, 'Not Ideal Right Now');
  assert.ok(propolisFit.sensitivityFlagsHit.length >= 1);

  const retinolFit = evaluateIngredientFit(bySlug('retinol'), {
    skinType: 'Sensitive',
    concerns: ['Texture'],
  });
  assert.equal(retinolFit.status, 'not_ideal');
  assert.ok(retinolFit.cautionNotes.some((n) => n.toLowerCase().includes('sensitive')));
});

test('recent irritation check-in pauses strong actives and boosts calming ingredients', () => {
  const ahaFit = evaluateIngredientFit(
    bySlug('lactic-acid'),
    { skinType: 'Combination', concerns: ['Texture'] },
    null,
    { recentIrritation: true }
  );
  assert.equal(ahaFit.status, 'not_ideal');
  assert.ok(ahaFit.cautionNotes.some((n) => n.toLowerCase().includes('recent check-in')));

  const panthenolFit = evaluateIngredientFit(
    bySlug('panthenol'),
    { skinType: 'Combination', concerns: ['Barrier care'] },
    null,
    { recentIrritation: true }
  );
  assert.equal(panthenolFit.status, 'strong_match');
  assert.ok(panthenolFit.reasons.some((r) => r.toLowerCase().includes('recent check-in')));
});

test('duplicate retinoid in currentRoutine triggers conflict notice on Retinol', () => {
  const fit = evaluateIngredientFit(bySlug('retinol'), {
    skinType: 'Normal',
    currentRoutine: 'Evening retinaldehyde serum, ceramides',
  });
  assert.equal(fit.inCurrentRoutine, true);
  assert.equal(fit.status, 'caution_layering');
  assert.ok(fit.routineConflictsFound.some((c) => c.toLowerCase().includes('duplicate')));
});

