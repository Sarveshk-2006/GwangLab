import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { aiLimiter } from '../middleware/rateLimiter';
import { SkinProfile } from '../models/SkinProfile';
import { SkinRoutine } from '../models/SkinRoutine';
import { buildUserSkincareContext } from '../services/contextService';
import { generateStructuredRoutines } from '../services/geminiService';

const router = Router();
router.use(requireAuth);

const stepSchema = z.object({
  order: z.number().int().min(1).max(12),
  category: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(120),
  productSuggestion: z.string().trim().max(150).optional(),
  keyIngredients: z.array(z.string().trim()).default([]),
  instructions: z.string().trim().min(1).max(400),
  explanation: z.string().trim().max(400).optional(),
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
    const ctx = await buildUserSkincareContext(req.userId!);
    const generated = await generateStructuredRoutines(ctx);

    const { scanId, save = true } = z
      .object({
        scanId: z.string().optional(),
        save: z.boolean().default(true),
      })
      .parse(req.body || {});

    if (!save) {
      res.json({ generated });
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
        isActive: true,
      }),
    ]);

    res.status(201).json({ routines: [amRoutine, pmRoutine] });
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
      isActive: true,
    });

    res.status(201).json({ routine });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req: AuthRequest, res, next) => {
  try {
    const data = updateRoutineSchema.parse(req.body);
    const profile = await SkinProfile.findOne({ userId: req.userId }).lean();
    const conflict = checkStepSensitivities(data.steps, profile?.sensitivities || []);
    if (conflict) {
      res.status(400).json({ error: conflict });
      return;
    }

    const routine = await SkinRoutine.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: data },
      { new: true }
    );

    if (!routine) {
      res.status(404).json({ error: 'Routine not found' });
      return;
    }

    res.json({ routine });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: AuthRequest, res, next) => {
  try {
    const deleted = await SkinRoutine.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!deleted) {
      res.status(404).json({ error: 'Routine not found' });
      return;
    }
    res.json({ message: 'Routine deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
