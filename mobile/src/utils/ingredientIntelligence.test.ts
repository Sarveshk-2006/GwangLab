import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendIngredientToRoutineText,
  deriveCategories,
  deriveConcerns,
  filterAndSortIngredients,
  getFitTone,
  IngredientItem,
  resolveVisualGroupFallback,
} from './ingredientIntelligence';

const SAMPLE_ITEMS: IngredientItem[] = [
  {
    _id: '1',
    name: 'Centella Asiatica',
    inciName: 'Centella Asiatica Extract',
    category: 'Barrier & Soothing',
    role: 'Calming botanical',
    visualGroup: 'barrier-soothing',
    benefits: ['Calms visible redness'],
    targetConcerns: ['Redness', 'Sensitivity'],
    suitableFor: ['Sensitive'],
    cautions: [],
    description: 'Soothing cica extract.',
    howToUse: 'AM/PM',
    pairWellWith: ['Panthenol'],
    avoidWith: [],
    isFavorite: true,
    skinFit: {
      status: 'strong_match',
      label: 'Strong Match',
      score: 92,
      inCurrentRoutine: true,
      matchedSynergiesInRoutine: ['Ceramides'],
      routineConflictsFound: [],
      sensitivityFlagsHit: [],
      reasons: ['Well suited for Sensitive skin.'],
      cautionNotes: [],
      layeringGuidance: 'Daily AM & PM.',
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
    _id: '2',
    name: 'Salicylic Acid (BHA)',
    inciName: 'Salicylic Acid',
    category: 'Gentle Exfoliants',
    role: 'Oil-soluble pore exfoliant',
    visualGroup: 'exfoliating-acids',
    benefits: ['Clears congested pores'],
    targetConcerns: ['Pores', 'Oiliness'],
    suitableFor: ['Oily'],
    cautions: ['Use SPF'],
    description: 'Decongesting BHA.',
    howToUse: 'PM',
    pairWellWith: ['Niacinamide'],
    avoidWith: ['Retinol'],
    isFavorite: false,
    skinFit: {
      status: 'caution_layering',
      label: 'Caution / Check Layering',
      score: 54,
      inCurrentRoutine: false,
      matchedSynergiesInRoutine: [],
      routineConflictsFound: ['Conflicts with retinol in current routine.'],
      sensitivityFlagsHit: [],
      reasons: [],
      cautionNotes: ['Avoid stacking with retinoid.'],
      layeringGuidance: 'Alternate nights.',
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
    _id: '3',
    name: 'Retinol',
    inciName: 'Retinol / Retinaldehyde',
    category: 'Repair & Renewal',
    role: 'Evening renewal active',
    visualGroup: 'repair-actives',
    benefits: ['Supports smoother texture'],
    targetConcerns: ['Texture', 'Fine lines'],
    suitableFor: ['Normal'],
    cautions: ['Start slow'],
    description: 'Vitamin A renewal active.',
    howToUse: 'PM only',
    pairWellWith: ['Ceramides'],
    avoidWith: ['AHA'],
    isFavorite: false,
    skinFit: {
      status: 'not_ideal',
      label: 'Not Ideal Right Now',
      score: 20,
      inCurrentRoutine: false,
      matchedSynergiesInRoutine: [],
      routineConflictsFound: [],
      sensitivityFlagsHit: ['Retinol'],
      reasons: [],
      cautionNotes: ['Matches saved sensitivity.'],
      layeringGuidance: 'Avoid while reactive.',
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

test('filterAndSortIngredients filters by search INCI, concern, favorites, in-routine, and best fit', () => {
  const byInci = filterAndSortIngredients(SAMPLE_ITEMS, { query: 'salicylic' });
  assert.equal(byInci.length, 1);
  assert.equal(byInci[0].name, 'Salicylic Acid (BHA)');

  const byBenefit = filterAndSortIngredients(SAMPLE_ITEMS, { query: 'smoother texture' });
  assert.equal(byBenefit.length, 1);
  assert.equal(byBenefit[0].name, 'Retinol');

  const favOnly = filterAndSortIngredients(SAMPLE_ITEMS, { viewMode: 'favorites' });
  assert.equal(favOnly.length, 1);
  assert.equal(favOnly[0].name, 'Centella Asiatica');

  const inRoutine = filterAndSortIngredients(SAMPLE_ITEMS, { viewMode: 'in_routine' });
  assert.equal(inRoutine.length, 1);
  assert.equal(inRoutine[0].name, 'Centella Asiatica');

  const bestFitOnly = filterAndSortIngredients(SAMPLE_ITEMS, { viewMode: 'best_fit' });
  assert.equal(bestFitOnly.length, 1);
  assert.equal(bestFitOnly[0].name, 'Centella Asiatica');

  const byConcern = filterAndSortIngredients(SAMPLE_ITEMS, { concern: 'Pores' });
  assert.equal(byConcern.length, 1);
  assert.equal(byConcern[0].name, 'Salicylic Acid (BHA)');

  const sortedFit = filterAndSortIngredients(SAMPLE_ITEMS, { sortMode: 'best_fit' });
  assert.deepEqual(
    sortedFit.map((i) => i.name),
    ['Centella Asiatica', 'Salicylic Acid (BHA)', 'Retinol']
  );
});

test('deriveCategories, deriveConcerns, and visual fallback resolve cleanly', () => {
  assert.deepEqual(deriveCategories(SAMPLE_ITEMS), [
    'All',
    'Barrier & Soothing',
    'Gentle Exfoliants',
    'Repair & Renewal',
  ]);
  const concerns = deriveConcerns(SAMPLE_ITEMS);
  assert.equal(concerns[0], 'All');
  assert.ok(concerns.includes('Redness'));
  assert.ok(concerns.includes('Pores'));

  assert.equal(resolveVisualGroupFallback(undefined, 'Hydrators'), 'hydrators');
  assert.equal(resolveVisualGroupFallback(undefined, 'Gentle Exfoliants'), 'exfoliating-acids');
  assert.equal(resolveVisualGroupFallback('repair-actives', 'Hydrators'), 'repair-actives');
  assert.equal(getFitTone('strong_match').shortLabel, 'Strong Match');
  assert.equal(getFitTone('not_ideal').shortLabel, 'Not Ideal');
});

test('appendIngredientToRoutineText appends cleanly and detects existing shelf entries', () => {
  const first = appendIngredientToRoutineText('Ceramides, Niacinamide', 'Centella Asiatica');
  assert.equal(first.alreadyPresent, false);
  assert.equal(first.nextValue, 'Ceramides, Niacinamide, Centella Asiatica');

  const dup = appendIngredientToRoutineText('Ceramides, centella asiatica', 'Centella Asiatica');
  assert.equal(dup.alreadyPresent, true);
  assert.equal(dup.nextValue, 'Ceramides, centella asiatica');
});

