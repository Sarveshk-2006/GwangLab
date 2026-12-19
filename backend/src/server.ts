import { connectDatabase } from './config/db';
import { getEnv, validateRequiredEnv } from './config/env';
import { createApp } from './app';
import { ensureSeeded } from './seed/seedData';

async function bootstrap() {
  validateRequiredEnv();
  const cfg = getEnv();

  await connectDatabase();
  await ensureSeeded();

  const app = createApp();
  app.listen(cfg.port, '0.0.0.0', () => {
    console.log(`GwangLab API listening on http://0.0.0.0:${cfg.port} (${cfg.nodeEnv})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start GwangLab backend:', err);
  process.exit(1);
});
