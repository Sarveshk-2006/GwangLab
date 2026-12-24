import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeNextCheckInDate,
  computeScanDelta,
  evaluateCheckInAdaptation,
} from './adaptationEngine';
import { resolvePlanManagement } from './profileRules';

test('computeScanDelta computes signed metric differences accurately', () => {
  const delta = computeScanDelta(
    { overallScore: 84, barrierRedness: 88, hydrationSebumBalance: 79 },
    { overallScore: 78, barrierRedness: 92, hydrationSebumBalance: 74 }
  );
  assert.deepEqual(delta, {
    overallScore: 6,
    luminosity: undefined,
    hydrationSebumBalance: 5,
    poreTexture: undefined,
    toneEvenness: undefined,
    barrierRedness: -4,
  });
  assert.equal(computeScanDelta(null, { overallScore: 70 }), undefined);
});

test('computeNextCheckInDate reflows schedule cleanly per cadence', () => {
  assert.equal(computeNextCheckInDate('2026-12-25', 'daily'), '2026-12-26');
  assert.equal(computeNextCheckInDate('2026-12-25', 'every_other_day'), '2026-12-27');
  assert.equal(computeNextCheckInDate('2026-12-25', 'weekly'), '2027-01-01');
});

test('evaluateCheckInAdaptation triggers pause_active on irritation/stinging reactions', () => {
  const plan = resolvePlanManagement({ skinType: 'Sensitive', planManagement: { pacing: 'balanced' } });
  const decision = evaluateCheckInAdaptation({
    skinFeel: 'sensitive',
    reactions: ['stinging'],
    skinType: 'Sensitive',
    currentRoutine: 'Retinol 0.3%',
    planManagement: plan,
  });
  assert.equal(decision.recommendation, 'pause_active');
  assert.equal(decision.shouldCreateAdjustment, true);
  assert.equal(decision.trigger, 'reaction_trigger');
  assert.ok(decision.reason.toLowerCase().includes('sensitive'));
});

test('evaluateCheckInAdaptation adjusts gently on barrier drop delta', () => {
  const plan = resolvePlanManagement({ skinType: 'Combination' });
  const decision = evaluateCheckInAdaptation({
    skinFeel: 'steady',
    reactions: [],
    delta: { overallScore: -7, barrierRedness: -6 },
    skinType: 'Combination',
    planManagement: plan,
  });
  assert.equal(decision.recommendation, 'adjust_gentle');
  assert.equal(decision.shouldCreateAdjustment, true);
  assert.equal(decision.trigger, 'rescan_delta');
});

test('evaluateCheckInAdaptation unlocks balanced pacing when gentle plan improves cleanly', () => {
  const plan = resolvePlanManagement({ skinType: 'Dry', planManagement: { pacing: 'gentle' } });
  const decision = evaluateCheckInAdaptation({
    skinFeel: 'great',
    reactions: [],
    delta: { overallScore: 6, barrierRedness: 4 },
    skinType: 'Dry',
    planManagement: plan,
  });
  assert.equal(decision.recommendation, 'advance');
  assert.equal(decision.shouldCreateAdjustment, true);
  assert.equal(decision.trigger, 'phase_unlock');
  assert.equal(decision.changes[0]?.to, 'balanced');
});

test('evaluateCheckInAdaptation holds steady with zero adjustment when skin is calm', () => {
  const plan = resolvePlanManagement({ skinType: 'Normal' });
  const decision = evaluateCheckInAdaptation({
    skinFeel: 'steady',
    reactions: [],
    delta: { overallScore: 1 },
    skinType: 'Normal',
    planManagement: plan,
  });
  assert.equal(decision.recommendation, 'hold');
  assert.equal(decision.shouldCreateAdjustment, false);
});

