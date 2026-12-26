import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import request from 'supertest';
import { eq } from 'drizzle-orm';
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
  enquiries,
  enrolments,
  entitlementLedger,
  guardianLinks,
  instructors,
  invoices,
  learners,
  lessons,
  payments,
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

const TEST_PASSWORD = 'QaTestPassword123!';

interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Phase 3 missing features integration tests (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-qa-p3-uploads-'));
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
  let instUser: AuthedAgent;
  let learnerUser: AuthedAgent;
  let parentUser: AuthedAgent;

  let learnerId: string;
  let enrolmentId: string;
  let instId: string;
  let vehId: string;
  let lessonId: string;
  let enquiryId: string;
  let day2: string;

  async function loginAs(email: string): Promise<AuthedAgent> {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/login').send({ email, password: TEST_PASSWORD });
    if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status}`);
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
      .values({ code: 'P3-MAIN', name: 'P3 Main', timezone: 'Asia/Kolkata', isActive: true })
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

    const admin = await mkUser('admin@p3.test', 'P3 Admin', ROLES.ADMIN);
    const instU = await mkUser('inst@p3.test', 'P3 Instructor', ROLES.INSTRUCTOR);
    const lrnU = await mkUser('learner@p3.test', 'P3 Learner', ROLES.LEARNER);
    const parentU = await mkUser('parent@p3.test', 'P3 Parent', ROLES.PARENT);

    const [inst] = await db
      .insert(instructors)
      .values({
        branchId,
        userId: instU.id,
        employmentStatus: 'ACTIVE',
        shift: 'MORNING',
        vehicleCategories: ['CAR', 'TWO_WHEELER'],
        isActive: true,
      })
      .returning();
    instId = inst!.id;

    const [veh] = await db
      .insert(vehicles)
      .values({
        branchId,
        registrationNumber: 'MH-12-P3-0001',
        vehicleCategory: 'CAR',
        makeModel: 'Swift P3',
        status: 'AVAILABLE',
      })
      .returning();
    vehId = veh!.id;

    const [course] = await db
      .insert(courses)
      .values({
        branchId,
        code: 'CAR-LEARNER',
        name: 'Car Learner',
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
        learnerCode: 'FGP3-001',
        fullName: 'Learner P3',
        phone: '9000000301',
      })
      .returning();
    learnerId = lrn!.id;

    await db.insert(guardianLinks).values({
      branchId,
      learnerId,
      guardianUserId: parentU.id,
      relationship: 'Mother',
      canViewSchedule: true,
      canViewProgress: true,
      canViewPayments: false,
      consentNotes: 'P3 consent',
    });

    const [enr] = await db
      .insert(enrolments)
      .values({
        branchId,
        learnerId,
        courseId: course!.id,
        courseCodeSnapshot: 'CAR-LEARNER',
        courseNameSnapshot: 'Car Learner',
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

    const [enq] = await db
      .insert(enquiries)
      .values({
        branchId,
        fullName: 'Trial Prospect',
        phone: '9888877777',
        source: 'WALK_IN',
        status: 'NEW',
      })
      .returning();
    enquiryId = enq!.id;

    // Seed two dated payments for REP-03 filter verification
    const [inv] = await db
      .insert(invoices)
      .values({
        branchId,
        invoiceNumber: 'P3-INV-01',
        learnerId,
        currency: 'INR',
        subtotalPaise: 500000,
        taxPaise: 0,
        totalPaise: 500000,
        createdByUserId: admin.id,
      })
      .returning();

    await db.insert(payments).values([
      {
        branchId,
        invoiceId: inv!.id,
        learnerId,
        receiptNumber: 'P3-RCP-JAN',
        amountPaise: 150000,
        currency: 'INR',
        method: 'UPI',
        idempotencyKey: 'p3-pay-jan',
        paidAt: new Date('2026-01-15T10:00:00+05:30'),
        recordedByUserId: admin.id,
      },
      {
        branchId,
        invoiceId: inv!.id,
        learnerId,
        receiptNumber: 'P3-RCP-FEB',
        amountPaise: 250000,
        currency: 'INR',
        method: 'CASH',
        idempotencyKey: 'p3-pay-feb',
        paidAt: new Date('2026-02-15T10:00:00+05:30'),
        recordedByUserId: admin.id,
      },
    ]);

    day2 = addDaysIst(2);
    adminUser = await loginAs('admin@p3.test');
    instUser = await loginAs('inst@p3.test');
    learnerUser = await loginAs('learner@p3.test');
    parentUser = await loginAs('parent@p3.test');
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('BOOK-14 & PROG-01: Saves instructor preference and hides privateNotes from learner and parent', async () => {
    const bookRes = await adminUser.agent
      .post('/api/v1/lessons')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        enrolmentId,
        instructorId: instId,
        vehicleId: vehId,
        entitlementType: 'PRACTICAL',
        startsAt: `${day2}T09:00:00+05:30`,
        preferredInstructorNote: 'Woman instructor preferred (not guaranteed)',
      });
    expect(bookRes.status).toBe(201);
    lessonId = bookRes.body.data.id as string;

    const listRes = await adminUser.agent.get('/api/v1/lessons');
    const booked = listRes.body.data.find((l: { id: string }) => l.id === lessonId);
    expect(booked.preferredInstructorNote).toBe('Woman instructor preferred (not guaranteed)');

    // Instructor saves both visible notes and privateNotes
    const recRes = await instUser.agent
      .put(`/api/v1/lessons/${lessonId}/record`)
      .set('X-CSRF-Token', instUser.csrfToken)
      .send({
        attendanceStatus: 'PRESENT',
        outcome: 'COMPLETED',
        notes: 'Good clutch balance today.',
        privateNotes: 'INTERNAL: learner nervous on slopes — follow up carefully.',
        skills: [{ skillCode: 'STEERING', rating: 4 }],
      });
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.privateNotes).toContain('INTERNAL');

    // Admin & Instructor see privateNotes
    const adminProg = await adminUser.agent.get(`/api/v1/learners/${learnerId}/progress`);
    expect(adminProg.status).toBe(200);
    expect(adminProg.body.data.records[0].privateNotes).toContain('INTERNAL');

    // Learner & Parent MUST NEVER receive privateNotes!
    const lrnProg = await learnerUser.agent.get(`/api/v1/learners/${learnerId}/progress`);
    expect(lrnProg.status).toBe(200);
    expect(lrnProg.body.data.records[0].notes).toBe('Good clutch balance today.');
    expect(lrnProg.body.data.records[0].privateNotes).toBeNull();

    const parentProg = await parentUser.agent.get(`/api/v1/learners/${learnerId}/progress`);
    expect(parentProg.status).toBe(200);
    expect(parentProg.body.data.records[0].privateNotes).toBeNull();

    const lrnRec = await learnerUser.agent.get(`/api/v1/lessons/${lessonId}/record`);
    expect(lrnRec.status).toBe(200);
    expect(lrnRec.body.data.privateNotes).toBeNull();
  });

  it('LEAD-06: Books trial lesson from enquiry without enrolment and keeps trial fee Policy pending', async () => {
    const trialRes = await adminUser.agent
      .post(`/api/v1/enquiries/${enquiryId}/trial`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        instructorId: instId,
        vehicleId: vehId,
        startsAt: `${day2}T11:00:00+05:30`,
        durationMinutes: 30,
        notes: 'First scooter/car trial',
      });
    expect(trialRes.status).toBe(201);
    expect(trialRes.body.data.isTrial).toBe(true);
    expect(trialRes.body.data.enrolmentId).toBeNull();
    expect(trialRes.body.data.trialFeeStatus).toBe('POLICY_PENDING');

    const [updatedEnq] = await db.select().from(enquiries).where(eq(enquiries.id, enquiryId));
    expect(updatedEnq?.status).toBe('TRIAL_SCHEDULED');

    const listRes = await adminUser.agent.get('/api/v1/lessons');
    const trialRow = listRes.body.data.find((l: { id: string }) => l.id === trialRes.body.data.id);
    expect(trialRow?.isTrial).toBe(true);
    expect(trialRow?.learnerName).toBe('Trial Prospect');
  });

  it('REP-03: Date range filter accurately scopes overview and CSV export in IST', async () => {
    const janRes = await adminUser.agent.get(
      '/api/v1/reports/overview?dateFrom=2026-01-01&dateTo=2026-01-31',
    );
    expect(janRes.status).toBe(200);
    expect(janRes.body.data.finance.grossCollectedPaise).toBe(150000);

    const febCsv = await adminUser.agent.get(
      '/api/v1/reports/export?type=payments&dateFrom=2026-02-01&dateTo=2026-02-28',
    );
    expect(febCsv.status).toBe(200);
    expect(febCsv.text).toContain('P3-RCP-FEB');
    expect(febCsv.text).not.toContain('P3-RCP-JAN');
  });

  it('NFR-04: Opening-balance import supports dryRun, atomic rollback on error, and clean commit', async () => {
    // 1. Dry run — zero rows written
    const dryRes = await adminUser.agent
      .post('/api/v1/admin/import-opening-balances')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        dryRun: true,
        rows: [
          {
            learnerCode: 'OB-001',
            fullName: 'Imported One',
            phone: '9111111111',
            courseCode: 'CAR-LEARNER',
            openingRemainingSessions: 8,
            openingBilledPaise: 750000,
            openingPaidPaise: 300000,
          },
        ],
      });
    expect(dryRes.status).toBe(200);
    expect(dryRes.body.data.committed).toBe(false);
    expect(dryRes.body.data.totals.outstandingPaise).toBe(450000);
    const checkDry = await db.select().from(learners).where(eq(learners.learnerCode, 'OB-001'));
    expect(checkDry).toHaveLength(0);

    // 2. Invalid second row -> atomic rollback (first valid row NOT saved!)
    const badRes = await adminUser.agent
      .post('/api/v1/admin/import-opening-balances')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        dryRun: false,
        rows: [
          {
            learnerCode: 'OB-001',
            fullName: 'Imported One',
            phone: '9111111111',
            courseCode: 'CAR-LEARNER',
            openingRemainingSessions: 8,
            openingBilledPaise: 750000,
            openingPaidPaise: 300000,
          },
          {
            learnerCode: 'OB-BAD',
            fullName: 'Bad Course',
            phone: '9222222222',
            courseCode: 'NO-SUCH-COURSE',
            openingRemainingSessions: 5,
            openingBilledPaise: 500000,
            openingPaidPaise: 0,
          },
        ],
      });
    expect(badRes.status).toBe(400);
    expect(badRes.body.data.committed).toBe(false);
    expect(badRes.body.data.errors).toHaveLength(1);
    const checkRollback = await db.select().from(learners).where(eq(learners.learnerCode, 'OB-001'));
    expect(checkRollback).toHaveLength(0);

    // 3. Valid commit reconciles learners, sessions, billed, paid
    const okRes = await adminUser.agent
      .post('/api/v1/admin/import-opening-balances')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        dryRun: false,
        rows: [
          {
            learnerCode: 'OB-001',
            fullName: 'Imported One',
            phone: '9111111111',
            courseCode: 'CAR-LEARNER',
            openingRemainingSessions: 8,
            openingBilledPaise: 750000,
            openingPaidPaise: 300000,
          },
        ],
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.committed).toBe(true);
    const [importedLearner] = await db
      .select()
      .from(learners)
      .where(eq(learners.learnerCode, 'OB-001'));
    expect(importedLearner).toBeTruthy();

    const importedLessons = await db
      .select()
      .from(lessons)
      .where(eq(lessons.learnerId, importedLearner!.id));
    expect(importedLessons).toHaveLength(0);
  });

  it('Enquiries: Rejects past follow-up dates on create, follow-up, and PATCH change while allowing today or unchanged overdue', async () => {
    const yesterday = addDaysIst(-1);
    const today = addDaysIst(0);

    // 1. Create with past date -> 400
    const badCreate = await adminUser.agent
      .post('/api/v1/enquiries')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        fullName: 'Past Date Prospect',
        phone: '9822001122',
        source: 'CALL',
        followUpDate: yesterday,
      });
    expect(badCreate.status).toBe(400);
    expect(badCreate.body.error.code).toBe('VALIDATION_ERROR');
    expect(badCreate.body.error.fieldErrors?.followUpDate).toMatch(/past/i);

    // 2. Create with today -> 201
    const okCreate = await adminUser.agent
      .post('/api/v1/enquiries')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        fullName: 'Today Date Prospect',
        phone: '9822001133',
        source: 'WALK_IN',
        followUpDate: today,
      });
    expect(okCreate.status).toBe(201);
    const createdId = okCreate.body.data.id as string;

    // 3. PATCH changing followUpDate to yesterday -> 400
    const badPatch = await adminUser.agent
      .patch(`/api/v1/enquiries/${createdId}`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ followUpDate: yesterday });
    expect(badPatch.status).toBe(400);
    expect(badPatch.body.error.code).toBe('VALIDATION_ERROR');

    // 4. Follow-up with past nextFollowUpDate -> 400
    const badFollowup = await adminUser.agent
      .post(`/api/v1/enquiries/${createdId}/followups`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ outcome: 'Left voicemail', nextFollowUpDate: yesterday });
    expect(badFollowup.status).toBe(400);
    expect(badFollowup.body.error.code).toBe('VALIDATION_ERROR');
    expect(badFollowup.body.error.fieldErrors?.nextFollowUpDate).toMatch(/past/i);

    // 5. Follow-up with today -> 201
    const okFollowup = await adminUser.agent
      .post(`/api/v1/enquiries/${createdId}/followups`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ outcome: 'Requested evening callback', nextFollowUpDate: today });
    expect(okFollowup.status).toBe(201);

    // 6. Existing overdue enquiry: updating notes without changing followUpDate -> 200
    await db
      .update(enquiries)
      .set({ followUpDate: yesterday })
      .where(eq(enquiries.id, createdId));
    const okOverdueNotes = await adminUser.agent
      .patch(`/api/v1/enquiries/${createdId}`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ notes: 'Follow-up pending from yesterday' });
    expect(okOverdueNotes.status).toBe(200);

    // Cleanup created test enquiry (followups cascade)
    await db.delete(enquiries).where(eq(enquiries.id, createdId));
  });
});
