import type { AdjustmentTrigger, IAdjustmentChange } from '../models/RoutineAdjustment';
import type { CheckInRecommendation, IScanDelta } from '../models/SkinCheckIn';
import { toUtcDateKey } from '../utils/validation';
import { CheckInCadence, ResolvedPlanManagement } from './profileRules';

export interface ScanMetricsLike {
  overallScore: number;
  luminosity?: number;
  hydrationSebumBalance?: number;
  poreTexture?: number;
  toneEvenness?: number;
  barrierRedness?: number;
}

/**
 * Pure metric delta calculator (current - previous).
 */
export function computeScanDelta(
  current: ScanMetricsLike | null | undefined,
  previous: ScanMetricsLike | null | undefined
): IScanDelta | undefined {
  if (!current || !previous) return undefined;
  const d = (a?: number, b?: number) =>
    typeof a === 'number' && typeof b === 'number' ? Math.round((a - b) * 10) / 10 : undefined;
  return {
    overallScore: Math.round((current.overallScore - previous.overallScore) * 10) / 10,
    luminosity: d(current.luminosity, previous.luminosity),
    hydrationSebumBalance: d(current.hydrationSebumBalance, previous.hydrationSebumBalance),
    poreTexture: d(current.poreTexture, previous.poreTexture),
    toneEvenness: d(current.toneEvenness, previous.toneEvenness),
    barrierRedness: d(current.barrierRedness, previous.barrierRedness),
  };
}

function cadenceDays(cadence: CheckInCadence): number {
  if (cadence === 'weekly') return 7;
  if (cadence === 'every_other_day') return 2;
  return 1;
}

/**
 * Reflows the next scheduled check-in date (YYYY-MM-DD UTC) from anchorDateKey + cadence.
 */
export function computeNextCheckInDate(
  anchorDateKey: string,
  cadence: CheckInCadence
): string {
  const [y, m, d] = anchorDateKey.split('-').map(Number);
  const base = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  base.setUTCDate(base.getUTCDate() + cadenceDays(cadence));
  return toUtcDateKey(base);
}

export interface AdaptationInput {
  skinFeel: 'great' | 'steady' | 'dry' | 'sensitive' | 'oily' | 'breakout';
  reactions: string[];
  delta?: IScanDelta;
  skinType?: string;
  currentRoutine?: string;
  planManagement: ResolvedPlanManagement;
}

export interface AdaptationDecision {
  recommendation: CheckInRecommendation;
  shouldCreateAdjustment: boolean;
  trigger: AdjustmentTrigger;
  summary: string;
  reason: string;
  changes: IAdjustmentChange[];
}

const STRONG_REACTIONS = new Set(['stinging', 'irritation', 'burning', 'redness', 'breakout']);

/**
 * Transparent, deterministic adaptive check-in decision engine.
 * Always explains WHY using skinType, currentRoutine, planManagement, reactions, and scan delta.
 */
export function evaluateCheckInAdaptation(input: AdaptationInput): AdaptationDecision {
  const normalizedReactions = input.reactions.map((r) => r.trim().toLowerCase()).filter(Boolean);
  const hasStrongReaction = normalizedReactions.some((r) => STRONG_REACTIONS.has(r));
  const hasDryness =
    input.skinFeel === 'dry' ||
    input.skinFeel === 'sensitive' ||
    normalizedReactions.includes('dryness');
  const barrierDrop =
    typeof input.delta?.barrierRedness === 'number' && input.delta.barrierRedness <= -5;
  const overallDrop = typeof input.delta?.overallScore === 'number' && input.delta.overallScore <= -6;
  const overallGain = typeof input.delta?.overallScore === 'number' && input.delta.overallScore >= 4;

  const profileNote = `Profile: ${input.skinType || 'unspecified'} skin · ${input.planManagement.pacing} pacing (${input.planManagement.checkInLabel}).`;

  if (hasStrongReaction || input.skinFeel === 'breakout') {
    const label = normalizedReactions.length > 0 ? normalizedReactions.join(', ') : input.skinFeel;
    return {
      recommendation: 'pause_active',
      shouldCreateAdjustment: true,
      trigger: 'reaction_trigger',
      summary: 'Pause active step & focus on gentle barrier comfort',
      reason: `Logged reaction (${label}) indicates potential sensitivity. Switching to gentle pacing until skin feels calm. ${profileNote}${
        input.currentRoutine ? ' Review active products already in your current routine before restarting.' : ''
      }`,
      changes: [
        { field: 'planManagement.pacing', from: input.planManagement.pacing, to: 'gentle' },
        { field: 'activeSteps', from: 'active', to: 'paused (calm barrier first)' },
      ],
    };
  }

  if (hasDryness || barrierDrop || overallDrop) {
    const trigger: AdjustmentTrigger = barrierDrop || overallDrop ? 'rescan_delta' : 'reaction_trigger';
    const whyParts: string[] = [];
    if (hasDryness) whyParts.push(`skin felt ${input.skinFeel}`);
    if (barrierDrop) whyParts.push(`barrier calmness shifted ${input.delta?.barrierRedness}`);
    if (overallDrop) whyParts.push(`overall score shifted ${input.delta?.overallScore}`);
    return {
      recommendation: 'adjust_gentle',
      shouldCreateAdjustment: true,
      trigger,
      summary: 'Shift to gentler pacing & extra hydration buffering',
      reason: `${whyParts.join(', ')}. Buffering your routine with gentle hydration pacing protects comfort while keeping your existing log history intact. ${profileNote}`,
      changes: [
        { field: 'planManagement.pacing', from: input.planManagement.pacing, to: 'gentle' },
      ],
    };
  }

  if (input.skinFeel === 'great' && overallGain) {
    const nextPacing = input.planManagement.pacing === 'gentle' ? 'balanced' : input.planManagement.pacing;
    return {
      recommendation: 'advance',
      shouldCreateAdjustment: nextPacing !== input.planManagement.pacing,
      trigger: 'phase_unlock',
      summary:
        nextPacing !== input.planManagement.pacing
          ? 'Skin responding well — ready to step up to balanced pacing'
          : 'Great momentum — maintain your current plan',
      reason: `Overall score improved by +${input.delta?.overallScore} and skin feels great with zero irritation logged. ${profileNote}`,
      changes:
        nextPacing !== input.planManagement.pacing
          ? [{ field: 'planManagement.pacing', from: input.planManagement.pacing, to: nextPacing }]
          : [],
    };
  }

  return {
    recommendation: 'hold',
    shouldCreateAdjustment: false,
    trigger: input.delta ? 'rescan_delta' : 'user_override',
    summary: 'Hold steady on your current routine',
    reason: `Skin looks comfortable and consistent with no irritation reported. Continuing your ${input.planManagement.pacing} cadence keeps progress steady. ${profileNote}`,
    changes: [],
  };
}

