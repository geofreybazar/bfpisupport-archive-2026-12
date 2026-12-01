import { createApp } from './app.factory.js';
import { env } from './config/env.js';
import { logger } from './common/logging/logger.js';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  await app.listen(env().PORT);
  logger.info('iSUPPORT API listening', { port: env().PORT });
}

bootstrap().catch((error: unknown) => {
  logger.error('failed to start', { error });
  process.exit(1);
});
