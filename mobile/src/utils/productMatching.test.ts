import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreProductForUser } from './productMatching';

test('scoreProductForUser boosts matching skinType, concern, and weakest scan metric', () => {
  const res = scoreProductForUser(
    {
      name: 'Madagascar Centella Ampoule',
      category: 'Serum / Ampoule',
      keyIngredients: ['Centella Asiatica'],
      skinTypes: ['Sensitive', 'Combination'],
      concerns: ['Redness', 'Barrier care'],
      description: 'Single-ingredient calming extract.',
    },
    {
      skinType: 'Combination',
      concerns: ['Redness'],
      sensitivities: ['Fragrance'],
    },
    { weakestMetric: 'barrierRedness' }
  );

  assert.ok(res.matchScore >= 90);
  assert.equal(res.sensitivityWarnings.length, 0);
  assert.ok(res.matchReasons.length >= 2);
});

test('scoreProductForUser flags sensitivity synonyms and ignores fragrance-free / alcohol-free', () => {
  const safeCream = scoreProductForUser(
    {
      name: 'Ceramide Ato Cream',
      category: 'Moisturizer',
      keyIngredients: ['Ceramides'],
      skinTypes: ['Dry', 'Sensitive'],
      concerns: ['Barrier care'],
      description: 'Fragrance-free and alcohol-free barrier cream.',
    },
    {
      skinType: 'Dry',
      sensitivities: ['Fragrance', 'Alcohol'],
    }
  );
  assert.equal(safeCream.sensitivityWarnings.length, 0);

  const vitaminCSerum = scoreProductForUser(
    {
      name: 'Brightening C Drops',
      category: 'Serum',
      keyIngredients: ['Ascorbic Acid'],
      skinTypes: ['Normal'],
      concerns: ['Dullness'],
      description: 'Daily glow drops.',
    },
    {
      skinType: 'Normal',
      sensitivities: ['Vitamin C'],
    }
  );
  assert.equal(vitaminCSerum.sensitivityWarnings.length, 1);
  assert.ok(vitaminCSerum.sensitivityWarnings[0].toLowerCase().includes('ascorbic'));
  assert.ok(vitaminCSerum.matchScore < safeCream.matchScore);
});

test('scoreProductForUser handles null profile cleanly', () => {
  const res = scoreProductForUser(
    {
      name: 'Birch Juice Sunscreen',
      category: 'Sunscreen',
      keyIngredients: ['Hyaluronic Acid'],
      skinTypes: ['All skin types'],
      concerns: ['UV protection'],
    },
    null,
    null
  );
  assert.equal(res.matchScore, 50);
  assert.deepEqual(res.matchReasons, []);
  assert.deepEqual(res.sensitivityWarnings, []);
});

