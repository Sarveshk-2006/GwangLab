import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { RoutineAdjustment } from '../models/RoutineAdjustment';
import { SkinProfile } from '../models/SkinProfile';
import { SkinRoutine } from '../models/SkinRoutine';
import { computeNextCheckInDate } from '../services/adaptationEngine';
import {
  buildProfileSnapshot,
  evaluatePeriodRules,
  getSkinTypeRules,
  ProfileSnapshot,
} from '../services/profileRules';
import { resolveDateKey } from '../utils/validation';

async function syncActiveRoutinesWithProfile(
  userId: string,
  snapshot: ProfileSnapshot,
  persist: boolean
): Promise<string[]> {
  const activeRoutines = await SkinRoutine.find({ userId, isActive: true });
  const activeConflicts: string[] = [];

  for (const r of activeRoutines) {
    const check = evaluatePeriodRules(r.period, r.steps, {
      skinType: snapshot.skinType,
      currentRoutine: snapshot.currentRoutine,
    });
    activeConflicts.push(...check.blockingConflicts);

    if (persist) {
      r.safetyNotes = check.warnings;
      r.planSummary = snapshot.planManagement;
      r.profileSnapshot = snapshot;
      await r.save();
    }
  }

  return Array.from(new Set(activeConflicts));
}

const router = Router();
router.use(requireAuth);

const planManagementSchema = z.object({
  pacing: z.enum(['gentle', 'balanced', 'progressive']).optional(),
  checkInCadence: z.enum(['daily', 'every_other_day', 'weekly']).optional(),
  maxAmSteps: z.number().int().min(3).max(7).optional(),
  maxPmSteps: z.number().int().min(3).max(7).optional(),
});

const skinProfileSchema = z.object({
  ageRange: z.string().trim().max(40).optional(),
  skinType: z.string().trim().max(40).optional(),
  concerns: z.array(z.string().trim().max(60)).max(20).default([]),
  sensitivities: z.array(z.string().trim().max(60)).max(30).default([]),
  currentRoutine: z.string().trim().max(300).optional(),
  goals: z.array(z.string().trim().max(80)).max(20).default([]),
  budget: z.string().trim().max(60).optional(),
  routineComplexity: z.string().trim().max(60).optional(),
  planManagement: planManagementSchema.optional(),
  onboardingCompleted: z.boolean().optional(),
});

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const profile = await SkinProfile.findOne({ userId: req.userId }).lean();
    const snapshot = buildProfileSnapshot(profile);
    const activeConflicts = await syncActiveRoutinesWithProfile(req.userId!, snapshot, false);
    const skinRules = getSkinTypeRules(snapshot.skinType);
    const nextCheckInDate = computeNextCheckInDate(
      resolveDateKey(),
      snapshot.planManagement.checkInCadence
    );
    res.json({
      skinProfile: profile,
      planSummary: snapshot.planManagement,
      detectedCurrentActives: snapshot.detectedCurrentActives,
      skinTypeNotes: skinRules.notes,
      activeConflicts,
      nextCheckInDate,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const data = skinProfileSchema.parse(req.body);
    const prior = await SkinProfile.findOne({ userId: req.userId }).lean();
    const profile = await SkinProfile.findOneAndUpdate(
      { userId: req.userId },
      { $set: { ...data, userId: req.userId } },
      { returnDocument: 'after', upsert: true }
    ).lean();

    const snapshot = buildProfileSnapshot(profile);
    const planChanged =
      prior &&
      (JSON.stringify(prior.planManagement || {}) !== JSON.stringify(data.planManagement || {}) ||
        (data.currentRoutine !== undefined && prior.currentRoutine !== data.currentRoutine));

    if (planChanged) {
      await RoutineAdjustment.create({
        userId: req.userId,
        period: 'BOTH',
        trigger:
          data.currentRoutine !== undefined && prior.currentRoutine !== data.currentRoutine
            ? 'user_override'
            : 'plan_management_change',
        status: 'accepted',
        appliedAt: new Date(),
        summary: 'Plan preferences updated & upcoming check-in reflowed',
        reason: `Updated profile schedule/routine preferences (${snapshot.planManagement.pacing} pacing · ${snapshot.planManagement.checkInLabel}). Existing logs and scan history remain preserved.`,
        changes: [
          {
            field: 'planManagement.checkInCadence',
            from: prior.planManagement?.checkInCadence,
            to: snapshot.planManagement.checkInCadence,
          },
          {
            field: 'planManagement.pacing',
            from: prior.planManagement?.pacing,
            to: snapshot.planManagement.pacing,
          },
        ],
        currentRoutineUpdated:
          data.currentRoutine !== undefined && prior.currentRoutine !== data.currentRoutine,
        profileSnapshot: snapshot,
      });
    }

    const activeConflicts = await syncActiveRoutinesWithProfile(req.userId!, snapshot, true);
    const skinRules = getSkinTypeRules(snapshot.skinType);
    const nextCheckInDate = computeNextCheckInDate(
      resolveDateKey(),
      snapshot.planManagement.checkInCadence
    );

    res.status(201).json({
      skinProfile: profile,
      planSummary: snapshot.planManagement,
      detectedCurrentActives: snapshot.detectedCurrentActives,
      skinTypeNotes: skinRules.notes,
      activeConflicts,
      nextCheckInDate,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req: AuthRequest, res, next) => {
  try {
    const data = skinProfileSchema.partial().parse(req.body);
    const prior = await SkinProfile.findOne({ userId: req.userId }).lean();
    const profile = await SkinProfile.findOneAndUpdate(
      { userId: req.userId },
      { $set: { ...data, userId: req.userId } },
      { returnDocument: 'after', upsert: true }
    ).lean();

    const snapshot = buildProfileSnapshot(profile);
    const currentRoutineChanged =
      data.currentRoutine !== undefined && prior?.currentRoutine !== data.currentRoutine;
    const planMgmtChanged =
      data.planManagement !== undefined &&
      JSON.stringify(prior?.planManagement || {}) !== JSON.stringify(data.planManagement || {});

    if (prior && (planMgmtChanged || currentRoutineChanged)) {
      await RoutineAdjustment.create({
        userId: req.userId,
        period: 'BOTH',
        trigger: currentRoutineChanged ? 'user_override' : 'plan_management_change',
        status: 'accepted',
        appliedAt: new Date(),
        summary: currentRoutineChanged
          ? 'Current routine updated & active checks synced'
          : 'Plan cadence updated & schedule reflowed',
        reason: `Synced profile update (${snapshot.planManagement.pacing} pacing · ${snapshot.planManagement.checkInLabel}). All past routine logs and scans were kept intact.`,
        changes: [
          ...(planMgmtChanged
            ? [
                {
                  field: 'planManagement.checkInCadence',
                  from: prior.planManagement?.checkInCadence,
                  to: snapshot.planManagement.checkInCadence,
                },
                {
                  field: 'planManagement.pacing',
                  from: prior.planManagement?.pacing,
                  to: snapshot.planManagement.pacing,
                },
              ]
            : []),
          ...(currentRoutineChanged
            ? [
                {
                  field: 'currentRoutine',
                  from: prior.currentRoutine || 'none',
                  to: data.currentRoutine || 'none',
                },
              ]
            : []),
        ],
        currentRoutineUpdated: currentRoutineChanged,
        profileSnapshot: snapshot,
      });
    }

    const activeConflicts = await syncActiveRoutinesWithProfile(req.userId!, snapshot, true);
    const skinRules = getSkinTypeRules(snapshot.skinType);
    const nextCheckInDate = computeNextCheckInDate(
      resolveDateKey(),
      snapshot.planManagement.checkInCadence
    );

    res.json({
      skinProfile: profile,
      planSummary: snapshot.planManagement,
      detectedCurrentActives: snapshot.detectedCurrentActives,
      skinTypeNotes: skinRules.notes,
      activeConflicts,
      nextCheckInDate,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
