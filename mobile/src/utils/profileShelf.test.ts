import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addShelfItem,
  formatShelfItems,
  getSkinTypeSafetyHint,
  parseShelfItems,
  removeShelfItem,
} from './profileShelf';

test('parseShelfItems and formatShelfItems round-trip cleanly across commas and newlines', () => {
  const items = parseShelfItems('Low-pH Cleanser, Tretinoin 0.025%\nCeramide Cream , ');
  assert.deepEqual(items, ['Low-pH Cleanser', 'Tretinoin 0.025%', 'Ceramide Cream']);
  assert.equal(formatShelfItems(items), 'Low-pH Cleanser, Tretinoin 0.025%, Ceramide Cream');
});

test('addShelfItem prevents duplicates case-insensitively and strips commas', () => {
  const base = ['Gentle Cleanser', 'Retinol 0.3%'];
  assert.deepEqual(addShelfItem(base, 'retinol 0.3%'), base);
  assert.deepEqual(addShelfItem(base, '  BHA, 2%  '), ['Gentle Cleanser', 'Retinol 0.3%', 'BHA 2%']);
  assert.deepEqual(removeShelfItem(base, 'gentle cleanser'), ['Retinol 0.3%']);
});

test('getSkinTypeSafetyHint explains safety filtering clearly per skinType', () => {
  assert.ok(getSkinTypeSafetyHint('Sensitive').toLowerCase().includes('fragrance'));
  assert.ok(getSkinTypeSafetyHint('Dry').toLowerCase().includes('drying alcohol'));
  assert.ok(getSkinTypeSafetyHint('Combination').toLowerCase().includes('hydration-sebum'));
  assert.ok(getSkinTypeSafetyHint('').toLowerCase().includes('select your skin type'));
});

