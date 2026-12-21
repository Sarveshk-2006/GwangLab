import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { SkinProfile } from '../models/SkinProfile';

const router = Router();
router.use(requireAuth);

const skinProfileSchema = z.object({
  ageRange: z.string().trim().max(40).optional(),
  skinType: z.string().trim().max(40).optional(),
  concerns: z.array(z.string().trim().max(60)).max(20).default([]),
  sensitivities: z.array(z.string().trim().max(60)).max(30).default([]),
  currentRoutine: z.string().trim().max(300).optional(),
  goals: z.array(z.string().trim().max(80)).max(20).default([]),
  budget: z.string().trim().max(60).optional(),
  routineComplexity: z.string().trim().max(60).optional(),
  onboardingCompleted: z.boolean().optional(),
});

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const profile = await SkinProfile.findOne({ userId: req.userId }).lean();
    res.json({ skinProfile: profile });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const data = skinProfileSchema.parse(req.body);
    const profile = await SkinProfile.findOneAndUpdate(
      { userId: req.userId },
      { $set: { ...data, userId: req.userId } },
      { new: true, upsert: true }
    ).lean();
    res.status(201).json({ skinProfile: profile });
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req: AuthRequest, res, next) => {
  try {
    const data = skinProfileSchema.partial().parse(req.body);
    const profile = await SkinProfile.findOneAndUpdate(
      { userId: req.userId },
      { $set: { ...data, userId: req.userId } },
      { new: true, upsert: true }
    ).lean();
    res.json({ skinProfile: profile });
  } catch (err) {
    next(err);
  }
});

export default router;
