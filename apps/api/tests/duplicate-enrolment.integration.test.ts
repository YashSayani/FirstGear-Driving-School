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

const TEST_PASSWORD = 'DupEnrolPassword123!';

describe('Duplicate active enrolment protection (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-dup-enrol-uploads-'));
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
  let courseAId: string;
  let courseBId: string;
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
      .values({ code: `DE-BR-${runTag}`, name: 'Dup Enrol Branch', isActive: true })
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

    const email = `desk-${runTag}@de.test`;
    const passwordHash = await hashPassword(TEST_PASSWORD);
    const [u] = await db
      .insert(users)
      .values({ email, fullName: 'Desk Dup Enrol', passwordHash, isActive: true })
      .returning();
    const [r] = await db.select().from(roles).where(eq(roles.code, ROLES.RECEPTIONIST)).limit(1);
    await db.insert(userRoles).values({ userId: u!.id, roleId: r!.id });
    await db.insert(userBranchMemberships).values({ userId: u!.id, branchId, isDefault: true });

    const [lrn] = await db
      .insert(learners)
      .values({
        branchId,
        learnerCode: `DE-${runTag}`,
        fullName: 'Single Enrol Learner',
        phone: '9822667788',
      })
      .returning();
    learnerId = lrn!.id;

    const [courseA] = await db
      .insert(courses)
      .values({
        branchId,
        code: `DE-CAR-${runTag}`,
        name: 'Car Learner DE',
        vehicleCategory: 'CAR',
        basePricePaise: 750_000,
        lessonDurationMinutes: 45,
        isActive: true,
      })
      .returning();
    courseAId = courseA!.id;

    const [courseB] = await db
      .insert(courses)
      .values({
        branchId,
        code: `DE-2W-${runTag}`,
        name: 'Two-Wheeler DE',
        vehicleCategory: 'TWO_WHEELER',
        basePricePaise: 350_000,
        lessonDurationMinutes: 30,
        isActive: true,
      })
      .returning();
    courseBId = courseB!.id;

    await db.insert(courseEntitlements).values([
      { courseId: courseAId, entitlementType: 'PRACTICAL', quantity: 20 },
      { courseId: courseBId, entitlementType: 'PRACTICAL', quantity: 10 },
    ]);

    agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({ email, password: TEST_PASSWORD });
    expect(loginRes.status).toBe(200);
    csrfToken = loginRes.body.csrfToken as string;
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('allows only one active enrolment per course even under simultaneous requests, while allowing a different course', async () => {
    const [r1, r2] = await Promise.all([
      agent
        .post(`/api/v1/learners/${learnerId}/enrolments`)
        .set('X-CSRF-Token', csrfToken)
        .send({ courseId: courseAId }),
      agent
        .post(`/api/v1/learners/${learnerId}/enrolments`)
        .set('X-CSRF-Token', csrfToken)
        .send({ courseId: courseAId }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    // Sequential retry also blocked with 409 DUPLICATE_RESOURCE
    const dup = await agent
      .post(`/api/v1/learners/${learnerId}/enrolments`)
      .set('X-CSRF-Token', csrfToken)
      .send({ courseId: courseAId });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_RESOURCE');

    // Enrolling in a different course still works
    const otherCourse = await agent
      .post(`/api/v1/learners/${learnerId}/enrolments`)
      .set('X-CSRF-Token', csrfToken)
      .send({ courseId: courseBId });
    expect(otherCourse.status).toBe(201);
  });
});
