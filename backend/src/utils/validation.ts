import { RequestHandler } from 'express';
import mongoose from 'mongoose';

export class AppError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 500, code?: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const REGEX_META_CHARS = /[.*+?^${}()|[\]\\]/g;
const OBJECT_ID_HEX_RE = /^[0-9a-fA-F]{24}$/;
const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function escapeRegex(raw: string, maxLength = 100): string {
  const trimmed = raw.trim().slice(0, maxLength);
  return trimmed.replace(REGEX_META_CHARS, '\\$&');
}

export function assertValidObjectId(id: unknown, label = 'identifier'): string {
  if (typeof id !== 'string' || !OBJECT_ID_HEX_RE.test(id) || !mongoose.isValidObjectId(id)) {
    throw new AppError(`Invalid ${label}`, 400, 'INVALID_OBJECT_ID');
  }
  return id;
}

export function validateObjectIdParam(...paramNames: string[]): RequestHandler {
  return (req, _res, next) => {
    try {
      for (const name of paramNames) {
        assertValidObjectId(req.params[name], name);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function toUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function resolveDateKey(input?: string, now: Date = new Date()): string {
  const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (!input || !input.trim()) {
    return toUtcDateKey(now);
  }

  const trimmed = input.trim();
  const match = DATE_KEY_RE.exec(trimmed);
  if (!match) {
    throw new AppError('Invalid dateKey format (expected YYYY-MM-DD)', 400, 'INVALID_DATE_KEY');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new AppError('Invalid calendar date for dateKey', 400, 'INVALID_DATE_KEY');
  }

  const diffDays = Math.abs(parsed.getTime() - todayUtcMs) / MS_PER_DAY;
  if (diffDays > 1) {
    throw new AppError(
      'dateKey must be within 1 day of current UTC date',
      400,
      'DATE_KEY_OUT_OF_RANGE'
    );
  }

  return trimmed;
}

