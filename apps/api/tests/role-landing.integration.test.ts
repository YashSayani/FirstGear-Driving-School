import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import request from 'supertest';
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
  branches,
  courseEntitlements,
  courses,
  documents,
  enquiries,
  enrolments,
  entitlementLedger,
  guardianLinks,
  instructors,
  invoices,
  learners,
  lessonRecords,
  lessons,
  payments,
  permissions,
  rolePermissions,
  roles,
  rtoCases,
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

function todayIstIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const TEST_PASSWORD = 'RoleTestPassword123!';

interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Role landing screens, multi-role & forced temp password (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-qa-home-uploads-'));
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: dbUrl,
    CORS_ORIGIN: 'http://localhost:5173',
    UPLOAD_DIR: tempUploadDir,
  });
  const { pool, db } = createDatabase(dbUrl);
  const app = createApp({ env, db, logger: createLogger('silent') });

  let childAId: string;
  let childBId: string;
  let unlinkedLearnerId: string;

  async function loginAs(email: string, password = TEST_PASSWORD): Promise<AuthedAgent> {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/login').send({ email, password });
    if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
    return { agent, csrfToken: res.body.csrfToken as string };
  }

  beforeAll(async () => {
    const dbCheck = await pool.query('SELECT current_database() AS db');
    const activeDb = String(dbCheck.rows[0]?.db ?? '');
    if (!activeDb.endsWith('_test')) throw new Error(`ABORT: non-test DB "${activeDb}"`);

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
      .values({ code: 'RL-MAIN', name: 'RL Main', timezone: 'Asia/Kolkata', isActive: true })
      .returning();
    const branchId = branch!.id;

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

    const pwHash = await hashPassword(TEST_PASSWORD);
    async function mkUser(
      email: string,
      fullName: string,
      roleCodes: RoleCode[],
      mustChangePassword = false,
    ) {
      const [u] = await db
        .insert(users)
        .values({ email, fullName, passwordHash: pwHash, isActive: true, mustChangePassword })
        .returning();
      for (const rc of roleCodes) {
        await db.insert(userRoles).values({ userId: u!.id, roleId: roleIdByCode.get(rc)! });
      }
      await db.insert(userBranchMemberships).values({ userId: u!.id, branchId, isDefault: true });
      return u!;
    }

    const admin = await mkUser('admin@rl.test', 'RL Admin', [ROLES.ADMIN]);
    await mkUser('desk@rl.test', 'RL Desk', [ROLES.RECEPTIONIST]);
    const instU = await mkUser('inst@rl.test', 'RL Instructor', [ROLES.INSTRUCTOR]);
    await mkUser('multi@rl.test', 'RL Multi', [ROLES.ADMIN, ROLES.INSTRUCTOR]);
    await mkUser('temp@rl.test', 'RL Temp', [ROLES.RECEPTIONIST], true);
    const lrnEnrolledU = await mkUser('learner1@rl.test', 'Enrolled Learner', [ROLES.LEARNER]);
    const lrnNewU = await mkUser('learner2@rl.test', 'New Learner', [ROLES.LEARNER]);
    const parentMultiU = await mkUser('parent.multi@rl.test', 'Parent Multi', [ROLES.PARENT]);
    const parentRevokedU = await mkUser('parent.revoked@rl.test', 'Parent Revoked', [ROLES.PARENT]);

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

    const [veh] = await db
      .insert(vehicles)
      .values({
        branchId,
        registrationNumber: 'MH-12-RL-0001',
        vehicleCategory: 'CAR',
        makeModel: 'Swift RL',
        status: 'AVAILABLE',
      })
      .returning();

    const [course] = await db
      .insert(courses)
      .values({
        branchId,
        code: 'CAR-RL',
        name: 'Car RL',
        vehicleCategory: 'CAR',
        basePricePaise: 750000,
        lessonDurationMinutes: 45,
        isActive: true,
      })
      .returning();
    await db
      .insert(courseEntitlements)
      .values({ courseId: course!.id, entitlementType: 'PRACTICAL', quantity: 20 });

    const [l1] = await db
      .insert(learners)
      .values({
        branchId,
        userId: lrnEnrolledU.id,
        learnerCode: 'FGRL-001',
        fullName: 'Child Alpha',
        phone: '9000001001',
      })
      .returning();
    const [l2] = await db
      .insert(learners)
      .values({
        branchId,
        userId: lrnNewU.id,
        learnerCode: 'FGRL-002',
        fullName: 'Child Beta',
        phone: '9000001002',
      })
      .returning();
    const [l3] = await db
      .insert(learners)
      .values({
        branchId,
        learnerCode: 'FGRL-003',
        fullName: 'Unlinked Learner',
        phone: '9000001003',
      })
      .returning();
    childAId = l1!.id;
    childBId = l2!.id;
    unlinkedLearnerId = l3!.id;

    // Parent Multi: Child A (NO payment consent), Child B (WITH payment consent)
    await db.insert(guardianLinks).values([
      {
        branchId,
        learnerId: childAId,
        guardianUserId: parentMultiU.id,
        relationship: 'Mother',
        canViewSchedule: true,
        canViewProgress: true,
        canViewPayments: false,
        consentNotes: 'Schedule + progress only',
      },
      {
        branchId,
        learnerId: childBId,
        guardianUserId: parentMultiU.id,
        relationship: 'Mother',
        canViewSchedule: true,
        canViewProgress: false,
        canViewPayments: true,
        consentNotes: 'Includes payment consent',
      },
      {
        branchId,
        learnerId: childAId,
        guardianUserId: parentRevokedU.id,
        relationship: 'Uncle',
        canViewSchedule: true,
        canViewProgress: true,
        canViewPayments: true,
        consentNotes: 'Revoked',
        revokedAt: new Date(),
      },
    ]);

    const [enrA] = await db
      .insert(enrolments)
      .values({
        branchId,
        learnerId: childAId,
        courseId: course!.id,
        courseCodeSnapshot: 'CAR-RL',
        courseNameSnapshot: 'Car RL',
        vehicleCategorySnapshot: 'CAR',
        agreedPricePaise: 750000,
        lessonDurationMinutesSnapshot: 45,
        status: 'ACTIVE',
        createdByUserId: admin.id,
      })
      .returning();
    await db.insert(entitlementLedger).values([
      {
        branchId,
        enrolmentId: enrA!.id,
        entitlementType: 'PRACTICAL',
        delta: 20,
        reason: 'COURSE_PURCHASE',
        referenceType: 'enrolment',
        referenceId: enrA!.id,
        idempotencyKey: `rl-grant-${enrA!.id}`,
        actorUserId: admin.id,
      },
      {
        branchId,
        enrolmentId: enrA!.id,
        entitlementType: 'PRACTICAL',
        delta: -3,
        reason: 'LESSON_COMPLETED',
        referenceType: 'enrolment',
        referenceId: enrA!.id,
        idempotencyKey: `rl-used-${enrA!.id}`,
        actorUserId: admin.id,
      },
    ]);

    // Pending doc & RTO case for Child A
    await db.insert(documents).values({
      branchId,
      learnerId: childAId,
      documentType: 'ID_PROOF',
      originalFilename: 'id.pdf',
      storageKey: `rl-doc-${childAId}`,
      mimeType: 'application/pdf',
      sizeBytes: 1234,
      status: 'PENDING',
    });
    await db.insert(rtoCases).values({
      branchId,
      learnerId: childAId,
      licenceStatus: 'ISSUED',
      expiryDate: '2027-06-30',
    });

    // Invoice + partial payment for Child A & Child B
    const [invA] = await db
      .insert(invoices)
      .values({
        branchId,
        invoiceNumber: 'RL-INV-A',
        learnerId: childAId,
        currency: 'INR',
        subtotalPaise: 750000,
        taxPaise: 0,
        totalPaise: 750000,
        createdByUserId: admin.id,
      })
      .returning();
    await db.insert(payments).values({
      branchId,
      invoiceId: invA!.id,
      learnerId: childAId,
      receiptNumber: 'RL-RCP-A',
      amountPaise: 250000,
      currency: 'INR',
      method: 'UPI',
      idempotencyKey: 'rl-pay-a',
      recordedByUserId: admin.id,
    });
    await db.insert(invoices).values({
      branchId,
      invoiceNumber: 'RL-INV-B',
      learnerId: childBId,
      currency: 'INR',
      subtotalPaise: 400000,
      taxPaise: 0,
      totalPaise: 400000,
      createdByUserId: admin.id,
    });

    // Previous completed lesson with notes (yesterday) + today lesson with pickup address
    const today = todayIstIso();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [prevLesson] = await db
      .insert(lessons)
      .values({
        branchId,
        enrolmentId: enrA!.id,
        learnerId: childAId,
        instructorId: inst!.id,
        vehicleId: veh!.id,
        entitlementType: 'PRACTICAL',
        startsAt: yesterday,
        endsAt: new Date(yesterday.getTime() + 45 * 60_000),
        status: 'COMPLETED',
        sessionConsumed: true,
      })
      .returning();
    await db.insert(lessonRecords).values({
      lessonId: prevLesson!.id,
      branchId,
      learnerId: childAId,
      instructorId: inst!.id,
      attendanceStatus: 'PRESENT',
      outcome: 'COMPLETED',
      notes: 'Practised smooth turns.',
      privateNotes: 'INTERNAL: coach clutch timing.',
    });

    // Today's active lesson for instructor + front desk
    await db.insert(lessons).values({
      branchId,
      enrolmentId: enrA!.id,
      learnerId: childAId,
      instructorId: inst!.id,
      vehicleId: veh!.id,
      entitlementType: 'PRACTICAL',
      startsAt: new Date(`${today}T14:00:00+05:30`),
      endsAt: new Date(`${today}T14:45:00+05:30`),
      status: 'SCHEDULED',
      pickupAddress: 'FC Road Gate 2',
    });

    // Follow-up due today for Front Desk
    await db.insert(enquiries).values({
      branchId,
      fullName: 'Due Lead',
      phone: '9999900001',
      source: 'WALK_IN',
      status: 'NEW',
      followUpDate: today,
    });
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('forces temporary-password user to change password before calling any protected route', async () => {
    const temp = await loginAs('temp@rl.test');
    const me1 = await temp.agent.get('/api/v1/auth/me');
    expect(me1.status).toBe(200);
    expect(me1.body.user.mustChangePassword).toBe(true);

    const blocked = await temp.agent.get('/api/v1/home/front-desk');
    expect(blocked.status).toBe(403);
    expect(blocked.body?.error?.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const changed = await temp.agent
      .post('/api/v1/auth/change-password')
      .set('X-CSRF-Token', temp.csrfToken)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'BrandNewPassword123!' });
    expect(changed.status).toBe(200);
    expect(changed.body.user.mustChangePassword).toBe(false);

    const allowed = await temp.agent.get('/api/v1/home/front-desk');
    expect(allowed.status).toBe(200);
  });

  it('returns real learner home data and clean no-enrolment state', async () => {
    const enrolled = await loginAs('learner1@rl.test');
    const res1 = await enrolled.agent.get('/api/v1/home/learner');
    expect(res1.status).toBe(200);
    expect(res1.body.data.enrolled).toBe(true);
    expect(res1.body.data.balances[0]).toMatchObject({ purchased: 20, consumed: 3, available: 17 });
    expect(res1.body.data.pendingDocumentsCount).toBe(1);
    expect(res1.body.data.outstandingBalancePaise).toBe(500000);
    expect(res1.body.data.licenceStatus).toBe('ISSUED');
    expect(res1.body.data.canSelfBook).toBe(true);

    const newLrn = await loginAs('learner2@rl.test');
    const res2 = await newLrn.agent.get('/api/v1/home/learner');
    expect(res2.status).toBe(200);
    expect(res2.body.data.enrolled).toBe(false);
    expect(res2.body.data.canSelfBook).toBe(false);
  });

  it('enforces parent child picker, consent-gated payments, private notes stripping, and revoked state', async () => {
    const parent = await loginAs('parent.multi@rl.test');
    const resA = await parent.agent.get(`/api/v1/home/parent?learnerId=${childAId}`);
    expect(resA.status).toBe(200);
    expect(resA.body.data.children).toHaveLength(2);
    expect(resA.body.data.payments).toBeNull(); // canViewPayments=false
    expect(resA.body.data.recentProgress[0].privateNotes).toBeNull();
    expect(resA.body.data.recentProgress[0].notes).toBe('Practised smooth turns.');

    const resB = await parent.agent.get(`/api/v1/home/parent?learnerId=${childBId}`);
    expect(resB.status).toBe(200);
    expect(resB.body.data.payments).toMatchObject({
      billedPaise: 400000,
      paidPaise: 0,
      outstandingPaise: 400000,
    });

    const unlinked = await parent.agent.get(`/api/v1/home/parent?learnerId=${unlinkedLearnerId}`);
    expect(unlinked.status).toBe(403);

    const revoked = await loginAs('parent.revoked@rl.test');
    const revRes = await revoked.agent.get('/api/v1/home/parent');
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.status).toBe('NO_ACTIVE_LINK');
    expect(revRes.body.data.children).toHaveLength(0);
    expect(revRes.body.data.nextLesson).toBeNull();
  });

  it('returns instructor today schedule with pickup and last practice notes, and front desk queues', async () => {
    const inst = await loginAs('inst@rl.test');
    const instRes = await inst.agent.get('/api/v1/home/instructor');
    expect(instRes.status).toBe(200);
    expect(instRes.body.data.nextLesson.pickupAddress).toBe('FC Road Gate 2');
    expect(instRes.body.data.nextLesson.lastPracticeNotes).toContain('INTERNAL');

    const desk = await loginAs('desk@rl.test');
    const deskRes = await desk.agent.get('/api/v1/home/front-desk');
    expect(deskRes.status).toBe(200);
    expect(deskRes.body.data.todayLessons).toHaveLength(1);
    expect(deskRes.body.data.followUpsDueCount).toBe(1);
    expect(deskRes.body.data.pendingDocumentsCount).toBe(1);
    expect(deskRes.body.data.paymentsDueAmountPaise).toBe(900000); // 500000 + 400000

    const multi = await loginAs('multi@rl.test');
    expect(multi.agent).toBeTruthy();
    const multiMe = await multi.agent.get('/api/v1/auth/me');
    expect(multiMe.body.user.roles.sort()).toEqual(['ADMIN', 'INSTRUCTOR']);
  });
});
