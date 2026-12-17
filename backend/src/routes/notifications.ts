import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { NotificationPreference } from '../models/NotificationPreference';

const router = Router();
router.use(requireAuth);

const prefsSchema = z.object({
  amEnabled: z.boolean().optional(),
  amTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  pmEnabled: z.boolean().optional(),
  pmTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  completionNudgeEnabled: z.boolean().optional(),
  weeklySummaryEnabled: z.boolean().optional(),
  weeklySummaryDay: z.string().min(3).max(20).optional(),
});

router.get('/preferences', async (req: AuthRequest, res, next) => {
  try {
    const prefs = await NotificationPreference.findOneAndUpdate(
      { userId: req.userId },
      { $setOnInsert: { userId: req.userId } },
      { new: true, upsert: true }
    ).lean();
    res.json({ preferences: prefs });
  } catch (err) {
    next(err);
  }
});

router.put('/preferences', async (req: AuthRequest, res, next) => {
  try {
    const data = prefsSchema.parse(req.body);
    const prefs = await NotificationPreference.findOneAndUpdate(
      { userId: req.userId },
      { $set: { ...data, userId: req.userId } },
      { new: true, upsert: true }
    ).lean();
    res.json({ preferences: prefs });
  } catch (err) {
    next(err);
  }
});

export default router;
