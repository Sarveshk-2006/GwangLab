import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { RoutineLog } from '../models/RoutineLog';
import { SkinRoutine } from '../models/SkinRoutine';
import { assertValidObjectId, resolveDateKey, toUtcDateKey } from '../utils/validation';

const router = Router();
router.use(requireAuth);

const toggleStepSchema = z.object({
  routineId: z.string(),
  dateKey: z.string().optional(),
  stepOrder: z.number().int().min(1),
});

router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const { routineId, dateKey, stepOrder } = toggleStepSchema.parse(req.body);
    assertValidObjectId(routineId, 'routineId');
    const safeDateKey = resolveDateKey(dateKey);

    const routine = await SkinRoutine.findOne({ _id: routineId, userId: req.userId }).lean();
    if (!routine) {
      res.status(404).json({ error: 'Routine not found' });
      return;
    }

    const totalSteps = routine.steps.length;
    let log = await RoutineLog.findOne({
      userId: req.userId,
      routineId,
      dateKey: safeDateKey,
    });

    if (!log) {
      const completedSteps = [stepOrder];
      log = await RoutineLog.create({
        userId: req.userId,
        routineId,
        period: routine.period,
        dateKey: safeDateKey,
        completedSteps,
        totalSteps,
        completedAll: completedSteps.length >= totalSteps,
      });
    } else {
      const set = new Set(log.completedSteps);
      set.add(stepOrder);
      log.completedSteps = Array.from(set).sort((a, b) => a - b);
      log.totalSteps = totalSteps;
      log.completedAll = log.completedSteps.length >= totalSteps;
      await log.save();
    }

    res.json({ log });
  } catch (err) {
    next(err);
  }
});

router.post('/undo', async (req: AuthRequest, res, next) => {
  try {
    const { routineId, dateKey, stepOrder } = toggleStepSchema.parse(req.body);
    assertValidObjectId(routineId, 'routineId');
    const safeDateKey = resolveDateKey(dateKey);

    const ownsRoutine = await SkinRoutine.exists({ _id: routineId, userId: req.userId });
    if (!ownsRoutine) {
      res.status(404).json({ error: 'Routine not found' });
      return;
    }

    const log = await RoutineLog.findOne({
      userId: req.userId,
      routineId,
      dateKey: safeDateKey,
    });
    if (!log) {
      res.status(404).json({ error: 'Routine log not found' });
      return;
    }

    log.completedSteps = log.completedSteps.filter((s) => s !== stepOrder);
    log.completedAll = log.totalSteps > 0 && log.completedSteps.length >= log.totalSteps;
    await log.save();

    res.json({ log });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const { from, to } = req.query;
    const filter: Record<string, unknown> = { userId: req.userId };
    if (typeof from === 'string' && typeof to === 'string') {
      filter.dateKey = { $gte: from, $lte: to };
    }
    const logs = await RoutineLog.find(filter).sort({ dateKey: -1 }).lean();
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.get('/progress', async (req: AuthRequest, res, next) => {
  try {
    const anchorKey = resolveDateKey(
      typeof req.query.todayDateKey === 'string' ? req.query.todayDateKey : undefined
    );
    const [ay, am, ad] = anchorKey.split('-').map(Number);
    const anchorUtc = new Date(Date.UTC(ay, am - 1, ad));

    const logs = await RoutineLog.find({ userId: req.userId }).sort({ dateKey: -1 }).lean();

    const byDate = new Map<string, { amDone: boolean; pmDone: boolean; completedCount: number; totalCount: number }>();
    for (const log of logs) {
      const existing = byDate.get(log.dateKey) || {
        amDone: false,
        pmDone: false,
        completedCount: 0,
        totalCount: 0,
      };
      if (log.period === 'AM' && log.completedAll) existing.amDone = true;
      if (log.period === 'PM' && log.completedAll) existing.pmDone = true;
      existing.completedCount += log.completedSteps.length;
      existing.totalCount += log.totalSteps;
      byDate.set(log.dateKey, existing);
    }

    // Calculate current streak of days with at least one completed routine
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const d = new Date(anchorUtc);
      d.setUTCDate(anchorUtc.getUTCDate() - i);
      const key = toUtcDateKey(d);
      const entry = byDate.get(key);
      if (entry && (entry.amDone || entry.pmDone)) {
        streak++;
      } else if (i > 0) {
        break;
      }
    }

    // Last 7 days summary for Home weekly chart
    const weekly: Array<{ dateKey: string; completionRate: number; amDone: boolean; pmDone: boolean }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(anchorUtc);
      d.setUTCDate(anchorUtc.getUTCDate() - i);
      const key = toUtcDateKey(d);
      const entry = byDate.get(key);
      weekly.push({
        dateKey: key,
        completionRate:
          entry && entry.totalCount > 0 ? Math.round((entry.completedCount / entry.totalCount) * 100) : 0,
        amDone: entry?.amDone || false,
        pmDone: entry?.pmDone || false,
      });
    }

    res.json({
      streak,
      weekly,
      totalLoggedDays: byDate.size,
      calendar: Object.fromEntries(byDate),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
