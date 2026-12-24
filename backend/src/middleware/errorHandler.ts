import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { getEnv } from '../config/env';
import { AppError } from '../utils/validation';

export { AppError };

interface DriverErrorLike {
  name?: string;
  code?: number;
  status?: number;
  statusCode?: number;
  type?: string;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (typeof err === 'object' && err !== null) {
    const e = err as DriverErrorLike;

    if (e.name === 'CastError') {
      res.status(400).json({ error: 'Invalid identifier' });
      return;
    }

    if (e.code === 11000) {
      res.status(409).json({ error: 'Resource already exists' });
      return;
    }

    if (e.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload too large' });
      return;
    }

    if (err instanceof SyntaxError && (e.status === 400 || e.statusCode === 400)) {
      res.status(400).json({ error: 'Invalid JSON payload' });
      return;
    }
  }

  const isDev = getEnv().nodeEnv === 'development';

  if (err instanceof Error) {
    const rawStatus = (err as Error & { status?: number; statusCode?: number }).status
      || (err as Error & { status?: number; statusCode?: number }).statusCode
      || 500;
    const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;

    if (status >= 500) {
      console.error('[Server Error]', isDev ? err : err.message);
      res.status(status).json({
        error: isDev ? err.message || 'Internal server error' : 'Internal server error',
      });
      return;
    }

    res.status(status).json({ error: err.message || 'Request failed' });
    return;
  }

  res.status(500).json({ error: 'Internal server error' });
}
