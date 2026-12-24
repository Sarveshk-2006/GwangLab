import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendProductToRoutineText,
  deriveProductCategories,
  filterAndSortProducts,
  ProductItem,
  resolveProductVisualFallback,
} from './productIntelligence';

const SAMPLE_PRODUCTS: ProductItem[] = [
  {
    _id: 'p1',
    name: '1025 Dokdo Cleanser',
    brand: 'ROUND LAB',
    category: 'Cleanser',
    routineSlot: 'both',
    visualGroup: 'cleansers',
    keyIngredients: ['Hyaluronic Acid', 'Panthenol'],
    skinTypes: ['Sensitive'],
    concerns: ['Dryness'],
    description: 'Low-pH gentle cleanser.',
    howToUse: 'AM & PM',
    priceVerified: false,
    source: 'Official sheet',
    verificationDate: '2026-12-01',
    isWishlisted: true,
    skinFit: {
      status: 'strong_match',
      label: 'Strong Match',
      score: 90,
      inCurrentRoutine: true,
      matchedSynergiesInRoutine: ['Ceramides'],
      routineConflictsFound: [],
      sensitivityFlagsHit: [],
      reasons: ['Suited for Sensitive skin.'],
      cautionNotes: [],
      layeringGuidance: 'AM & PM.',
      missingDataNotes: [],
      dataCompleteness: {
        hasProfile: true,
        hasSkinType: true,
        hasCurrentRoutine: true,
        hasScan: true,
        hasZoneData: true,
      },
      planPacingSummary: null,
    },
  },
  {
    _id: 'p2',
    name: 'The Vitamin C 23 Serum',
    brand: 'COSRX',
    category: 'Serum / Ampoule',
    routineSlot: 'AM',
    visualGroup: 'serums-treatments',
    keyIngredients: ['Vitamin C'],
    skinTypes: ['Normal'],
    concerns: ['Dullness'],
    description: 'Brightening serum.',
    howToUse: 'AM',
    priceVerified: false,
    source: 'Official sheet',
    verificationDate: '2026-12-01',
    isWishlisted: false,
    skinFit: {
      status: 'caution_layering',
      label: 'Caution / Check Layering',
      score: 52,
      inCurrentRoutine: false,
      matchedSynergiesInRoutine: [],
      routineConflictsFound: ['Avoid stacking with BHA.'],
      sensitivityFlagsHit: [],
      reasons: [],
      cautionNotes: ['Check layering'],
      layeringGuidance: 'AM only.',
      missingDataNotes: [],
      dataCompleteness: {
        hasProfile: true,
        hasSkinType: true,
        hasCurrentRoutine: true,
        hasScan: false,
        hasZoneData: false,
      },
      planPacingSummary: null,
    },
  },
  {
    _id: 'p3',
    name: 'Retinol Intense Reactivating Serum',
    brand: 'SOME BY MI',
    category: 'Serum / Ampoule',
    routineSlot: 'PM',
    visualGroup: 'serums-treatments',
    keyIngredients: ['Retinol', 'Bakuchiol'],
    skinTypes: ['Normal'],
    concerns: ['Texture'],
    description: 'PM renewal serum.',
    howToUse: 'PM',
    priceVerified: false,
    source: 'Official sheet',
    verificationDate: '2026-12-01',
    isWishlisted: false,
    skinFit: {
      status: 'not_ideal',
      label: 'Not Ideal Right Now',
      score: 22,
      inCurrentRoutine: false,
      matchedSynergiesInRoutine: [],
      routineConflictsFound: [],
      sensitivityFlagsHit: ['Retinol'],
      reasons: [],
      cautionNotes: ['Avoid for Sensitive skin.'],
      layeringGuidance: 'PM only.',
      missingDataNotes: [],
      dataCompleteness: {
        hasProfile: true,
        hasSkinType: true,
        hasCurrentRoutine: true,
        hasScan: false,
        hasZoneData: false,
      },
      planPacingSummary: null,
    },
  },
];

test('filterAndSortProducts filters by brand, ingredient, AM/PM slot, saved, in-routine, and best fit', () => {
  assert.equal(filterAndSortProducts(SAMPLE_PRODUCTS, { query: 'bakuchiol' }).length, 1);
  assert.equal(filterAndSortProducts(SAMPLE_PRODUCTS, { query: 'round lab' }).length, 1);
  assert.equal(filterAndSortProducts(SAMPLE_PRODUCTS, { slot: 'AM' }).length, 2); // p1 (both) + p2 (AM)
  assert.equal(filterAndSortProducts(SAMPLE_PRODUCTS, { slot: 'PM' }).length, 2); // p1 (both) + p3 (PM)
  assert.equal(filterAndSortProducts(SAMPLE_PRODUCTS, { viewMode: 'saved' }).length, 1);
  assert.equal(filterAndSortProducts(SAMPLE_PRODUCTS, { viewMode: 'in_routine' }).length, 1);
  assert.equal(filterAndSortProducts(SAMPLE_PRODUCTS, { viewMode: 'best_fit' }).length, 1);
  assert.deepEqual(
    filterAndSortProducts(SAMPLE_PRODUCTS, { sortMode: 'best_fit' }).map((p) => p.name),
    ['1025 Dokdo Cleanser', 'The Vitamin C 23 Serum', 'Retinol Intense Reactivating Serum']
  );
});

test('deriveProductCategories and visual fallbacks work cleanly', () => {
  assert.deepEqual(deriveProductCategories(SAMPLE_PRODUCTS), ['All', 'Cleanser', 'Serum / Ampoule']);
  assert.equal(resolveProductVisualFallback(undefined, 'Cleanser'), 'cleansers');
  assert.equal(resolveProductVisualFallback(undefined, 'Moisturizer'), 'moisturizers');
  assert.equal(resolveProductVisualFallback(undefined, 'Sunscreen'), 'sunscreens');
  assert.equal(resolveProductVisualFallback('toners-essences', 'Serum'), 'toners-essences');
});

test('appendProductToRoutineText deduplicates case-insensitively', () => {
  const added = appendProductToRoutineText('Dokdo Cleanser', 'Atobarrier 365 Cream');
  assert.equal(added.alreadyPresent, false);
  assert.equal(added.nextValue, 'Dokdo Cleanser, Atobarrier 365 Cream');

  const dup = appendProductToRoutineText('1025 dokdo cleanser', '1025 Dokdo Cleanser');
  assert.equal(dup.alreadyPresent, true);
});

