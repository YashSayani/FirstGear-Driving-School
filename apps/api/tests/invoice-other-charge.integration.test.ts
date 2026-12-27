import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import request from 'supertest';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS, ROLES, type RoleCode } from '@firstgear/shared';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createDatabase } from '../src/db/index.js';
import {
  branches,
  learners,
  permissions,
  rolePermissions,
  roles,
  userBranchMemberships,
  userRoles,
  users,
} from '../src/db/schema/index.js';
import { createLogger } from '../src/lib/logger.js';
import { hashPassword } from '../src/lib/security.js';

function getTestDbUrl(): string {
  const repoRoot = resolve(process.cwd(), '../..');
  try {
    process.loadEnvFile(resolve(repoRoot, '.env'));
  } catch {
    process.loadEnvFile(resolve(process.cwd(), '.env'));
  }
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is required.');
  const u = new URL(base);
  u.pathname = '/firstgear_test';
  return u.toString();
}

const TEST_PASSWORD = 'OtherChargePassword123!';

describe('Invoice OTHER_CHARGE line type (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-other-charge-uploads-'));
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: dbUrl,
    CORS_ORIGIN: 'http://localhost:5173',
    UPLOAD_DIR: tempUploadDir,
  });
  const { pool, db } = createDatabase(dbUrl);
  const app = createApp({ env, db, logger: createLogger('silent') });

  const runTag = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  let branchId: string;
  let learnerId: string;
  let agent: ReturnType<typeof request.agent>;
  let csrfToken: string;

  beforeAll(async () => {
    const dbCheck = await db.execute(sql`SELECT current_database() AS db`);
    const activeDb = (dbCheck.rows[0] as { db?: string } | undefined)?.db ?? '';
    if (!activeDb.endsWith('_test')) {
      throw new Error(`Refusing to run test against non-test database: ${activeDb}`);
    }

    const [branch] = await db
      .insert(branches)
      .values({ code: `OTH-BR-${runTag}`, name: 'Other Charge Branch', isActive: true })
      .returning();
    branchId = branch!.id;

    for (const code of Object.values(PERMISSIONS)) {
      await db.insert(permissions).values({ code, description: code }).onConflictDoNothing();
    }
    const permRows = await db.select().from(permissions);
    const permIdByCode = new Map(permRows.map((p) => [p.code, p.id]));
    for (const roleCode of Object.values(ROLES) as RoleCode[]) {
      await db.insert(roles).values({ code: roleCode, name: roleCode }).onConflictDoNothing();
      const [roleRow] = await db.select().from(roles).where(eq(roles.code, roleCode)).limit(1);
      if (!roleRow) continue;
      for (const permCode of DEFAULT_ROLE_PERMISSIONS[roleCode]) {
        const permId = permIdByCode.get(permCode);
        if (permId) {
          await db
            .insert(rolePermissions)
            .values({ roleId: roleRow.id, permissionId: permId })
            .onConflictDoNothing();
        }
      }
    }

    const email = `desk-${runTag}@oth.test`;
    const passwordHash = await hashPassword(TEST_PASSWORD);
    const [u] = await db
      .insert(users)
      .values({ email, fullName: 'Desk Other Charge', passwordHash, isActive: true })
      .returning();
    const [r] = await db.select().from(roles).where(eq(roles.code, ROLES.RECEPTIONIST)).limit(1);
    await db.insert(userRoles).values({ userId: u!.id, roleId: r!.id });
    await db.insert(userBranchMemberships).values({ userId: u!.id, branchId, isDefault: true });

    const [lrn] = await db
      .insert(learners)
      .values({
        branchId,
        learnerCode: `OTH-${runTag}`,
        fullName: 'Other Charge Learner',
        phone: '9822445566',
      })
      .returning();
    learnerId = lrn!.id;

    agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({ email, password: TEST_PASSWORD });
    expect(loginRes.status).toBe(200);
    csrfToken = loginRes.body.csrfToken as string;
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('creates an invoice separating SCHOOL_CHARGE, GOVT_RTO_FEE, and OTHER_CHARGE accurately', async () => {
    const createRes = await agent
      .post('/api/v1/invoices')
      .set('X-CSRF-Token', csrfToken)
      .send({
        learnerId,
        lines: [
          {
            lineType: 'SCHOOL_CHARGE',
            description: 'Car Learner tuition',
            amountPaise: 700_000,
            taxRateBps: 0,
          },
          {
            lineType: 'GOVT_RTO_FEE',
            description: 'RTO licence application fee',
            amountPaise: 50_000,
            taxRateBps: 0,
          },
          {
            lineType: 'OTHER_CHARGE',
            description: 'Study booklet and extra kit',
            amountPaise: 25_000,
            taxRateBps: 0,
          },
        ],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.schoolSubtotalPaise).toBe(700_000);
    expect(createRes.body.data.govtFeesPaise).toBe(50_000);
    expect(createRes.body.data.otherChargesPaise).toBe(25_000);
    expect(createRes.body.data.totalPaise).toBe(775_000);
  });
});
