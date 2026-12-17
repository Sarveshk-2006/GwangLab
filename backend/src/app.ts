import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { errorHandler } from './middleware/errorHandler';
import { generalLimiter } from './middleware/rateLimiter';
import aiRoutes from './routes/ai';
import authRoutes from './routes/auth';
import ingredientRoutes from './routes/ingredients';
import notificationRoutes from './routes/notifications';
import productRoutes from './routes/products';
import routineLogRoutes from './routes/routineLogs';
import routineRoutes from './routes/routines';
import scanRoutes from './routes/scans';
import skinProfileRoutes from './routes/skinProfile';
import userRoutes from './routes/users';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '6mb' }));
  app.use(generalLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'gwanglab-backend', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/skin-profile', skinProfileRoutes);
  app.use('/api/scans', scanRoutes);
  app.use('/api/routines', routineRoutes);
  app.use('/api/routine-logs', routineLogRoutes);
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
