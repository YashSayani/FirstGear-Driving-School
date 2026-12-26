import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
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
  branches,
  courseEntitlements,
  courses,
  documents,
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
  rtoCases,
  userBranchMemberships,
  userRoles,
  users,
  vehicles,
} from '../src/db/schema/index.js';
import { createLogger } from '../src/lib/logger.js';
import { hashPassword } from '../src/lib/security.js';
import { createLocalFileStorage } from '../src/lib/storage.js';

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

const TEST_PASSWORD = 'QaTestPassword123!';

interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Phase 1 critical security & financial integration tests (firstgear_test)', () => {
  const dbUrl = getTestDbUrl();
  const tempUploadDir = mkdtempSync(resolve(tmpdir(), 'fg-qa-uploads-'));
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: dbUrl,
    CORS_ORIGIN: 'http://localhost:5173',
    UPLOAD_DIR: tempUploadDir,
  });
  const { pool, db } = createDatabase(dbUrl);
  const app = createApp({ env, db, logger: createLogger('silent') });
  const storage = createLocalFileStorage(tempUploadDir);

  let branchId: string;
  let adminUser: AuthedAgent;
  let learnerAUser: AuthedAgent;
  let instAUser: AuthedAgent;
  let instBUser: AuthedAgent;
  let parentUser: AuthedAgent;

  let learnerAId: string;
  let learnerBId: string;
  let docAId: string;
  let docBId: string;
  let enrolmentAId: string;
  let instAId: string;
  let veh1Id: string;
  let veh2Id: string;
  let invoiceAId: string;
  let invoiceBId: string;
  let paymentAId: string;
  let futureLessonId: string;
  let recordLessonId: string;

  async function loginAs(email: string): Promise<AuthedAgent> {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/login').send({ email, password: TEST_PASSWORD });
    if (res.status !== 200) {
      throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
    }
    return { agent, csrfToken: res.body.csrfToken as string };
  }

  beforeAll(async () => {
    // Safety assertion against ever running on non-test DB
    const dbCheck = await pool.query('SELECT current_database() AS db');
    const activeDb = String(dbCheck.rows[0]?.db ?? '');
    if (!activeDb.endsWith('_test')) {
      throw new Error(`ABORT: connected to non-test DB "${activeDb}"!`);
    }

    // Truncate cleanly inside firstgear_test only (CASCADE resets test fixture deterministically)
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
        role_permissions, permissions, roles, school_settings, users, branches
      CASCADE
    `);

    const [branch] = await db
      .insert(branches)
      .values({ code: 'QA-MAIN', name: 'QA Main', timezone: 'Asia/Kolkata', isActive: true })
      .returning();
    branchId = branch!.id;

    // Seed permissions & roles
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
      await db
        .insert(userBranchMemberships)
        .values({ userId: u!.id, branchId, isDefault: true });
      return u!;
    }

    const admin = await mkUser('admin@qa.test', 'QA Admin', ROLES.ADMIN);
    const instAU = await mkUser('insta@qa.test', 'Instructor A', ROLES.INSTRUCTOR);
    const instBU = await mkUser('instb@qa.test', 'Instructor B', ROLES.INSTRUCTOR);
    const lrnAU = await mkUser('learnera@qa.test', 'Learner A User', ROLES.LEARNER);
    const lrnBU = await mkUser('learnerb@qa.test', 'Learner B User', ROLES.LEARNER);
    const parentU = await mkUser('parent@qa.test', 'Parent User', ROLES.PARENT);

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
    const [_instB] = await db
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

    const [v1] = await db
      .insert(vehicles)
      .values({
        branchId,
        registrationNumber: 'MH-12-QA-0001',
        vehicleCategory: 'CAR',
        makeModel: 'Swift QA 1',
        status: 'AVAILABLE',
      })
      .returning();
    const [v2] = await db
      .insert(vehicles)
      .values({
        branchId,
        registrationNumber: 'MH-12-QA-0002',
        vehicleCategory: 'CAR',
        makeModel: 'Swift QA 2',
        status: 'AVAILABLE',
      })
      .returning();
    veh1Id = v1!.id;
    veh2Id = v2!.id;

    const [course] = await db
      .insert(courses)
      .values({
        branchId,
        code: 'CAR-QA',
        name: 'Car QA',
        vehicleCategory: 'CAR',
        basePricePaise: 750000,
        lessonDurationMinutes: 45,
        isActive: true,
      })
      .returning();
    await db
      .insert(courseEntitlements)
      .values({ courseId: course!.id, entitlementType: 'PRACTICAL', quantity: 20 });

    const [lrnA] = await db
      .insert(learners)
      .values({
        branchId,
        userId: lrnAU.id,
        learnerCode: 'FGQA-001',
        fullName: 'Learner Alpha',
        phone: '9000000001',
      })
      .returning();
    const [lrnB] = await db
      .insert(learners)
      .values({
        branchId,
        userId: lrnBU.id,
        learnerCode: 'FGQA-002',
        fullName: 'Learner Beta',
        phone: '9000000002',
      })
      .returning();
    learnerAId = lrnA!.id;
    learnerBId = lrnB!.id;

    // Parent actively linked to A (no payment consent), REVOKED link to B!
    await db.insert(guardianLinks).values([
      {
        branchId,
        learnerId: learnerAId,
        guardianUserId: parentU.id,
        relationship: 'Mother',
        canViewSchedule: true,
        canViewProgress: true,
        canViewPayments: false,
        consentNotes: 'Signed consent QA A',
      },
      {
        branchId,
        learnerId: learnerBId,
        guardianUserId: parentU.id,
        relationship: 'Father',
        canViewSchedule: true,
        canViewProgress: true,
        canViewPayments: true,
        consentNotes: 'Revoked consent QA B',
        revokedAt: new Date(),
      },
    ]);

    const [enrA] = await db
      .insert(enrolments)
      .values({
        branchId,
        learnerId: learnerAId,
        courseId: course!.id,
        courseCodeSnapshot: 'CAR-QA',
        courseNameSnapshot: 'Car QA',
        vehicleCategorySnapshot: 'CAR',
        agreedPricePaise: 750000,
        lessonDurationMinutesSnapshot: 45,
        status: 'ACTIVE',
        createdByUserId: admin.id,
      })
      .returning();
    enrolmentAId = enrA!.id;
    await db.insert(entitlementLedger).values({
      branchId,
      enrolmentId: enrolmentAId,
      entitlementType: 'PRACTICAL',
      delta: 20,
      reason: 'COURSE_PURCHASE',
      referenceType: 'enrolment',
      referenceId: enrolmentAId,
      idempotencyKey: `enr:${enrolmentAId}:grant`,
      actorUserId: admin.id,
    });

    // Save real PDF files in temp upload dir
    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF');
    const savedA = await storage.save({ buffer: pdfBytes, mimeType: 'application/pdf', originalFilename: 'a.pdf' });
    const savedB = await storage.save({ buffer: pdfBytes, mimeType: 'application/pdf', originalFilename: 'b.pdf' });
    const [dA] = await db
      .insert(documents)
      .values({
        branchId,
        learnerId: learnerAId,
        documentType: 'ID_PROOF',
        originalFilename: 'a.pdf',
        storageKey: savedA.storageKey,
        mimeType: 'application/pdf',
        sizeBytes: savedA.sizeBytes,
        status: 'PENDING',
        uploadedByUserId: lrnAU.id,
      })
      .returning();
    const [dB] = await db
      .insert(documents)
      .values({
        branchId,
        learnerId: learnerBId,
        documentType: 'ID_PROOF',
        originalFilename: 'b.pdf',
        storageKey: savedB.storageKey,
        mimeType: 'application/pdf',
        sizeBytes: savedB.sizeBytes,
        status: 'PENDING',
        uploadedByUserId: lrnBU.id,
      })
      .returning();
    docAId = dA!.id;
    docBId = dB!.id;

    // Seed RTO cases for A & B
    await db.insert(rtoCases).values([
      { branchId, learnerId: learnerAId, licenceStatus: 'APPLIED' },
      { branchId, learnerId: learnerBId, licenceStatus: 'ISSUED' },
    ]);

    // Invoices & payments
    const [invA] = await db
      .insert(invoices)
      .values({
        branchId,
        invoiceNumber: 'QA-INV-A',
        learnerId: learnerAId,
        currency: 'INR',
        subtotalPaise: 500000,
        taxPaise: 0,
        totalPaise: 500000,
        createdByUserId: admin.id,
      })
      .returning();
    const [invB] = await db
      .insert(invoices)
      .values({
        branchId,
        invoiceNumber: 'QA-INV-B',
        learnerId: learnerBId,
        currency: 'INR',
        subtotalPaise: 500000,
        taxPaise: 0,
        totalPaise: 500000,
        createdByUserId: admin.id,
      })
      .returning();
    invoiceAId = invA!.id;
    invoiceBId = invB!.id;

    const [payA] = await db
      .insert(payments)
      .values({
        branchId,
        invoiceId: invoiceAId,
        learnerId: learnerAId,
        receiptNumber: 'QA-RCP-A',
        amountPaise: 200000,
        currency: 'INR',
        method: 'UPI',
        idempotencyKey: `qa-seed-pay-${randomUUID()}`,
        recordedByUserId: admin.id,
      })
      .returning();
    paymentAId = payA!.id;

    // Assign Instructor A to Learner A with future lessons (well within future 09:00 IST)
    const tomorrow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const dayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(tomorrow);
    const [les1] = await db
      .insert(lessons)
      .values({
        branchId,
        enrolmentId: enrolmentAId,
        learnerId: learnerAId,
        instructorId: instAId,
        vehicleId: veh1Id,
        entitlementType: 'PRACTICAL',
        startsAt: new Date(`${dayStr}T09:00:00+05:30`),
        endsAt: new Date(`${dayStr}T09:45:00+05:30`),
        status: 'SCHEDULED',
      })
      .returning();
    futureLessonId = les1!.id;

    const [les2] = await db
      .insert(lessons)
      .values({
        branchId,
        enrolmentId: enrolmentAId,
        learnerId: learnerAId,
        instructorId: instAId,
        vehicleId: veh1Id,
        entitlementType: 'PRACTICAL',
        startsAt: new Date(`${dayStr}T11:00:00+05:30`),
        endsAt: new Date(`${dayStr}T11:45:00+05:30`),
        status: 'SCHEDULED',
      })
      .returning();
    recordLessonId = les2!.id;

    adminUser = await loginAs('admin@qa.test');
    learnerAUser = await loginAs('learnera@qa.test');
    instAUser = await loginAs('insta@qa.test');
    instBUser = await loginAs('instb@qa.test');
    parentUser = await loginAs('parent@qa.test');
  });

  afterAll(async () => {
    await pool.end();
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('SEC-02: Learner A only sees own records across every endpoint', async () => {
    const listRes = await learnerAUser.agent.get('/api/v1/learners');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.map((r: { id: string }) => r.id)).toEqual([learnerAId]);

    const otherDetail = await learnerAUser.agent.get(`/api/v1/learners/${learnerBId}`);
    expect([403, 404]).toContain(otherDetail.status);

    const otherDoc = await learnerAUser.agent.get(`/api/v1/documents/${docBId}/download`);
    expect([403, 404]).toContain(otherDoc.status);

    const otherInv = await learnerAUser.agent.get(`/api/v1/invoices`);
    expect(otherInv.status).toBe(200);
    expect(otherInv.body.data.map((i: { learnerId: string }) => i.learnerId)).toEqual([learnerAId]);

    const otherRto = await learnerAUser.agent.get('/api/v1/rto/cases');
    expect(otherRto.status).toBe(200);
    expect(otherRto.body.data.map((c: { learnerId: string }) => c.learnerId)).toEqual([learnerAId]);

    const sumRes = await learnerAUser.agent.get('/api/v1/finance/summary');
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.billedPaise).toBe(500000); // ONLY Learner A's invoice, not 1,000,000!

    const otherProg = await learnerAUser.agent.get(`/api/v1/learners/${learnerBId}/progress`);
    expect([403, 404]).toContain(otherProg.status);
  });

  it('SEC-02: Learner B cannot read Learner A lesson record directly', async () => {
    const learnerBUser = await loginAs('learnerb@qa.test');
    const recRes = await learnerBUser.agent.get(`/api/v1/lessons/${recordLessonId}/record`);
    expect([403, 404]).toContain(recRes.status);
  });

  it('SEC-03 & SEC-06: Unassigned Instructor B cannot read Learner A or download document', async () => {
    const listRes = await instBUser.agent.get('/api/v1/learners');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(0);

    const detailRes = await instBUser.agent.get(`/api/v1/learners/${learnerAId}`);
    expect([403, 404]).toContain(detailRes.status);

    const rtoRes = await instBUser.agent.get('/api/v1/rto/cases');
    expect(rtoRes.status).toBe(200);
    expect(rtoRes.body.data).toHaveLength(0);

    const guardRes = await instBUser.agent.get(`/api/v1/learners/${learnerAId}/guardians`);
    expect([403, 404]).toContain(guardRes.status);

    // Assigned Instructor A CAN read Learner A
    const instARes = await instAUser.agent.get(`/api/v1/learners/${learnerAId}`);
    expect(instARes.status).toBe(200);

    // Unauthenticated document download fails closed
    const anonDoc = await request(app).get(`/api/v1/documents/${docAId}/download`);
    expect(anonDoc.status).toBe(401);
  });

  it('PAR-04: Parent only sees actively linked unrevoked Learner A (never revoked Learner B)', async () => {
    const listRes = await parentUser.agent.get('/api/v1/learners');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.map((r: { id: string }) => r.id)).toEqual([learnerAId]);

    const revokedDetail = await parentUser.agent.get(`/api/v1/learners/${learnerBId}`);
    expect([403, 404]).toContain(revokedDetail.status);

    const revokedProg = await parentUser.agent.get(`/api/v1/learners/${learnerBId}/progress`);
    expect([403, 404]).toContain(revokedProg.status);

    const lesRes = await parentUser.agent.get('/api/v1/lessons');
    expect(lesRes.status).toBe(200);
    expect(lesRes.body.data.every((l: { learnerId: string }) => l.learnerId === learnerAId)).toBe(true);

    const rtoRes = await parentUser.agent.get('/api/v1/rto/cases');
    expect(rtoRes.status).toBe(200);
    expect(rtoRes.body.data.map((c: { learnerId: string }) => c.learnerId)).toEqual([learnerAId]);

    const payRes = await parentUser.agent.get('/api/v1/invoices');
    expect(payRes.status).toBe(403);
  });

  it('BOOK-13: Rejects past-start bookings and past-start reschedules using server time', async () => {
    // 09:00 AM IST on a past date so it fails specifically for being in the past, not operating hours
    const pastIso = '2025-01-10T09:00:00+05:30';
    const bookRes = await adminUser.agent
      .post('/api/v1/lessons')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        enrolmentId: enrolmentAId,
        instructorId: instAId,
        vehicleId: veh1Id,
        entitlementType: 'PRACTICAL',
        startsAt: pastIso,
      });
    expect(bookRes.status).toBe(400);
    expect(bookRes.body?.error?.code).not.toBe('OUTSIDE_OPERATING_HOURS');

    const rsRes = await adminUser.agent
      .post(`/api/v1/lessons/${futureLessonId}/reschedule`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ startsAt: pastIso, reason: 'Attempt past reschedule' });
    expect(rsRes.status).toBe(400);
    expect(rsRes.body?.error?.code).not.toBe('OUTSIDE_OPERATING_HOURS');
  });

  it('PAY-02: Rejects payments above outstanding AND blocks concurrent double-payments', async () => {
    // invoiceA total=500000, already paid=200000, so remaining outstanding=300000
    const overRes = await adminUser.agent
      .post('/api/v1/payments')
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        invoiceId: invoiceAId,
        amountPaise: 300001,
        method: 'UPI',
        idempotencyKey: `qa-over-${randomUUID()}`,
      });
    expect(overRes.status).toBe(409);

    // Concurrent race on invoiceB (outstanding=500000): two simultaneous 300000 payments!
    const [r1, r2] = await Promise.all([
      adminUser.agent
        .post('/api/v1/payments')
        .set('X-CSRF-Token', adminUser.csrfToken)
        .send({
          invoiceId: invoiceBId,
          amountPaise: 300000,
          method: 'CASH',
          idempotencyKey: `qa-race-1-${randomUUID()}`,
        }),
      adminUser.agent
        .post('/api/v1/payments')
        .set('X-CSRF-Token', adminUser.csrfToken)
        .send({
          invoiceId: invoiceBId,
          amountPaise: 300000,
          method: 'UPI',
          idempotencyKey: `qa-race-2-${randomUUID()}`,
        }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('LES-01 & LES-02: Completing a lesson twice deducts exactly 1 session', async () => {
    const first = await instAUser.agent
      .put(`/api/v1/lessons/${recordLessonId}/record`)
      .set('X-CSRF-Token', instAUser.csrfToken)
      .send({ attendanceStatus: 'PRESENT', outcome: 'COMPLETED', skills: [] });
    expect(first.status).toBe(200);

    const second = await adminUser.agent
      .put(`/api/v1/lessons/${recordLessonId}/record`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({
        attendanceStatus: 'PRESENT',
        outcome: 'COMPLETED',
        overrideReason: 'QA duplicate deduction check',
        skills: [],
      });
    expect(second.status).toBe(200);

    const ledgerRows = await db
      .select()
      .from(entitlementLedger)
      .where(
        and(
          eq(entitlementLedger.referenceId, recordLessonId),
          eq(entitlementLedger.reason, 'LESSON_COMPLETED'),
        ),
      );
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0]?.delta).toBe(-1);
  });

  it('CAN-01, CAN-02, CAN-03: Late cancel boundaries (3h 1m, 3h 0m, 2h 59m) use server time', async () => {
    const nowMs = Date.now();
    const mkLessonAt = async (offsetMs: number) => {
      const s = new Date(nowMs + offsetMs);
      const e = new Date(s.getTime() + 45 * 60_000);
      const [row] = await db
        .insert(lessons)
        .values({
          branchId,
          enrolmentId: enrolmentAId,
          learnerId: learnerAId,
          instructorId: instAId,
          vehicleId: veh2Id,
          entitlementType: 'PRACTICAL',
          startsAt: s,
          endsAt: e,
          status: 'SCHEDULED',
        })
        .returning();
      return row!.id;
    };

    // Insert and cancel sequentially so overlapping boundary windows don't hit 23P01
    const l3h1m = await mkLessonAt((3 * 60 + 1) * 60_000);
    const c1 = await adminUser.agent
      .post(`/api/v1/lessons/${l3h1m}/cancel`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ reason: 'QA 3h1m cancel' });
    expect(c1.status).toBe(200);
    expect(c1.body.data.sessionConsumed).toBe(false);

    const l3h0m = await mkLessonAt(3 * 60 * 60_000 + 5_000); // +5s jitter buffer for HTTP roundtrip
    const c2 = await adminUser.agent
      .post(`/api/v1/lessons/${l3h0m}/cancel`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ reason: 'QA 3h0m cancel' });
    expect(c2.status).toBe(200);
    expect(c2.body.data.sessionConsumed).toBe(false);

    const l2h59m = await mkLessonAt((2 * 60 + 59) * 60_000);
    const c3 = await adminUser.agent
      .post(`/api/v1/lessons/${l2h59m}/cancel`)
      .set('X-CSRF-Token', adminUser.csrfToken)
      .send({ reason: 'QA 2h59m cancel' });
    expect(c3.status).toBe(200);
    expect(c3.body.data.sessionConsumed).toBe(true);
  });

  it('PAY-07: Concurrent refunds against one payment cannot exceed refundable balance', async () => {
    const [r1, r2] = await Promise.all([
      adminUser.agent
        .post(`/api/v1/payments/${paymentAId}/refunds`)
        .set('X-CSRF-Token', adminUser.csrfToken)
        .send({
          amountPaise: 200000,
          reason: 'Concurrent refund test 1',
          idempotencyKey: `qa-ref-1-${randomUUID()}`,
        }),
      adminUser.agent
        .post(`/api/v1/payments/${paymentAId}/refunds`)
        .set('X-CSRF-Token', adminUser.csrfToken)
        .send({
          amountPaise: 200000,
          reason: 'Concurrent refund test 2',
          idempotencyKey: `qa-ref-2-${randomUUID()}`,
        }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
  });
});
