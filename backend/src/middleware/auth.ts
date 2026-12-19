import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { getEnv } from '../config/env';
import { User } from '../models/User';

export interface AuthRequest extends Request {
  userId?: string;
}

interface AuthTokenPayload {
  sub?: string;
  tv?: number;
}

export function signAuthToken(userId: string, tokenVersion = 0): string {
  return jwt.sign({ sub: userId, tv: tokenVersion }, getEnv().jwtSecret, { expiresIn: '7d' });
}

async function resolveValidUserId(token: string): Promise<string | null> {
  const payload = jwt.verify(token, getEnv().jwtSecret) as AuthTokenPayload;
  if (!payload.sub || !mongoose.isValidObjectId(payload.sub)) {
    return null;
  }

  const user = await User.findById(payload.sub).select('_id tokenVersion').lean();
  if (!user) {
    return null;
  }

  const currentTv = user.tokenVersion ?? 0;
  const tokenTv = payload.tv ?? 0;
  if (currentTv !== tokenTv) {
    return null;
  }

  return String(user._id);
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const validUserId = await resolveValidUserId(token);
    if (!validUserId) {
      res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
      return;
    }

    req.userId = validUserId;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    try {
      const validUserId = await resolveValidUserId(token);
      if (validUserId) {
        req.userId = validUserId;
      }
    } catch {
      // ignore invalid/expired/revoked token for optional auth
    }
  }
  next();
}
