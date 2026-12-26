import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDatabase } from './db/index.js';
import { createLogger } from './lib/logger.js';

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const { pool, db } = createDatabase(env.DATABASE_URL);

const app = createApp({ env, db, logger });

const server = app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, timezone: env.APP_TIMEZONE },
    'FirstGear API server listening',
  );
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down server gracefully');
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
