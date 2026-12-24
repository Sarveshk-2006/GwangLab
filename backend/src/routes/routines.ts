import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { aiLimiter } from '../middleware/rateLimiter';
import { RoutineLog } from '../models/RoutineLog';
import { SkinProfile } from '../models/SkinProfile';
import { SkinRoutine } from '../models/SkinRoutine';
import { SkinScan } from '../models/SkinScan';
import { buildUserSkincareContext } from '../services/contextService';
import { generateStructuredRoutinesWithMeta } from '../services/geminiService';
import { buildProfileSnapshot, evaluatePeriodRules } from '../services/profileRules';
import { assertValidObjectId, validateObjectIdParam } from '../utils/validation';

const router = Router();
router.use(requireAuth);

const stepSchema = z.object({
  order: z.number().int().min(1).max(12),
  category: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(120),
  productSuggestion: z.string().trim().max(150).optional(),
  keyIngredients: z.array(z.string().trim().max(80)).max(12).default([]),
  instructions: z.string().trim().min(1).max(400),
  explanation: z.string().trim().max(400).optional(),
  status: z.enum(['active', 'paused', 'completed', 'swapped']).optional(),
  introductionDay: z.number().int().min(1).max(60).optional(),
});

const updateRoutineSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  rationale: z.string().trim().max(600).optional(),
  steps: z.array(stepSchema).min(1).max(12),
  isActive: z.boolean().optional(),
});

function checkStepSensitivities(
  steps: Array<z.infer<typeof stepSchema>>,
  sensitivities: string[]
): string | null {
  const normalized = sensitivities
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 1 && s !== 'none');

  for (const step of steps) {
    const text = [step.title, step.productSuggestion || '', step.instructions, ...step.keyIngredients]
      .join(' ')
      .toLowerCase();
    for (const s of normalized) {
      if (text.includes(s)) {
        return `Step "${step.title}" contains your listed sensitivity "${s}"`;
      }
    }
  }
  return null;
}

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const routines = await SkinRoutine.find({ userId: req.userId })
      .sort({ period: 1, updatedAt: -1 })
      .lean();
    res.json({ routines });
  } catch (err) {
    next(err);
  }
});

router.post('/generate', aiLimiter, async (req: AuthRequest, res, next) => {
  try {
    const { scanId, save = true } = z
      .object({
        scanId: z.string().optional(),
        save: z.boolean().default(true),
      })
      .parse(req.body || {});

    if (scanId !== undefined) {
      assertValidObjectId(scanId, 'scanId');
      const ownsScan = await SkinScan.exists({ _id: scanId, userId: req.userId });
      if (!ownsScan) {
        res.status(404).json({ error: 'Scan not found' });
        return;
      }
    }

    const ctx = await buildUserSkincareContext(req.userId!, { scanId });
    const profileSnapshot = buildProfileSnapshot(ctx.profile);
    const result = await generateStructuredRoutinesWithMeta(ctx);
    const generated = result.routines;

    if (!save) {
      res.json({
        generated,
        aiSource: result.aiSource,
        fallbackUsed: result.fallbackUsed,
        safetyNotes: result.safetyNotes,
        planSummary: result.planSummary,
        profileSnapshot,
        disclaimer: result.disclaimer,
      });
      return;
    }

    await SkinRoutine.updateMany({ userId: req.userId, isActive: true }, { $set: { isActive: false } });

    const [amRoutine, pmRoutine] = await Promise.all([
      SkinRoutine.create({
        userId: req.userId,
        scanId: scanId || undefined,
        period: 'AM',
        name: generated.am.name,
        rationale: generated.am.rationale,
        steps: generated.am.steps,
        generatedBy: 'ai',
        aiSource: result.aiSource,
        fallbackUsed: result.fallbackUsed,
        profileSnapshot,
        safetyNotes: result.safetyNotes,
        planSummary: result.planSummary,
        isActive: true,
      }),
      SkinRoutine.create({
        userId: req.userId,
        scanId: scanId || undefined,
        period: 'PM',
        name: generated.pm.name,
        rationale: generated.pm.rationale,
        steps: generated.pm.steps,
        generatedBy: 'ai',
        aiSource: result.aiSource,
        fallbackUsed: result.fallbackUsed,
        profileSnapshot,
        safetyNotes: result.safetyNotes,
        planSummary: result.planSummary,
        isActive: true,
      }),
    ]);

    res.status(201).json({
      routines: [amRoutine, pmRoutine],
      aiSource: result.aiSource,
      fallbackUsed: result.fallbackUsed,
      safetyNotes: result.safetyNotes,
      planSummary: result.planSummary,
      profileSnapshot,
      disclaimer: result.disclaimer,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const schema = updateRoutineSchema.extend({
      period: z.enum(['AM', 'PM']),
      name: z.string().trim().min(1).max(120),
    });
    const data = schema.parse(req.body);
    const profile = await SkinProfile.findOne({ userId: req.userId }).lean();
    const conflict = checkStepSensitivities(data.steps, profile?.sensitivities || []);
    if (conflict) {
      res.status(400).json({ error: conflict });
      return;
    }
    const ruleCheck = evaluatePeriodRules(data.period, data.steps, {
      skinType: profile?.skinType,
      currentRoutine: profile?.currentRoutine,
    });
    if (ruleCheck.blockingConflicts.length > 0) {
      res.status(400).json({ error: ruleCheck.blockingConflicts[0], code: 'PROFILE_RULE_CONFLICT' });
      return;
    }
    const profileSnapshot = buildProfileSnapshot(profile);

    await SkinRoutine.updateMany(
      { userId: req.userId, period: data.period, isActive: true },
      { $set: { isActive: false } }
    );

    const routine = await SkinRoutine.create({
      userId: req.userId,
      period: data.period,
      name: data.name,
      rationale: data.rationale,
      steps: data.steps,
      generatedBy: 'custom',
      profileSnapshot,
      safetyNotes: ruleCheck.warnings,
      planSummary: profileSnapshot.planManagement,
      isActive: true,
    });

    res.status(201).json({ routine, safetyNotes: ruleCheck.warnings, profileSnapshot });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const data = updateRoutineSchema.parse(req.body);
    const existing = await SkinRoutine.findOne({ _id: req.params.id, userId: req.userId });
    if (!existing) {
      res.status(404).json({ error: 'Routine not found' });
      return;
    }

    const profile = await SkinProfile.findOne({ userId: req.userId }).lean();
    const conflict = checkStepSensitivities(data.steps, profile?.sensitivities || []);
    if (conflict) {
      res.status(400).json({ error: conflict });
      return;
    }
    const ruleCheck = evaluatePeriodRules(existing.period, data.steps, {
      skinType: profile?.skinType,
      currentRoutine: profile?.currentRoutine,
    });
    if (ruleCheck.blockingConflicts.length > 0) {
      res.status(400).json({ error: ruleCheck.blockingConflicts[0], code: 'PROFILE_RULE_CONFLICT' });
      return;
    }
    const profileSnapshot = buildProfileSnapshot(profile);

    if (data.isActive === true) {
      await SkinRoutine.updateMany(
        {
          userId: req.userId,
          period: existing.period,
          _id: { $ne: existing._id },
          isActive: true,
        },
        { $set: { isActive: false } }
      );
    }

    const routine = await SkinRoutine.findOneAndUpdate(
      { _id: existing._id, userId: req.userId },
      {
        $set: {
          ...data,
          profileSnapshot,
          safetyNotes: ruleCheck.warnings,
          planSummary: profileSnapshot.planManagement,
        },
      },
      { returnDocument: 'after' }
    );

    res.json({ routine, safetyNotes: ruleCheck.warnings, profileSnapshot });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const deleted = await SkinRoutine.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!deleted) {
      res.status(404).json({ error: 'Routine not found' });
      return;
    }
    await RoutineLog.deleteMany({ userId: req.userId, routineId: deleted._id });
    res.json({ message: 'Routine deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
