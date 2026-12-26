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
  courses,
  enrolments,
  entitlementLedger,
  guardianLinks,
  instructorAvailability,
  instructors,
  learners,
  permissions,
  rolePermissions,
  roles,
  userBranchMemberships,
  userRoles,
  users,
  vehicles,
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

function addDaysIst(days: number): string {
  const dt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

const TEST_PASSWORD = 'SelfBookPassword123!';

interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Learner self-booking API (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-self-book-uploads-'));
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
  const targetDate = addDaysIst(3);
  const pastDate = addDaysIst(-1);

  let branchId: string;
  let instId: string;
  let vehId: string;
  let enrAId: string;
  let enrBId: string;
  let lrnAId: string;
  let lrnBId: string;
  let lrnA: AuthedAgent;
  let lrnB: AuthedAgent;
  let parentA: AuthedAgent;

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
      .values({ code: `SB-BR-${runTag}`, name: 'Self Book Test Branch', isActive: true })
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

    const instEmail = `inst-${runTag}@sb.test`;
    const lrnAEmail = `lrna-${runTag}@sb.test`;
    const lrnBEmail = `lrnb-${runTag}@sb.test`;
    const parentEmail = `parent-${runTag}@sb.test`;

    const instU = await mkUser(instEmail, 'SB Instructor', ROLES.INSTRUCTOR);
    const lrnAU = await mkUser(lrnAEmail, 'Learner Alpha', ROLES.LEARNER);
    const lrnBU = await mkUser(lrnBEmail, 'Learner Beta', ROLES.LEARNER);
    const parentU = await mkUser(parentEmail, 'Parent Alpha', ROLES.PARENT);

    const [inst] = await db
      .insert(instructors)
      .values({
        branchId,
        userId: instU.id,
        employmentStatus: 'ACTIVE',
        shift: 'MORNING',
        vehicleCategories: ['CAR'],
        isActive: true,
      })
      .returning();
    instId = inst!.id;

    // Open shift for all days so targetDate always matches
    await db.insert(instructorAvailability).values(
      [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        instructorId: instId,
        dayOfWeek,
        startTime: '06:00',
        endTime: '20:00',
      })),
    );

    const [veh] = await db
      .insert(vehicles)
      .values({
        branchId,
        registrationNumber: `MH12SB${runTag.slice(-4)}`,
        vehicleCategory: 'CAR',
        makeModel: 'Swift SB',
        status: 'AVAILABLE',
      })
      .returning();
    vehId = veh!.id;

    const [course] = await db
      .insert(courses)
      .values({
        branchId,
        code: `SB-CAR-${runTag}`,
        name: 'Car Learner SB',
        vehicleCategory: 'CAR',
        basePricePaise: 750000,
        lessonDurationMinutes: 45,
        isActive: true,
      })
      .returning();

    const [lrnARow] = await db
      .insert(learners)
      .values({
        branchId,
        userId: lrnAU.id,
        learnerCode: `SB-A-${runTag}`,
        fullName: 'Learner Alpha',
        phone: '9822100001',
      })
      .returning();
    lrnAId = lrnARow!.id;

    const [lrnBRow] = await db
      .insert(learners)
      .values({
        branchId,
        userId: lrnBU.id,
        learnerCode: `SB-B-${runTag}`,
        fullName: 'Learner Beta',
        phone: '9822100002',
      })
      .returning();
    lrnBId = lrnBRow!.id;

    await db.insert(guardianLinks).values({
      branchId,
      learnerId: lrnAId,
      guardianUserId: parentU.id,
      relationship: 'Mother',
      canViewSchedule: true,
      canViewProgress: true,
      canViewPayments: false,
      consentNotes: 'Consent recorded.',
    });

    const [enrA] = await db
      .insert(enrolments)
      .values({
        branchId,
        learnerId: lrnAId,
        courseId: course!.id,
        courseCodeSnapshot: course!.code,
        courseNameSnapshot: course!.name,
        vehicleCategorySnapshot: 'CAR',
        agreedPricePaise: 750000,
        lessonDurationMinutesSnapshot: 45,
        status: 'ACTIVE',
      })
      .returning();
    enrAId = enrA!.id;

    const [enrB] = await db
      .insert(enrolments)
      .values({
        branchId,
        learnerId: lrnBId,
        courseId: course!.id,
        courseCodeSnapshot: course!.code,
        courseNameSnapshot: course!.name,
        vehicleCategorySnapshot: 'CAR',
        agreedPricePaise: 750000,
        lessonDurationMinutesSnapshot: 45,
        status: 'ACTIVE',
      })
      .returning();
    enrBId = enrB!.id;

    await db.insert(entitlementLedger).values([
      {
        branchId,
        enrolmentId: enrAId,
        entitlementType: 'PRACTICAL',
        delta: 5,
        reason: 'COURSE_PURCHASE',
        referenceType: 'enrolment',
        referenceId: enrAId,
        idempotencyKey: `sb-grant-a-${runTag}`,
      },
      {
        branchId,
        enrolmentId: enrBId,
        entitlementType: 'PRACTICAL',
        delta: 5,
        reason: 'COURSE_PURCHASE',
        referenceType: 'enrolment',
        referenceId: enrBId,
        idempotencyKey: `sb-grant-b-${runTag}`,
      },
    ]);

    lrnA = await loginAs(lrnAEmail);
    lrnB = await loginAs(lrnBEmail);
    parentA = await loginAs(parentEmail);
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('allows a learner to view scoped options and book own future slot without deducting a session', async () => {
    const optsRes = await lrnA.agent.get(
      `/api/v1/scheduling/self-booking-options?date=${targetDate}`,
    );
    expect(optsRes.status).toBe(200);
    expect(optsRes.body.data.enrolments).toHaveLength(1);
    expect(optsRes.body.data.enrolments[0].id).toBe(enrAId);
    expect(optsRes.body.data.enrolments[0].balances[0]).toMatchObject({
      entitlementType: 'PRACTICAL',
      remaining: 5,
    });

    const bookRes = await lrnA.agent
      .post('/api/v1/lessons/self')
      .set('X-CSRF-Token', lrnA.csrfToken)
      .send({
        enrolmentId: enrAId,
        instructorId: instId,
        vehicleId: vehId,
        entitlementType: 'PRACTICAL',
        startsAt: `${targetDate}T09:00:00+05:30`,
        notes: 'Focus on hill start',
      });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.data.sessionConsumed).toBe(false);
    expect(bookRes.body.data.learnerId).toBe(lrnAId);

    // Anonymized busy slot appears for Learner Beta without leaking Learner Alpha PII
    const optsB = await lrnB.agent.get(
      `/api/v1/scheduling/self-booking-options?date=${targetDate}`,
    );
    expect(optsB.status).toBe(200);
    const rawOptsB = JSON.stringify(optsB.body);
    expect(rawOptsB).not.toContain('Learner Alpha');
    expect(rawOptsB).not.toContain(lrnAId);
    expect(optsB.body.data.busySlots.length).toBeGreaterThanOrEqual(1);
  });

  it('blocks double-booking, IDOR against another learner enrolment, past dates, and parent access', async () => {
    // Double booking same slot -> 409 SLOT_CONFLICT
    const conflictRes = await lrnB.agent
      .post('/api/v1/lessons/self')
      .set('X-CSRF-Token', lrnB.csrfToken)
      .send({
        enrolmentId: enrBId,
        instructorId: instId,
        vehicleId: vehId,
        entitlementType: 'PRACTICAL',
        startsAt: `${targetDate}T09:00:00+05:30`,
      });
    expect(conflictRes.status).toBe(409);

    // IDOR: Learner B tries to book on Learner A's enrolment -> 403
    const idorRes = await lrnB.agent
      .post('/api/v1/lessons/self')
      .set('X-CSRF-Token', lrnB.csrfToken)
      .send({
        enrolmentId: enrAId,
        instructorId: instId,
        vehicleId: vehId,
        entitlementType: 'PRACTICAL',
        startsAt: `${targetDate}T11:00:00+05:30`,
      });
    expect(idorRes.status).toBe(403);

    // Past date -> 400
    const pastRes = await lrnA.agent
      .post('/api/v1/lessons/self')
      .set('X-CSRF-Token', lrnA.csrfToken)
      .send({
        enrolmentId: enrAId,
        instructorId: instId,
        vehicleId: vehId,
        entitlementType: 'PRACTICAL',
        startsAt: `${pastDate}T09:00:00+05:30`,
      });
    expect(pastRes.status).toBe(400);

    // Parent is strictly read-only -> 403 on both endpoints
    const parentOpts = await parentA.agent.get(
      `/api/v1/scheduling/self-booking-options?date=${targetDate}`,
    );
    expect(parentOpts.status).toBe(403);

    const parentBook = await parentA.agent
      .post('/api/v1/lessons/self')
      .set('X-CSRF-Token', parentA.csrfToken)
      .send({
        enrolmentId: enrAId,
        instructorId: instId,
        vehicleId: vehId,
        entitlementType: 'PRACTICAL',
        startsAt: `${targetDate}T12:00:00+05:30`,
      });
    expect(parentBook.status).toBe(403);
  });
});
