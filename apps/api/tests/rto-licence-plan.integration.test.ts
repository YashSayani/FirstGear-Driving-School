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
  courseEntitlements,
  courses,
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

const TEST_PASSWORD = 'RtoPlanPassword123!';

interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('RTO & Learner Licence plan entitlement gate (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-rto-plan-uploads-'));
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
  let noLicenceLearnerId: string;
  let licenceLearnerId: string;
  let desk: AuthedAgent;
  let lrnNoLicence: AuthedAgent;
  let lrnWithLicence: AuthedAgent;

  async function loginAs(email: string): Promise<AuthedAgent> {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/login').send({ email, password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    return { agent, csrfToken: res.body.csrfToken as string };
  }

  beforeAll(async () => {
    const dbCheck = await db.execute(sql`SELECT current_database() AS db`);
    const activeDb = (dbCheck.rows[0] as { db?: string } | undefined)?.db ?? '';
    if (!activeDb.endsWith('_test')) {
      throw new Error(`Refusing to run test against non-test database: ${activeDb}`);
    }

    const [branch] = await db
      .insert(branches)
      .values({ code: `RTO-BR-${runTag}`, name: 'RTO Plan Test Branch', isActive: true })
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

    const passwordHash = await hashPassword(TEST_PASSWORD);
    async function mkUser(email: string, fullName: string, roleCode: RoleCode) {
      const [u] = await db
        .insert(users)
        .values({ email, fullName, passwordHash, isActive: true })
        .returning();
      const [r] = await db.select().from(roles).where(eq(roles.code, roleCode)).limit(1);
      await db.insert(userRoles).values({ userId: u!.id, roleId: r!.id });
      await db.insert(userBranchMemberships).values({ userId: u!.id, branchId, isDefault: true });
      return u!;
    }

    const deskEmail = `desk-${runTag}@rtoplan.test`;
    const lrnNoEmail = `nolic-${runTag}@rtoplan.test`;
    const lrnYesEmail = `yeslic-${runTag}@rtoplan.test`;

    await mkUser(deskEmail, 'RTO Desk', ROLES.RECEPTIONIST);
    const uNo = await mkUser(lrnNoEmail, 'No Licence Learner', ROLES.LEARNER);
    const uYes = await mkUser(lrnYesEmail, 'Licence Plan Learner', ROLES.LEARNER);

    const [cNo] = await db
      .insert(courses)
      .values({
        branchId,
        code: `RTO-CAR-${runTag}`,
        name: 'Car Learner Only',
        vehicleCategory: 'CAR',
        basePricePaise: 750_000,
        lessonDurationMinutes: 45,
        isActive: true,
      })
      .returning();
    const [cYes] = await db
      .insert(courses)
      .values({
        branchId,
        code: `RTO-CARLIC-${runTag}`,
        name: 'Car + Licence',
        vehicleCategory: 'CAR',
        basePricePaise: 1_050_000,
        lessonDurationMinutes: 45,
        isActive: true,
      })
      .returning();

    await db.insert(courseEntitlements).values([
      { courseId: cNo!.id, entitlementType: 'PRACTICAL', quantity: 20 },
      { courseId: cYes!.id, entitlementType: 'PRACTICAL', quantity: 20 },
      { courseId: cYes!.id, entitlementType: 'LICENCE_ASSISTANCE', quantity: 1 },
    ]);

    const [lNo] = await db
      .insert(learners)
      .values({
        branchId,
        userId: uNo.id,
        learnerCode: `NL-${runTag}`,
        fullName: 'No Licence Learner',
        phone: '9822000101',
      })
      .returning();
    noLicenceLearnerId = lNo!.id;

    const [lYes] = await db
      .insert(learners)
      .values({
        branchId,
        userId: uYes.id,
        learnerCode: `YL-${runTag}`,
        fullName: 'Licence Plan Learner',
        phone: '9822000102',
      })
      .returning();
    licenceLearnerId = lYes!.id;

    desk = await loginAs(deskEmail);
    lrnNoLicence = await loginAs(lrnNoEmail);
    lrnWithLicence = await loginAs(lrnYesEmail);

    await desk.agent
      .post(`/api/v1/learners/${noLicenceLearnerId}/enrolments`)
      .set('X-CSRF-Token', desk.csrfToken)
      .send({ courseId: cNo!.id });

    await desk.agent
      .post(`/api/v1/learners/${licenceLearnerId}/enrolments`)
      .set('X-CSRF-Token', desk.csrfToken)
      .send({ courseId: cYes!.id });
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('lists only licence-plan learners as eligible and blocks RTO case creation for non-licence plans', async () => {
    const eligList = await desk.agent.get('/api/v1/rto/eligible-learners');
    expect(eligList.status).toBe(200);
    const ids = (eligList.body.data as Array<{ id: string }>).map((r) => r.id);
    expect(ids).toContain(licenceLearnerId);
    expect(ids).not.toContain(noLicenceLearnerId);

    const noCheck = await lrnNoLicence.agent.get('/api/v1/rto/eligibility');
    expect(noCheck.status).toBe(200);
    expect(noCheck.body.data.eligible).toBe(false);

    const yesCheck = await lrnWithLicence.agent.get('/api/v1/rto/eligibility');
    expect(yesCheck.status).toBe(200);
    expect(yesCheck.body.data.eligible).toBe(true);

    // Server blocks creating RTO case for non-licence learner -> 403
    const blocked = await desk.agent
      .post('/api/v1/rto/cases')
      .set('X-CSRF-Token', desk.csrfToken)
      .send({ learnerId: noLicenceLearnerId, licenceStatus: 'NOT_APPLIED' });
    expect(blocked.status).toBe(403);

    // Server allows creating RTO case for licence-plan learner -> 201
    const allowed = await desk.agent
      .post('/api/v1/rto/cases')
      .set('X-CSRF-Token', desk.csrfToken)
      .send({ learnerId: licenceLearnerId, licenceStatus: 'APPLIED' });
    expect(allowed.status).toBe(201);
  });
});
