import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { ChatHistory } from '../models/ChatHistory';
import { ConsentRecord } from '../models/ConsentRecord';
import { NotificationPreference } from '../models/NotificationPreference';
import { ResetToken } from '../models/ResetToken';
import { RoutineAdjustment } from '../models/RoutineAdjustment';
import { RoutineLog } from '../models/RoutineLog';
import { SkinCheckIn } from '../models/SkinCheckIn';
import { SkinMetrics } from '../models/SkinMetrics';
import { SkinProfile } from '../models/SkinProfile';
import { SkinRoutine } from '../models/SkinRoutine';
import { SkinScan } from '../models/SkinScan';
import { User } from '../models/User';
import { Wishlist } from '../models/Wishlist';
import { ZoneAnalysis } from '../models/ZoneAnalysis';
import { validateAvatarDataUrl } from '../utils/avatar';

function toSafeUserResponse(user: {
  _id: unknown;
  name: string;
  email: string;
  avatarDataUrl?: string | null;
  avatarUpdatedAt?: Date | null;
  createdAt?: Date;
  favoriteIngredients?: unknown[];
}) {
  return {
    id: String(user._id),
    _id: user._id,
    name: user.name,
    email: user.email,
    avatarDataUrl: user.avatarDataUrl || null,
    avatarUpdatedAt: user.avatarUpdatedAt || null,
    createdAt: user.createdAt,
    favoriteIngredients: user.favoriteIngredients || [],
  };
}

const router = Router();
router.use(requireAuth);

router.get('/profile', async (req: AuthRequest, res, next) => {
  try {
    const user = await User.findById(req.userId).select('-passwordHash -tokenVersion').lean();
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.put('/profile', async (req: AuthRequest, res, next) => {
  try {
    const { name } = z.object({ name: z.string().trim().min(2).max(100) }).parse(req.body);
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: { name } },
      { returnDocument: 'after' }
    )
      .select('-passwordHash -tokenVersion')
      .lean();
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: toSafeUserResponse(user) });
  } catch (err) {
    next(err);
  }
});

router.put('/avatar', async (req: AuthRequest, res, next) => {
  try {
    const { avatarDataUrl } = z
      .object({
        avatarDataUrl: z
          .string({ message: 'Please select a valid profile photo to upload.' })
          .min(20, 'Selected image data is empty or incomplete. Please pick another photo.')
          .max(520_000, 'Profile photo exceeds the 350 KB size limit. Please choose a smaller image.'),
      })
      .parse(req.body);

    const validated = validateAvatarDataUrl(avatarDataUrl);
    const user = await User.findByIdAndUpdate(
      req.userId,
      {
        $set: {
          avatarDataUrl: validated.dataUrl,
          avatarUpdatedAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    )
      .select('-passwordHash -tokenVersion')
      .lean();

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json({ user: toSafeUserResponse(user) });
  } catch (err) {
    next(err);
  }
});

router.delete('/avatar', async (req: AuthRequest, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.userId,
      {
        $set: {
          avatarDataUrl: null,
          avatarUpdatedAt: null,
        },
      },
      { returnDocument: 'after' }
    )
      .select('-passwordHash -tokenVersion')
      .lean();

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json({ user: toSafeUserResponse(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/consent', async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      consentType: z.enum(['camera_processing', 'photo_retention', 'ai_disclosure', 'terms']),
      granted: z.boolean(),
      version: z.string().default('1.0'),
    });
    const data = schema.parse(req.body);

    const record = await ConsentRecord.create({
      userId: req.userId,
      consentType: data.consentType,
      granted: data.granted,
      version: data.version,
      grantedAt: new Date(),
      ...(data.granted ? {} : { revokedAt: new Date() }),
    });

    res.status(201).json({ consent: record });
  } catch (err) {
    next(err);
  }
});

router.get('/consent', async (req: AuthRequest, res, next) => {
  try {
    const records = await ConsentRecord.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ consents: records });
  } catch (err) {
    next(err);
  }
});

router.get('/export', async (req: AuthRequest, res, next) => {
  try {
    const uid = req.userId;
    const [
      user,
      skinProfile,
      scans,
      metrics,
      zones,
      routines,
      routineLogs,
      checkIns,
      adjustments,
      chatHistory,
      wishlist,
      notifications,
      consents,
    ] = await Promise.all([
      User.findById(uid).select('-passwordHash -tokenVersion').lean(),
      SkinProfile.findOne({ userId: uid }).lean(),
      SkinScan.find({ userId: uid }).sort({ createdAt: -1 }).lean(),
      SkinMetrics.find({ userId: uid }).lean(),
      ZoneAnalysis.find({ userId: uid }).lean(),
      SkinRoutine.find({ userId: uid }).lean(),
      RoutineLog.find({ userId: uid }).lean(),
      SkinCheckIn.find({ userId: uid }).sort({ createdAt: -1 }).lean(),
      RoutineAdjustment.find({ userId: uid }).sort({ createdAt: -1 }).lean(),
      ChatHistory.find({ userId: uid }).sort({ createdAt: 1 }).lean(),
      Wishlist.find({ userId: uid }).populate('productId').lean(),
      NotificationPreference.findOne({ userId: uid }).lean(),
      ConsentRecord.find({ userId: uid }).lean(),
    ]);

    res.json({
      exportedAt: new Date().toISOString(),
      user,
      skinProfile,
      scans,
      metrics,
      zones,
      routines,
      routineLogs,
      checkIns,
      adjustments,
      chatHistory,
      wishlist,
      notifications,
      consents,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/account', async (req: AuthRequest, res, next) => {
  try {
    const uid = req.userId;
    await Promise.all([
      SkinProfile.deleteMany({ userId: uid }),
      SkinScan.deleteMany({ userId: uid }),
      SkinMetrics.deleteMany({ userId: uid }),
      ZoneAnalysis.deleteMany({ userId: uid }),
      SkinRoutine.deleteMany({ userId: uid }),
      RoutineLog.deleteMany({ userId: uid }),
      SkinCheckIn.deleteMany({ userId: uid }),
      RoutineAdjustment.deleteMany({ userId: uid }),
      ChatHistory.deleteMany({ userId: uid }),
      Wishlist.deleteMany({ userId: uid }),
      NotificationPreference.deleteMany({ userId: uid }),
      ConsentRecord.deleteMany({ userId: uid }),
      ResetToken.deleteMany({ userId: uid }),
      User.deleteOne({ _id: uid }),
    ]);

    res.json({ message: 'Account and all associated data have been permanently deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
