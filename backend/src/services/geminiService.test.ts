import assert from 'node:assert/strict';
import test from 'node:test';
import { findSensitivityConflict, generatedRoutinesSchema } from './geminiService';

const sampleRoutines = generatedRoutinesSchema.parse({
  am: {
    name: 'Morning Protect Routine',
    rationale: 'Hydrating and gentle morning protection.',
    steps: [
      {
        order: 1,
        category: 'Cleanser',
        title: 'Low-pH Gel Cleanser',
        keyIngredients: ['Centella Asiatica'],
        instructions: 'Massage gently with lukewarm water and rinse.',
        explanation: 'Cleanses without stripping the moisture barrier.',
      },
      {
        order: 2,
        category: 'Moisturizer',
        title: 'Barrier Cream',
        keyIngredients: ['Ceramides', 'Panthenol'],
        instructions: 'Apply evenly across face.',
        explanation: 'Locks in hydration.',
      },
      {
        order: 3,
        category: 'Sunscreen',
        title: 'Daily Broad-Spectrum SPF 50+',
        keyIngredients: ['Hyaluronic Acid'],
        instructions: 'Apply two finger-lengths 15 minutes before sun.',
        explanation: 'Protects against UV dullness.',
      },
    ],
  },
  pm: {
    name: 'Evening Repair Routine',
    rationale: 'Soothing overnight recovery.',
    steps: [
      {
        order: 1,
        category: 'Cleanser',
        title: 'Gentle Hydrating Cleanser',
        keyIngredients: ['Green Tea'],
        instructions: 'Cleanse gently and pat dry.',
        explanation: 'Removes daily buildup.',
      },
      {
        order: 2,
        category: 'Serum',
        title: 'Soothing Ampoule',
        keyIngredients: ['Centella Asiatica'],
        instructions: 'Press 2 drops into damp skin.',
        explanation: 'Calms visible redness.',
      },
      {
        order: 3,
        category: 'Moisturizer',
        title: 'Ceramide Sleeping Cream',
        keyIngredients: ['Ceramides'],
        instructions: 'Seal in moisture as final step.',
        explanation: 'Supports overnight barrier repair.',
      },
    ],
  },
});

test('findSensitivityConflict detects listed sensitivity in steps', () => {
  const conflict = findSensitivityConflict(sampleRoutines, ['Centella Asiatica']);
  assert.ok(conflict && conflict.includes('centella asiatica'));
});

test('findSensitivityConflict returns null when no sensitivity matches', () => {
  const conflict = findSensitivityConflict(sampleRoutines, ['Fragrance', 'Retinoids']);
  assert.equal(conflict, null);
});
