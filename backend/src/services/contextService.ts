import { SkinMetrics } from '../models/SkinMetrics';
import { SkinProfile } from '../models/SkinProfile';
import { SkinRoutine } from '../models/SkinRoutine';
import { SkinScan } from '../models/SkinScan';
import { UserSkincareContext } from './geminiService';

export async function buildUserSkincareContext(userId: string): Promise<UserSkincareContext> {
  const [profile, latestScan, routines] = await Promise.all([
    SkinProfile.findOne({ userId }).lean(),
    SkinScan.findOne({ userId }).sort({ createdAt: -1 }).lean(),
    SkinRoutine.find({ userId, isActive: true }).lean(),
  ]);

  let metrics = undefined;
  if (latestScan) {
    metrics = await SkinMetrics.findOne({ scanId: latestScan._id }).lean();
  }

  return {
    profile: profile
      ? {
          skinType: profile.skinType,
          concerns: profile.concerns,
          sensitivities: profile.sensitivities,
          goals: profile.goals,
          budget: profile.budget,
          routineComplexity: profile.routineComplexity,
          currentRoutine: profile.currentRoutine,
        }
      : null,
    latestScan: latestScan
      ? {
          overallScore: latestScan.overallScore,
          strongestMetric: latestScan.strongestMetric,
          weakestMetric: latestScan.weakestMetric,
          createdAt: latestScan.createdAt,
          metrics: metrics
            ? {
                luminosity: metrics.luminosity,
                hydrationSebumBalance: metrics.hydrationSebumBalance,
                poreTexture: metrics.poreTexture,
                toneEvenness: metrics.toneEvenness,
                barrierRedness: metrics.barrierRedness,
              }
            : undefined,
        }
      : null,
    routines: routines.map((r) => ({
      period: r.period,
      name: r.name,
      steps: r.steps.map((s) => ({
        order: s.order,
        category: s.category,
        title: s.title,
        keyIngredients: s.keyIngredients,
      })),
    })),
  };
}
