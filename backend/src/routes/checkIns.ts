import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { RoutineAdjustment } from '../models/RoutineAdjustment';
import { SkinCheckIn } from '../models/SkinCheckIn';
import { SkinMetrics } from '../models/SkinMetrics';
import { SkinProfile } from '../models/SkinProfile';
import { SkinRoutine } from '../models/SkinRoutine';
import { SkinScan } from '../models/SkinScan';
import {
  computeNextCheckInDate,
  computeScanDelta,
  evaluateCheckInAdaptation,
} from '../services/adaptationEngine';
import { buildProfileSnapshot } from '../services/profileRules';
import { assertValidObjectId, resolveDateKey, validateObjectIdParam } from '../utils/validation';

const router = Router();
router.use(requireAuth);

const createCheckInSchema = z.object({
  dateKey: z.string().optional(),
  skinFeel: z.enum(['great', 'steady', 'dry', 'sensitive', 'oily', 'breakout']),
  reactions: z.array(z.string().trim().max(40)).max(12).default([]),
  notes: z.string().trim().max(400).optional(),
  scanId: z.string().optional(),
});

const applyAdjustmentSchema = z.object({
  decision: z.enum(['accept', 'dismiss']),
  updateCurrentRoutineNote: z.string().trim().max(300).optional(),
});

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const todayKey = resolveDateKey(
      typeof req.query.todayDateKey === 'string' ? req.query.todayDateKey : undefined
    );
    const [profile, checkIns, adjustments, scans] = await Promise.all([
      SkinProfile.findOne({ userId: req.userId }).lean(),
      SkinCheckIn.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(20).lean(),
      RoutineAdjustment.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(25).lean(),
      SkinScan.find({ userId: req.userId })
        .sort({ createdAt: -1 })
        .limit(2)
        .select('overallScore createdAt algorithmVersion')
        .lean(),
    ]);

    const snapshot = buildProfileSnapshot(profile);
    const lastAnchor = checkIns[0]?.dateKey || (scans[0]?.createdAt ? scans[0].createdAt.toISOString().slice(0, 10) : todayKey);
    const nextCheckInDate = computeNextCheckInDate(lastAnchor, snapshot.planManagement.checkInCadence);
    const dueNow = checkIns.length === 0 || todayKey >= nextCheckInDate;
    const pendingAdjustments = adjustments.filter((a) => a.status === 'pending');

    res.json({
      checkIns,
      adjustments,
      pendingCount: pendingAdjustments.length,
      nextCheckInDate,
      dueNow,
      planSummary: snapshot.planManagement,
      profileSnapshot: snapshot,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const data = createCheckInSchema.parse(req.body);
    const safeDateKey = resolveDateKey(data.dateKey);

    if (data.scanId) {
      assertValidObjectId(data.scanId, 'scanId');
      const ownsScan = await SkinScan.exists({ _id: data.scanId, userId: req.userId });
      if (!ownsScan) {
        res.status(404).json({ error: 'Scan not found' });
        return;
      }
    }

    const [profile, recentScans] = await Promise.all([
      SkinProfile.findOne({ userId: req.userId }).lean(),
      SkinScan.find({ userId: req.userId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('overallScore createdAt')
        .lean(),
    ]);

    const currentScan = data.scanId
      ? recentScans.find((s) => String(s._id) === data.scanId) ||
        (await SkinScan.findOne({ _id: data.scanId, userId: req.userId }).select('overallScore createdAt').lean())
      : recentScans[0];

    const previousScan = currentScan
      ? recentScans.find((s) => String(s._id) !== String(currentScan._id))
      : undefined;

    let delta;
    if (currentScan && previousScan) {
      const [currM, prevM] = await Promise.all([
        SkinMetrics.findOne({ scanId: currentScan._id, userId: req.userId }).lean(),
        SkinMetrics.findOne({ scanId: previousScan._id, userId: req.userId }).lean(),
      ]);
      delta = computeScanDelta(
        {
          overallScore: currentScan.overallScore,
          luminosity: currM?.luminosity,
          hydrationSebumBalance: currM?.hydrationSebumBalance,
          poreTexture: currM?.poreTexture,
          toneEvenness: currM?.toneEvenness,
          barrierRedness: currM?.barrierRedness,
        },
        {
          overallScore: previousScan.overallScore,
          luminosity: prevM?.luminosity,
          hydrationSebumBalance: prevM?.hydrationSebumBalance,
          poreTexture: prevM?.poreTexture,
          toneEvenness: prevM?.toneEvenness,
          barrierRedness: prevM?.barrierRedness,
        }
      );
    }

    const profileSnapshot = buildProfileSnapshot(profile);
    const decision = evaluateCheckInAdaptation({
      skinFeel: data.skinFeel,
      reactions: data.reactions,
      delta,
      skinType: profileSnapshot.skinType,
      currentRoutine: profileSnapshot.currentRoutine,
      planManagement: profileSnapshot.planManagement,
    });

    const checkIn = await SkinCheckIn.create({
      userId: req.userId,
      dateKey: safeDateKey,
      skinFeel: data.skinFeel,
      reactions: data.reactions,
      notes: data.notes,
      scanId: currentScan?._id,
      previousScanId: previousScan?._id,
      delta,
      recommendation: decision.recommendation,
      explanation: decision.reason,
      profileSnapshot,
    });

    let adjustment = null;
    if (decision.shouldCreateAdjustment) {
      adjustment = await RoutineAdjustment.create({
        userId: req.userId,
        checkInId: checkIn._id,
        period: 'BOTH',
        trigger: decision.trigger,
        status: 'pending',
        summary: decision.summary,
        reason: decision.reason,
        changes: decision.changes,
        currentRoutineUpdated: false,
        profileSnapshot,
      });
    }

    const nextCheckInDate = computeNextCheckInDate(
      safeDateKey,
      profileSnapshot.planManagement.checkInCadence
    );

    res.status(201).json({
      checkIn,
      adjustment,
      decision,
      nextCheckInDate,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/adjustments/:id/apply',
  validateObjectIdParam('id'),
  async (req: AuthRequest, res, next) => {
    try {
      const { decision, updateCurrentRoutineNote } = applyAdjustmentSchema.parse(req.body);
      const adj = await RoutineAdjustment.findOne({ _id: req.params.id, userId: req.userId });
      if (!adj) {
        res.status(404).json({ error: 'Adjustment not found' });
        return;
      }
      if (adj.status !== 'pending') {
        res.status(409).json({ error: `Adjustment already ${adj.status}` });
        return;
      }

      if (decision === 'dismiss') {
        adj.status = 'dismissed';
        await adj.save();
        res.json({ adjustment: adj });
        return;
      }

      // Accept: update planManagement pacing / flagged active step safely without deleting logs
      const profileUpdate: Record<string, unknown> = {};
      const pacingChange = adj.changes.find((c) => c.field === 'planManagement.pacing');
      if (pacingChange?.to && ['gentle', 'balanced', 'progressive'].includes(pacingChange.to)) {
        profileUpdate['planManagement.pacing'] = pacingChange.to;
      }

      let currentRoutineUpdated = false;
      if (updateCurrentRoutineNote !== undefined) {
        profileUpdate.currentRoutine = updateCurrentRoutineNote;
        currentRoutineUpdated = true;
      }

      if (Object.keys(profileUpdate).length > 0) {
        await SkinProfile.findOneAndUpdate(
          { userId: req.userId },
          { $set: { ...profileUpdate, userId: req.userId } },
          { upsert: true, returnDocument: 'after' }
        );
      }

      if (adj.flaggedStepOrder && adj.routineId) {
        const target = await SkinRoutine.findOne({ _id: adj.routineId, userId: req.userId });
        if (target) {
          target.steps = target.steps.map((s) =>
            s.order === adj.flaggedStepOrder ? { ...s, status: 'paused' } : s
          );
          await target.save();
        }
      }

      const refreshedProfile = await SkinProfile.findOne({ userId: req.userId }).lean();
      const snapshot = buildProfileSnapshot(refreshedProfile);

      adj.status = 'accepted';
      adj.appliedAt = new Date();
      adj.currentRoutineUpdated = currentRoutineUpdated;
      adj.profileSnapshot = snapshot;
      await adj.save();

      res.json({
        adjustment: adj,
        planSummary: snapshot.planManagement,
        nextCheckInDate: computeNextCheckInDate(
          resolveDateKey(),
          snapshot.planManagement.checkInCadence
        ),
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

