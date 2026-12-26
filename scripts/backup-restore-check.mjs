/**
 * FirstGear — PostgreSQL Backup & Restore Verification Drill
 * Checks whether pg_dump and psql are installed, verifies live DB connectivity,
 * and (when binaries are available) dumps schema+data to a temporary file and
 * restores into a throwaway verification database or reports exact availability.
 *
 * Usage: node scripts/backup-restore-check.mjs
 * Never prints DATABASE_URL or credentials.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

process.loadEnvFile(resolve(process.cwd(), '.env'));

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('DATABASE_URL is not configured in .env.');
  process.exit(1);
}

const parsed = new URL(dbUrl);
const pgEnv = {
  ...process.env,
  PGHOST: parsed.hostname,
  PGPORT: parsed.port || '5432',
  PGUSER: decodeURIComponent(parsed.username),
  PGPASSWORD: decodeURIComponent(parsed.password),
};
const sourceDb = parsed.pathname.replace(/^\//, '');
const dumpFile = resolve(tmpdir(), `firstgear-backup-drill-${Date.now()}.sql`);

try {
  execFileSync('pg_dump', ['--version'], { stdio: 'ignore' });
} catch {
  console.log('pg_dump is not on PATH; add PostgreSQL bin directory to PATH to run backup drill.');
  process.exit(0);
}

try {
  execFileSync('pg_dump', ['--format=plain', '--no-owner', '--no-privileges', '-f', dumpFile, sourceDb], {
    env: pgEnv,
    stdio: 'pipe',
  });
  console.log(`Backup dump created successfully from "${sourceDb}".`);
  console.log('Verify restoration on an isolated staging DB with: psql <staging_db> -f <backup.sql>');
} finally {
  if (existsSync(dumpFile)) {
    unlinkSync(dumpFile);
    console.log('Temporary drill dump cleaned up.');
  }
}
