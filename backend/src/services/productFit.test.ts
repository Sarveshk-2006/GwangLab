import assert from 'node:assert/strict';
import test from 'node:test';
import { INGREDIENT_CATALOG } from '../seed/ingredientCatalog';
import { PRODUCT_CATALOG } from '../seed/productCatalog';
import { evaluateProductFit } from './productFit';

const bySlug = (slug: string) => {
  const found = PRODUCT_CATALOG.find((p) => p.slug === slug);
  assert.ok(found, `Missing product: ${slug}`);
  return found;
};

test('product catalog has 22 structured products across all 5 core categories with linked ingredient slugs', () => {
  assert.equal(PRODUCT_CATALOG.length, 22);
  const slugs = new Set(PRODUCT_CATALOG.map((p) => p.slug));
  assert.equal(slugs.size, PRODUCT_CATALOG.length);

  const validIngSlugs = new Set(INGREDIENT_CATALOG.map((i) => i.slug));
  const categories = new Set(PRODUCT_CATALOG.map((p) => p.category));
  for (const reqCat of ['Cleanser', 'Toner', 'Essence', 'Serum / Ampoule', 'Moisturizer', 'Sunscreen']) {
    assert.ok(categories.has(reqCat), `Missing category: ${reqCat}`);
  }

  for (const p of PRODUCT_CATALOG) {
    assert.ok(p.name.trim().length > 0);
    assert.ok(p.brand.trim().length > 0);
    assert.ok(p.imageAlt.trim().length > 0);
    assert.ok(p.visualCaption.trim().length > 0);
    assert.ok(p.benefits.length >= 2);
    assert.ok(p.targetConcerns.length >= 2);
    assert.ok(p.zoneAffinity.length >= 1);
    assert.equal(p.priceVerified, false, 'Unverified prices must never be marked verified');
    for (const ingSlug of p.keyIngredientSlugs) {
      assert.ok(validIngSlugs.has(ingSlug), `Product ${p.slug} references unknown ingredient slug: ${ingSlug}`);
    }
  }
});

test('missing profile and scan returns honest missing-data notes without fake personalization', () => {
  const fit = evaluateProductFit(bySlug('round-lab-1025-dokdo-cleanser'), null, null);
  assert.equal(fit.dataCompleteness.hasProfile, false);
  assert.equal(fit.dataCompleteness.hasScan, false);
  assert.ok(fit.missingDataNotes.length >= 2);
  assert.equal(fit.inCurrentRoutine, false);
});

test('retinol serum in currentRoutine flags conflict on COSRX BHA Blackhead Power Liquid', () => {
  const fit = evaluateProductFit(
    bySlug('cosrx-bha-blackhead-power-liquid'),
    {
      skinType: 'Oily',
      concerns: ['Pores', 'Oiliness'],
      currentRoutine: 'Some By Mi Retinol Intense Reactivating Serum, Centella gel',
      planManagement: { pacing: 'gentle', maxAmSteps: 4, maxPmSteps: 4 },
    },
    {
      weakestMetric: 'poreTexture',
      metrics: { poreTexture: 63, barrierRedness: 80 },
      zones: [{ zone: 'tZone', levels: { oiliness: 'elevated' } }],
    }
  );
  assert.equal(fit.status, 'caution_layering');
  assert.ok(fit.routineConflictsFound.length >= 1);
  assert.ok(fit.routineConflictsFound[0].toLowerCase().includes('retinoid'));
  assert.ok(fit.planPacingSummary?.toLowerCase().includes('gentle'));
});

test('sensitive skin + redness scan scores Dr.G or SKIN1004 Centella Ampoule as Strong Match', () => {
  const fit = evaluateProductFit(
    bySlug('skin1004-madagascar-centella-ampoule'),
    {
      skinType: 'Sensitive',
      concerns: ['Redness', 'Barrier care'],
      currentRoutine: 'ILLIYOON Ceramide Ato Concentrate Cream',
      planManagement: { pacing: 'gentle', maxAmSteps: 3, maxPmSteps: 3 },
    },
    {
      weakestMetric: 'barrierRedness',
      metrics: { barrierRedness: 54 },
      zones: [{ zone: 'uZone', levels: { redness: 'elevated' } }],
    }
  );
  assert.equal(fit.status, 'strong_match');
  assert.ok(fit.score >= 85);
  assert.ok(fit.reasons.some((r) => r.includes('Sensitive')));
  assert.ok(fit.reasons.some((r) => r.includes('Barrier Redness')));
});

test('explicit sensitivity flag marks Retinol or Vitamin C 23 as Not Ideal Right Now', () => {
  const vitC = evaluateProductFit(bySlug('cosrx-the-vitamin-c-23-serum'), {
    skinType: 'Sensitive',
    sensitivities: ['Vitamin C'],
    currentRoutine: 'Hydrating toner',
  });
  assert.equal(vitC.status, 'not_ideal');
  assert.ok(vitC.sensitivityFlagsHit.length >= 1);
});

test('recent irritation check-in pauses strong actives and boosts calming moisturizers', () => {
  const retFit = evaluateProductFit(
    bySlug('some-by-mi-retinol-intense-serum'),
    { skinType: 'Combination', concerns: ['Texture'] },
    null,
    { recentIrritation: true }
  );
  assert.equal(retFit.status, 'not_ideal');

  const creamFit = evaluateProductFit(
    bySlug('purito-oat-in-calming-gel-cream'),
    { skinType: 'Combination', concerns: ['Redness'] },
    null,
    { recentIrritation: true }
  );
  assert.equal(creamFit.status, 'strong_match');
  assert.ok(creamFit.reasons.some((r) => r.toLowerCase().includes('recent check-in')));
});

