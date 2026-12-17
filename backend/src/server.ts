import { connectDatabase } from './config/db';
import { env } from './config/env';
import { createApp } from './app';
import { ensureSeeded } from './seed/seedData';

async function bootstrap() {
  await connectDatabase();
  await ensureSeeded();

  const app = createApp();
  app.listen(env.port, '0.0.0.0', () => {
    console.log(`GwangLab API listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start GwangLab backend:', err);
  process.exit(1);
});
