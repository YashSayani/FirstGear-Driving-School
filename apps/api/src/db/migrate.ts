import { resolve } from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadEnv } from '../config/env.js';
import { createDatabase } from './index.js';

async function runMigrations() {
  const env = loadEnv();
  const { pool, db } = createDatabase(env.DATABASE_URL);
  try {
    const migrationsFolder = resolve(process.cwd(), 'drizzle');
    await migrate(db, { migrationsFolder });
    console.log('Migrations applied successfully.');
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
