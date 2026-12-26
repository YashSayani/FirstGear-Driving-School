import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  ROLES,
  type RoleCode,
} from '@firstgear/shared';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createDatabase } from '../src/db/index.js';
import {
  auditLogs,
  branches,
  courseEntitlements,
  courses,
  enrolments,
  entitlementLedger,
  guardianLinks,
  instructors,
  learners,
  lessons,
  notifications,
  permissions,
  rolePermissions,
  roles,
  schoolSettings,
  userBranchMemberships,
  userRoles,
  users,
  vehicles,
} from '../src/db/schema/index.js';
import { createLogger } from '../src/lib/logger.js';
import { hashPassword } from '../src/lib/security.js';

function getTestDbUrl(): string {
  if (process.env.TEST_DATABASE_URL) {
    const u = new URL(process.env.TEST_DATABASE_URL);
    if (!u.pathname.endsWith('_test')) {
      throw new Error(`Refusing to run integration tests against non-test DB: ${u.pathname}`);
    }
    return u.toString();
  }
  const repoRoot = resolve(process.cwd(), '../..');
  try {
    process.loadEnvFile(resolve(repoRoot, '.env'));
  } catch {
    process.loadEnvFile(resolve(process.cwd(), '.env'));
  }
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL or TEST_DATABASE_URL is required.');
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

const TEST_PASSWORD = 'QaTestPassword123!';

interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Phase 2 booking policy, settings & notifications integration tests (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-qa-p2-uploads-'));
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: dbUrl,
    CORS_ORIGIN: 'http://localhost:5173',
    UPLOAD_DIR: tempUploadDir,
  });
  const { pool, db } = createDatabase(dbUrl);
  const app = createApp({ env, db, logger: createLogger('silent') });

  let branchId: string;
  let adminUser: AuthedAgent;
  let recUser: AuthedAgent;
  let learnerUser: AuthedAgent;

  let learnerUserId: string;
  let instAUserId: string;
  let instBUserId: string;
  let parentUserId: string;
  let unconsentedParentUserId: string;

  let learnerId: string;
  let enrolmentId: string;
  let instAId: string;
  let instBId: string;
  let veh1Id: string;
  let veh2Id: string;

  let day2: string;
  let day3: string;
  let day4: string;
  let bookedLessonId: string;

  async function loginAs(email: string): Promise<AuthedAgent> {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/login').send({ email, password: TEST_PASSWORD });
    if (res.status !== 200) {
      throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
    }
    return { agent, csrfToken: res.body.csrfToken as string };
  }

  beforeAll(async () => {
    const dbCheck = await pool.query('SELECT current_database() AS db');
    const activeDb = String(dbCheck.rows[0]?.db ?? '');
    if (!activeDb.endsWith('_test')) {
      throw new Error(`ABORT: connected to non-test DB "${activeDb}"!`);
    }

    await pool.query(`
      TRUNCATE TABLE
        refunds, payments, installment_extensions, installments, invoice_line_items, invoices,
        skill_assessments, lesson_records, lesson_events, lessons,
        instructor_leaves, instructor_availability,
        traffic_fines, vehicle_incidents, fuel_records, maintenance_records, vehicle_documents,
        test_appointments, rto_cases, theory_attempts, theory_questions, notifications,
        instructor_comp_records, instructor_comp_rules, guardian_links,
        documents, entitlement_ledger, enrolments, enquiry_followups, enquiries,
        learners, instructors, vehicles, course_entitlements, courses,
        sessions, password_reset_tokens, user_branch_memberships, user_roles,
        role_permissions, permissions, roles, school_settings, audit_logs, users, branches
      CASCADE
    `);

    const [branch] = await db
      .insert(branches)
      .values({ code: 'P2-MAIN', name: 'P2 Main', timezone: 'Asia/Kolkata', isActive: true })
      .returning();
    branchId = branch!.id;

    for (const code of Object.values(PERMISSIONS)) {
      await db.insert(permissions).values({ code, description: code }).onConflictDoNothing();
    }
    const permRows = await db.select().from(permissions);
    const permIdByCode = new Map(permRows.map((p) => [p.code, p.id]));
    const roleIdByCode = new Map<RoleCode, string>();
    for (const rc of Object.values(ROLES) as RoleCode[]) {
      const [r] = await db.insert(roles).values({ code: rc, name: rc }).returning();
      roleIdByCode.set(rc, r!.id);
      for (const pc of DEFAULT_ROLE_PERMISSIONS[rc]) {
        const pid = permIdByCode.get(pc);
        if (pid) await db.insert(rolePermissions).values({ roleId: r!.id, permissionId: pid });
      }
    }

    // Seed pending policy placeholders like seed.ts
    await db.insert(schoolSettings).values([
      {
        branchId,
        key: 'operating_hours',
        value: { start: '06:00', end: '20:00', timezone: 'Asia/Kolkata' },
        status: 'PENDING_POLICY',
      },
      {
        branchId,
        key: 'cancellation_threshold_hours',
        value: { hours: 3, confirmedByOwner: false },
        status: 'PENDING_POLICY',
      },
      {
        branchId,
        key: 'booking_with_unpaid_balance',
        value: { allowed: null, status: 'POLICY_PENDING' },
        status: 'PENDING_POLICY',
      },
    ]);

    const pwHash = await hashPassword(TEST_PASSWORD);
    async function mkUser(email: string, fullName: string, roleCode: RoleCode) {
      const [u] = await db
        .insert(users)
        .values({ email, fullName, passwordHash: pwHash, isActive: true })
        .returning();
      await db.insert(userRoles).values({ userId: u!.id, roleId: roleIdByCode.get(roleCode)! });
      await db.insert(userBranchMemberships).values({ userId: u!.id, branchId, isDefault: true });
      return u!;
    }

    const admin = await mkUser('admin@p2.test', 'P2 Admin', ROLES.ADMIN);
    await mkUser('rec@p2.test', 'P2 Receptionist', ROLES.RECEPTIONIST);
    const instAU = await mkUser('insta@p2.test', 'Instructor A', ROLES.INSTRUCTOR);
    const instBU = await mkUser('instb@p2.test', 'Instructor B', ROLES.INSTRUCTOR);
    const lrnU = await mkUser('learner@p2.test', 'Learner One', ROLES.LEARNER);
    const parentU = await mkUser('parent@p2.test', 'Parent Schedule', ROLES.PARENT);
    const noSchedParentU = await mkUser('parent2@p2.test', 'Parent No Schedule', ROLES.PARENT);

    learnerUserId = lrnU.id;
    instAUserId = instAU.id;
    instBUserId = instBU.id;
    parentUserId = parentU.id;
    unconsentedParentUserId = noSchedParentU.id;

    const [instA] = await db
      .insert(instructors)
      .values({
        branchId,
        userId: instAU.id,
        employmentStatus: 'ACTIVE',
        shift: 'MORNING',
        vehicleCategories: ['CAR'],
        isActive: true,
      })
      .returning();
    const [instB] = await db
      .insert(instructors)
      .values({
        branchId,
        userId: instBU.id,
        employmentStatus: 'ACTIVE',
        shift: 'MORNING',
        vehicleCategories: ['CAR'],
        isActive: true,
      })
      .returning();
    instAId = instA!.id;
    instBId = instB!.id;

    const [v1] = await db
      .insert(vehicles)
      .values({
        branchId,
        registrationNumber: 'MH-12-P2-0001',
        vehicleCategory: 'CAR',
        makeModel: 'Swift P2 1',
        status: 'AVAILABLE',
      })
      .returning();
    const [v2] = await db
      .insert(vehicles)
      .values({
        branchId,
        registrationNumber: 'MH-12-P2-0002',
        vehicleCategory: 'CAR',
        makeModel: 'Swift P2 2',
        status: 'AVAILABLE',
      })
      .returning();
    veh1Id = v1!.id;
    veh2Id = v2!.id;

    const [course] = await db
      .insert(courses)
      .values({
        branchId,
        code: 'CAR-P2',
        name: 'Car P2',
        vehicleCategory: 'CAR',
        basePricePaise: 750000,
        lessonDurationMinutes: 45,
        isActive: true,
      })
      .returning();
    await db
      .insert(courseEntitlements)
      .values({ courseId: course!.id, entitlementType: 'PRACTICAL', quantity: 20 });

    const [lrn] = await db
      .insert(learners)
      .values({
        branchId,
        userId: lrnU.id,
        learnerCode: 'FGP2-001',
        fullName: 'Learner One',
        phone: '9000000101',
      })
      .returning();
    learnerId = lrn!.id;

    await db.insert(guardianLinks).values([
      {
        branchId,
        learnerId,
        guardianUserId: parentU.id,
        relationship: 'Mother',
        canViewSchedule: true,
        canViewProgress: true,
        canViewPayments: false,
        consentNotes: 'Schedule consent granted',
      },
      {
        branchId,
        learnerId,
        guardianUserId: noSchedParentU.id,
        relationship: 'Uncle',
        canViewSchedule: false,
        canViewProgress: true,
        canViewPayments: false,
        consentNotes: 'Progress only',
      },
    ]);

    const [enr] = await db
      .insert(enrolments)
      .values({
        branchId,
        learnerId,
        courseId: course!.id,
        courseCodeSnapshot: 'CAR-P2',
        courseNameSnapshot: 'Car P2',
        vehicleCategorySnapshot: 'CAR',
        agreedPricePaise: 750000,
        lessonDurationMinutesSnapshot: 45,
        status: 'ACTIVE',
        createdByUserId: admin.id,
      })
      .returning();
    enrolmentId = enr!.id;
    await db.insert(entitlementLedger).values({
      branchId,
      enrolmentId,
      entitlementType: 'PRACTICAL',
      delta: 20,
      reason: 'COURSE_PURCHASE',
      referenceType: 'enrolment',
      referenceId: enrolmentId,
      idempotencyKey: `enr:${enrolmentId}:grant`,
      actorUserId: admin.id,
    });

    day2 = addDaysIst(2);
    day3 = addDaysIst(3);
    day4 = addDaysIst(4);

    adminUser = await loginAs('admin@p2.test');
    recUser = await loginAs('rec@p2.test');
    learnerUser = await loginAs('learner@p2.test');
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('SET-01: Only Admin can read/update scheduling settings and updates are audited', async () => {
    const recGet = await recUser.agent.get('/api/v1/settings');
    expect(recGet.status).toBe(403);

    const lrnPatch = await learnerUser.agent
      .patch('/api/v1/settings')
      .set('X-CSRF-Token', learnerUser.csrfToken)
      .send({ pickupTravelBufferMinutes: 15 });
    expect(lrnPatch.status).toBe(403);

    const getRes = await adminUser.agent.get('/api/v1/settings');
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.pickupTravelBufferMinutes).toBe(0);
    expect(getRes.body.data.operatingHours).toEqual({
      start: '06:00',
      end: '20:00',
      timezone: 'Asia/Kolkata',
    });
    expect(getRes.body.data.holidays).toEqual([]);
    expect(Array.isArray(getRes.body.data.pendingPolicies)).toBe(true);
  });

  it('BOOK-05 & NOT-01: Back-to-back allowed at 0 min buffer and booking notifies right recipients once', async () => {
    // Book 09:00–09:45 on day2
    const b1 = await adminUser.agent
      .post('/api/v1/lessons')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        enrolmentId,
        instructorId: instAId,
        vehicleId: veh1Id,
        entitlementType: 'PRACTICAL',
        startsAt: `${day2}T09:00:00+05:30`,
      });
    expect(b1.status).toBe(201);
    bookedLessonId = b1.body.data.id as string;

    // With buffer=0, adjacent 09:45–10:30 succeeds
    const b2 = await adminUser.agent
      .post('/api/v1/lessons')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        enrolmentId,
        instructorId: instAId,
        vehicleId: veh1Id,
        entitlementType: 'PRACTICAL',
        startsAt: `${day2}T09:45:00+05:30`,
      });
    expect(b2.status).toBe(201);

    // NOT-01: Booked lesson notified Learner, Instructor A, and schedule-consented Parent (NOT Inst B or unconsented parent!)
    const bookedNotifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.eventType, 'LESSON_BOOKED'));
    const lesson1Notifs = bookedNotifs.filter((n) => n.dedupKey.includes(bookedLessonId));
    const recipients = lesson1Notifs.map((n) => n.recipientUserId).sort();
    expect(recipients).toEqual([learnerUserId, instAUserId, parentUserId].sort());
    expect(recipients).not.toContain(instBUserId);
    expect(recipients).not.toContain(unconsentedParentUserId);
  });

  it('BOOK-05 & SET-01: Configured travel buffer and holidays block new bookings and flag existing conflicts', async () => {
    const patchRes = await adminUser.agent
      .patch('/api/v1/settings')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        operatingHours: { start: '07:00', end: '19:00', timezone: 'Asia/Kolkata' },
        pickupTravelBufferMinutes: 15,
        holidays: [{ date: day4, label: 'QA Holiday' }],
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.pickupTravelBufferMinutes).toBe(15);

    // Audit log recorded
    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'settings.updated'));
    expect(logs.length).toBeGreaterThanOrEqual(1);

    // Booking on holiday blocked
    const holRes = await adminUser.agent
      .post('/api/v1/lessons')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        enrolmentId,
        instructorId: instAId,
        vehicleId: veh1Id,
        entitlementType: 'PRACTICAL',
        startsAt: `${day4}T10:00:00+05:30`,
      });
    expect(holRes.status).toBe(400);

    // Booking outside updated operating hours (06:30 < 07:00) blocked
    const hrsRes = await adminUser.agent
      .post('/api/v1/lessons')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        enrolmentId,
        instructorId: instAId,
        vehicleId: veh1Id,
        entitlementType: 'PRACTICAL',
        startsAt: `${day3}T06:30:00+05:30`,
      });
    expect(hrsRes.status).toBe(400);
    expect(hrsRes.body?.error?.code).toBe('OUTSIDE_OPERATING_HOURS');

    // Booking 10:30–11:15 on day2 (0 min gap after 09:45–10:30) blocked by 15 min travel buffer
    const tightRes = await adminUser.agent
      .post('/api/v1/lessons')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        enrolmentId,
        instructorId: instAId,
        vehicleId: veh2Id,
        entitlementType: 'PRACTICAL',
        startsAt: `${day2}T10:30:00+05:30`,
      });
    expect(tightRes.status).toBe(409);

    // Booking 10:45–11:30 on day2 (exact 15 min gap after 09:45–10:30) succeeds!
    const okRes = await adminUser.agent
      .post('/api/v1/lessons')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        enrolmentId,
        instructorId: instAId,
        vehicleId: veh2Id,
        entitlementType: 'PRACTICAL',
        startsAt: `${day2}T10:45:00+05:30`,
      });
    expect(okRes.status).toBe(201);

    // Flag conflict when adding holiday over existing day2 lessons
    const flagRes = await adminUser.agent
      .patch('/api/v1/settings')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        holidays: [
          { date: day4, label: 'QA Holiday' },
          { date: day2, label: 'Emergency Closure' },
        ],
      });
    expect(flagRes.status).toBe(200);
    expect(flagRes.body.data.flaggedConflicts.length).toBeGreaterThanOrEqual(3);
  });

  it('NOT-01: Reschedule (with instructor swap) and cancel emit deduplicated notifications', async () => {
    // Move bookedLessonId from day2 to day3 12:00 and swap instructor A -> B
    const rsRes = await adminUser.agent
      .post(`/api/v1/lessons/${bookedLessonId}/reschedule`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        startsAt: `${day3}T12:00:00+05:30`,
        instructorId: instBId,
        vehicleId: veh2Id,
        reason: 'Instructor swap QA',
      });
    expect(rsRes.status).toBe(200);

    const movedNotifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.eventType, 'LESSON_RESCHEDULED'));
    const movedRecipients = movedNotifs.map((n) => n.recipientUserId).sort();
    expect(movedRecipients).toEqual(
      [learnerUserId, instAUserId, instBUserId, parentUserId].sort(),
    );

    const cancelRes = await adminUser.agent
      .post(`/api/v1/lessons/${bookedLessonId}/cancel`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ reason: 'QA cancel notif check' });
    expect(cancelRes.status).toBe(200);

    const cancelNotifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.eventType, 'LESSON_CANCELLED'));
    const cancelRecipients = cancelNotifs.map((n) => n.recipientUserId).sort();
    expect(cancelRecipients).toEqual([learnerUserId, instBUserId, parentUserId].sort());
  });

  it('NOT-02: Next-day reminder job targets active tomorrow IST lessons only and deduplicates', async () => {
    const tomorrowIst = addDaysIst(1);

    const [activeTomorrow] = await db
      .insert(lessons)
      .values({
        branchId,
        enrolmentId,
        learnerId,
        instructorId: instAId,
        vehicleId: veh1Id,
        entitlementType: 'PRACTICAL',
        startsAt: new Date(`${tomorrowIst}T10:00:00+05:30`),
        endsAt: new Date(`${tomorrowIst}T10:45:00+05:30`),
        status: 'SCHEDULED',
      })
      .returning();

    const [cancelledTomorrow] = await db
      .insert(lessons)
      .values({
        branchId,
        enrolmentId,
        learnerId,
        instructorId: instBId,
        vehicleId: veh2Id,
        entitlementType: 'PRACTICAL',
        startsAt: new Date(`${tomorrowIst}T11:00:00+05:30`),
        endsAt: new Date(`${tomorrowIst}T11:45:00+05:30`),
        status: 'CANCELLED',
      })
      .returning();

    // Non-admin blocked
    const recRun = await recUser.agent
      .post('/api/v1/notifications/dispatch-reminders')
      .set('X-CSRF-Token', recUser.csrfToken);
    expect(recRun.status).toBe(403);

    // First dispatch
    const run1 = await adminUser.agent
      .post('/api/v1/notifications/dispatch-reminders')
      .set('X-CSRF-Token', adminUser.csrfToken);
    expect(run1.status).toBe(200);
    expect(run1.body.data.targetDateIst).toBe(tomorrowIst);
    expect(run1.body.data.activeLessonsScanned).toBe(1);
    expect(run1.body.data.createdCount).toBe(2); // learner + schedule-consented parent

    const reminders = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.eventType, 'LESSON_REMINDER_NEXT_DAY'),
        ),
      );
    expect(reminders.every((r) => r.dedupKey.includes(activeTomorrow!.id))).toBe(true);
    expect(reminders.some((r) => r.dedupKey.includes(cancelledTomorrow!.id))).toBe(false);

    // Second dispatch -> zero duplicates
    const run2 = await adminUser.agent
      .post('/api/v1/notifications/dispatch-reminders')
      .set('X-CSRF-Token', adminUser.csrfToken);
    expect(run2.status).toBe(200);
    expect(run2.body.data.createdCount).toBe(0);
    expect(run2.body.data.skippedDuplicatesCount).toBe(2);
  });
});
