import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getEnv } from '../config/env';
import { AuthRequest, requireAuth, signAuthToken } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimiter';
import { ConsentRecord } from '../models/ConsentRecord';
import { NotificationPreference } from '../models/NotificationPreference';
import { ResetToken } from '../models/ResetToken';
import { SkinProfile } from '../models/SkinProfile';
import { User } from '../models/User';
import { sendPasswordResetEmail } from '../services/emailService';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  termsAccepted: z.literal(true, {
    message: 'You must accept the Terms and Privacy Policy',
  }),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
});

const resetSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  token: z.string().trim().min(6),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

// Precomputed bcrypt hash (cost 12) used to equalize login timing when user/password is absent
const DUMMY_PASSWORD_HASH = '$2a$12$CwTycUXWue0Thq9StjUM0uJ8u1qJ6t5n3eP1N0F1Y1m1h1V1K1x1y';

router.get('/config', (_req, res) => {
  const cfg = getEnv();
  res.json({
    googleEnabled: Boolean(cfg.googleClientId),
    googleClientId: cfg.googleClientId || null,
  });
});

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await User.findOne({ email: data.email });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
      termsAcceptedAt: new Date(),
    });

    await Promise.all([
      ConsentRecord.create({
        userId: user._id,
        consentType: 'terms',
        granted: true,
        version: '1.0',
      }),
      NotificationPreference.create({ userId: user._id }),
    ]);

    const token = signAuthToken(user.id, user.tokenVersion ?? 0);
    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarDataUrl: user.avatarDataUrl || null,
        avatarUpdatedAt: user.avatarUpdatedAt || null,
        createdAt: user.createdAt,
      },
      skinProfile: null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email });
    if (!user || !user.passwordHash) {
      await bcrypt.compare(data.password, DUMMY_PASSWORD_HASH);
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const skinProfile = await SkinProfile.findOne({ userId: user._id }).lean();
    const token = signAuthToken(user.id, user.tokenVersion ?? 0);

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarDataUrl: user.avatarDataUrl || null,
        avatarUpdatedAt: user.avatarUpdatedAt || null,
        createdAt: user.createdAt,
      },
      skinProfile,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/google', authLimiter, async (req, res, next) => {
  try {
    const googleClientId = getEnv().googleClientId;
    if (!googleClientId) {
      res.status(501).json({ error: 'Google sign-in is not configured on this server' });
      return;
    }

    const { idToken, accessToken } = z
      .object({
        idToken: z.string().min(10).optional(),
        accessToken: z.string().min(10).optional(),
      })
      .refine((v) => Boolean(v.idToken || v.accessToken), {
        message: 'Either idToken or accessToken is required',
      })
      .parse(req.body);

    let googleSub: string | undefined;
    let googleEmail: string | undefined;
    let googleName: string | undefined;

    if (idToken) {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
      );
      if (!verifyRes.ok) {
        res.status(401).json({ error: 'Invalid Google sign-in token' });
        return;
      }

      const payload = (await verifyRes.json()) as {
        aud?: string;
        sub?: string;
        email?: string;
        name?: string;
      };

      if (payload.aud !== googleClientId || !payload.email || !payload.sub) {
        res.status(401).json({ error: 'Google token audience mismatch' });
        return;
      }

      googleSub = payload.sub;
      googleEmail = payload.email;
      googleName = payload.name;
    } else if (accessToken) {
      const [infoRes, userInfoRes] = await Promise.all([
        fetch(
          `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(
            accessToken
          )}`
        ),
        fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);

      if (!infoRes.ok || !userInfoRes.ok) {
        res.status(401).json({ error: 'Invalid Google access token' });
        return;
      }

      const tokenInfo = (await infoRes.json()) as { aud?: string; azp?: string; sub?: string };
      const userInfo = (await userInfoRes.json()) as {
        sub?: string;
        email?: string;
        name?: string;
      };

      const matchesClient =
        tokenInfo.aud === googleClientId || tokenInfo.azp === googleClientId;
      if (!matchesClient || !userInfo.email || !userInfo.sub) {
        res.status(401).json({ error: 'Google token client mismatch' });
        return;
      }

      googleSub = userInfo.sub;
      googleEmail = userInfo.email;
      googleName = userInfo.name;
    }

    if (!googleEmail || !googleSub) {
      res.status(401).json({ error: 'Could not verify Google account details' });
      return;
    }

    let user = await User.findOne({ email: googleEmail.toLowerCase() });
    if (!user) {
      user = await User.create({
        name: googleName || googleEmail.split('@')[0],
        email: googleEmail.toLowerCase(),
        googleId: googleSub,
        termsAcceptedAt: new Date(),
      });
      await NotificationPreference.create({ userId: user._id });
    } else if (!user.googleId) {
      user.googleId = googleSub;
      await user.save();
    }

    const skinProfile = await SkinProfile.findOne({ userId: user._id }).lean();
    const token = signAuthToken(user.id, user.tokenVersion ?? 0);
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarDataUrl: user.avatarDataUrl || null,
        avatarUpdatedAt: user.avatarUpdatedAt || null,
        createdAt: user.createdAt,
      },
      skinProfile,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await User.updateOne({ _id: req.userId }, { $inc: { tokenVersion: 1 } });
    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = forgotSchema.parse(req.body);
    const user = await User.findOne({ email });

    if (!user) {
      res.json({
        message: 'If an account exists for that email, a reset code has been sent.',
      });
      return;
    }

    const rawToken = crypto.randomBytes(4).toString('hex').toUpperCase();
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await ResetToken.deleteMany({ userId: user._id, usedAt: { $exists: false } });
    await ResetToken.create({
      userId: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    const result = await sendPasswordResetEmail(user.email, rawToken);
    res.json({
      message: 'If an account exists for that email, a reset code has been sent.',
      ...(result.devToken ? { devResetCode: result.devToken } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const { email, token, newPassword } = resetSchema.parse(req.body);
    const user = await User.findOne({ email });
    if (!user) {
      res.status(400).json({ error: 'Reset code is invalid or has expired' });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(token.trim().toUpperCase()).digest('hex');
    const resetDoc = await ResetToken.findOne({
      userId: user._id,
      tokenHash,
      usedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });

    if (!resetDoc) {
      res.status(400).json({ error: 'Reset code is invalid or has expired' });
      return;
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    resetDoc.usedAt = new Date();
    await resetDoc.save();

    res.json({ message: 'Password has been reset successfully. Please log in.' });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, authLimiter, async (req: AuthRequest, res, next) => {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const user = await User.findById(req.userId);
    if (!user || !user.passwordHash) {
      res.status(400).json({ error: 'Password change is not available for this account' });
      return;
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    const token = signAuthToken(user.id, user.tokenVersion);
    res.json({ message: 'Password updated successfully', token });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const [user, skinProfile, consents] = await Promise.all([
      User.findById(req.userId).select('-passwordHash').lean(),
      SkinProfile.findOne({ userId: req.userId }).lean(),
      ConsentRecord.find({ userId: req.userId }).sort({ createdAt: -1 }).lean(),
    ]);

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatarDataUrl: user.avatarDataUrl || null,
        avatarUpdatedAt: user.avatarUpdatedAt || null,
        createdAt: user.createdAt,
      },
      skinProfile,
      consents,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
