import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { getEnv } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { generalLimiter } from './middleware/rateLimiter';
import aiRoutes from './routes/ai';
import authRoutes from './routes/auth';
import checkInRoutes from './routes/checkIns';
import ingredientRoutes from './routes/ingredients';
import notificationRoutes from './routes/notifications';
import productRoutes from './routes/products';
import routineLogRoutes from './routes/routineLogs';
import routineRoutes from './routes/routines';
import scanRoutes from './routes/scans';
import skinProfileRoutes from './routes/skinProfile';
import userRoutes from './routes/users';

const LOCAL_DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export function createApp() {
  const app = express();
  const cfg = getEnv();

  app.set('trust proxy', cfg.trustProxy);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Native mobile apps and non-browser clients omit the Origin header
        if (!origin) {
          callback(null, true);
          return;
        }
        if (cfg.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        if (
          cfg.nodeEnv === 'development' &&
          LOCAL_DEV_ORIGIN_RE.test(origin)
        ) {
          callback(null, true);
          return;
        }
        // Disallow cleanly without throwing / crashing the server
        callback(null, false);
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Health check stays outside general rate limiting so platform probes never consume quota
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'gwanglab-backend', timestamp: new Date().toISOString() });
  });

  app.use(generalLimiter);

  // Scoped higher JSON limit solely for opt-in compressed JPEG scan payloads
  app.use('/api/scans', express.json({ limit: '4mb' }), scanRoutes);

  // Tight default JSON limit for all remaining endpoints
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/skin-profile', skinProfileRoutes);
  app.use('/api/routines', routineRoutes);
  app.use('/api/routine-logs', routineLogRoutes);
  app.use('/api/check-ins', checkInRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/ingredients', ingredientRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  app.use(errorHandler);
  return app;
}
