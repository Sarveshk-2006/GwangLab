import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (err instanceof Error) {
    const status = (err as Error & { status?: number }).status || 500;
    if (status >= 500) {
      console.error('[Server Error]', err);
    }
    res.status(status).json({ error: err.message || 'Internal server error' });
    return;
  }

  res.status(500).json({ error: 'Unexpected server error' });
}
