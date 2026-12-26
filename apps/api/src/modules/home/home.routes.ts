import { Router, type RequestHandler } from 'express';
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import {
  ACTIVE_BLOCKING_LESSON_STATUSES,
  ERROR_CODES,
  PERMISSIONS,
  ROLES,
  uuidSchema,
  type EntitlementType,
  type FrontDeskHomeDTO,
  type HomeSessionBalanceDTO,
  type InstructorHomeDTO,
  type LearnerHomeDTO,
  type LessonDTO,
  type LessonRecordDTO,
  type LessonStatus,
  type ParentHomeDTO,
  type ParentLinkedChildDTO,
  type SkillCode,
  type VehicleCategory,
} from '@firstgear/shared';
import type { DbClient, DbExecutor } from '../../db/index.js';
import {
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
  refunds,
  rtoCases,
  skillAssessments,
  users,
  vehicles,
} from '../../db/schema/index.js';
import { forbiddenError } from '../../lib/errors.js';
import { parseParam } from '../../middleware/validate.js';
import { DEFAULT_SCHOOL_TIMEZONE } from '../scheduling/scheduling.rules.js';

function getTodayIstBounds(): { todayIst: string; startUtc: Date; endUtc: Date } {
  const todayIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: DEFAULT_SCHOOL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return {
    todayIst,
    startUtc: new Date(`${todayIst}T00:00:00+05:30`),
    endUtc: new Date(`${todayIst}T23:59:59.999+05:30`),
  };
}

function mapLicenceStepIndex(status: string | null, docsVerifiedOrPresent: boolean): number {
  if (!status || status === 'NOT_APPLIED') return docsVerifiedOrPresent ? 1 : 0;
  if (status === 'APPLIED') return 1;
  if (status === 'ISSUED') return 2;
  if (status === 'TEST_SCHEDULED') return 4;
  if (status === 'PASSED' || status === 'FAILED' || status === 'DL_ISSUED') return 5;
  return 0;
}

async function computeEnrolmentBalances(
  executor: DbExecutor,
  learnerId: string,
): Promise<{ enrolmentCount: number; balances: HomeSessionBalanceDTO[] }> {
  const enrRows = await executor
    .select({ id: enrolments.id })
    .from(enrolments)
    .where(and(eq(enrolments.learnerId, learnerId), eq(enrolments.status, 'ACTIVE')));
  if (enrRows.length === 0) return { enrolmentCount: 0, balances: [] };

  const enrIds = enrRows.map((e) => e.id);
  const ledgerRows = await executor
    .select({
      entitlementType: entitlementLedger.entitlementType,
      delta: entitlementLedger.delta,
    })
    .from(entitlementLedger)
    .where(inArray(entitlementLedger.enrolmentId, enrIds));

  const byType = new Map<string, { purchased: number; consumed: number }>();
  for (const r of ledgerRows) {
    const entry = byType.get(r.entitlementType) ?? { purchased: 0, consumed: 0 };
    if (r.delta > 0) entry.purchased += r.delta;
    else entry.consumed += Math.abs(r.delta);
    byType.set(r.entitlementType, entry);
  }

  const balances: HomeSessionBalanceDTO[] = Array.from(byType.entries()).map(
    ([entitlementType, v]) => ({
      entitlementType,
      purchased: v.purchased,
      consumed: v.consumed,
      available: Math.max(0, v.purchased - v.consumed),
    }),
  );

  return { enrolmentCount: enrRows.length, balances };
}

async function computeLearnerInvoiceTotals(
  executor: DbExecutor,
  learnerId: string,
  branchIds: string[],
): Promise<{ billedPaise: number; paidPaise: number; outstandingPaise: number }> {
  const invRows = await executor
    .select({ id: invoices.id, totalPaise: invoices.totalPaise })
    .from(invoices)
    .where(and(eq(invoices.learnerId, learnerId), inArray(invoices.branchId, branchIds)));
  if (invRows.length === 0) return { billedPaise: 0, paidPaise: 0, outstandingPaise: 0 };

  const invIds = invRows.map((i) => i.id);
  const billedPaise = invRows.reduce((s, i) => s + i.totalPaise, 0);

  const payRows = await executor
    .select({ id: payments.id, amountPaise: payments.amountPaise })
    .from(payments)
    .where(inArray(payments.invoiceId, invIds));
  const payIds = payRows.map((p) => p.id);
  const refRows =
    payIds.length > 0
      ? await executor
          .select({ amountPaise: refunds.amountPaise })
          .from(refunds)
          .where(inArray(refunds.paymentId, payIds))
      : [];

  const grossPaid = payRows.reduce((s, p) => s + p.amountPaise, 0);
  const refunded = refRows.reduce((s, r) => s + r.amountPaise, 0);
  const paidPaise = grossPaid - refunded;
  return {
    billedPaise,
    paidPaise,
    outstandingPaise: Math.max(0, billedPaise - paidPaise),
  };
}

function mapLessonRow(r: {
  id: string;
  branchId: string;
  enrolmentId: string | null;
  learnerId: string | null;
  enquiryId: string | null;
  isTrial: boolean;
  preferredInstructorNote: string | null;
  learnerName: string | null;
  learnerCode: string | null;
  enquiryName: string | null;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
  vehicleCategory: string;
  entitlementType: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  pickupAddress: string | null;
  notes: string | null;
  cancellationReason: string | null;
  cancelledAt: Date | null;
  sessionConsumed: boolean;
  createdAt: Date;
  updatedAt: Date;
}): LessonDTO {
  return {
    id: r.id,
    branchId: r.branchId,
    enrolmentId: r.enrolmentId,
    learnerId: r.learnerId,
    enquiryId: r.enquiryId,
    isTrial: r.isTrial,
    preferredInstructorNote: r.preferredInstructorNote,
    learnerName: r.learnerName ?? r.enquiryName ?? 'Trial Enquiry',
    learnerCode: r.learnerCode ?? (r.isTrial ? 'TRIAL' : '—'),
    instructorId: r.instructorId,
    instructorName: r.instructorName,
    vehicleId: r.vehicleId,
    vehicleRegistration: r.vehicleRegistration,
    vehicleCategory: r.vehicleCategory as VehicleCategory,
    entitlementType: r.entitlementType as EntitlementType,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    status: r.status as LessonStatus,
    pickupAddress: r.pickupAddress,
    notes: r.notes,
    cancellationReason: r.cancellationReason,
    cancelledAt: r.cancelledAt ? r.cancelledAt.toISOString() : null,
    sessionConsumed: r.sessionConsumed,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function createHomeRouter(
  db: DbClient,
  requireAuth: RequestHandler,
) {
  const router = Router();

  const lessonSelectFields = {
    id: lessons.id,
    branchId: lessons.branchId,
    enrolmentId: lessons.enrolmentId,
    learnerId: lessons.learnerId,
    enquiryId: lessons.enquiryId,
    isTrial: lessons.isTrial,
    preferredInstructorNote: lessons.preferredInstructorNote,
    learnerName: learners.fullName,
    learnerCode: learners.learnerCode,
    enquiryName: enquiries.fullName,
    instructorId: lessons.instructorId,
    instructorName: users.fullName,
    vehicleId: lessons.vehicleId,
    vehicleRegistration: vehicles.registrationNumber,
    vehicleCategory: vehicles.vehicleCategory,
    entitlementType: lessons.entitlementType,
    startsAt: lessons.startsAt,
    endsAt: lessons.endsAt,
    status: lessons.status,
    pickupAddress: lessons.pickupAddress,
    notes: lessons.notes,
    cancellationReason: lessons.cancellationReason,
    cancelledAt: lessons.cancelledAt,
    sessionConsumed: lessons.sessionConsumed,
    createdAt: lessons.createdAt,
    updatedAt: lessons.updatedAt,
  };

  // ---------------- Learner Home ----------------
  router.get('/home/learner', requireAuth, async (req, res, next) => {
    try {
      if (!req.auth!.roles.includes(ROLES.LEARNER)) {
        throw forbiddenError(ERROR_CODES.FORBIDDEN, 'Learner role required.');
      }
      const branchIds = req.auth!.branchIds;
      const [ownLearner] =
        branchIds.length > 0
          ? await db
              .select({
                id: learners.id,
                learnerCode: learners.learnerCode,
                fullName: learners.fullName,
              })
              .from(learners)
              .where(and(eq(learners.userId, req.auth!.userId), inArray(learners.branchId, branchIds)))
              .limit(1)
          : [];

      if (!ownLearner) {
        const empty: LearnerHomeDTO = {
          enrolled: false,
          learner: null,
          nextLesson: null,
          enrolmentCount: 0,
          balances: [],
          pendingDocumentsCount: 0,
          rejectedDocumentsCount: 0,
          outstandingBalancePaise: 0,
          licenceStatus: null,
          licenceExpiryDate: null,
          licenceStepIndex: 0,
          canSelfBook: false,
        };
        res.status(200).json({ data: empty });
        return;
      }

      const now = new Date();
      const [balInfo, docRows, invTotals, rtoRows, nextLessonRows] = await Promise.all([
        computeEnrolmentBalances(db, ownLearner.id),
        db
          .select({ status: documents.status })
          .from(documents)
          .where(eq(documents.learnerId, ownLearner.id)),
        computeLearnerInvoiceTotals(db, ownLearner.id, branchIds),
        db
          .select({ licenceStatus: rtoCases.licenceStatus, expiryDate: rtoCases.expiryDate })
          .from(rtoCases)
          .where(eq(rtoCases.learnerId, ownLearner.id))
          .limit(1),
        db
          .select(lessonSelectFields)
          .from(lessons)
          .leftJoin(learners, eq(lessons.learnerId, learners.id))
          .leftJoin(enquiries, eq(lessons.enquiryId, enquiries.id))
          .innerJoin(instructors, eq(lessons.instructorId, instructors.id))
          .innerJoin(users, eq(instructors.userId, users.id))
          .innerJoin(vehicles, eq(lessons.vehicleId, vehicles.id))
          .where(
            and(
              eq(lessons.learnerId, ownLearner.id),
              inArray(lessons.status, [...ACTIVE_BLOCKING_LESSON_STATUSES]),
              gte(lessons.startsAt, now),
            ),
          )
          .orderBy(asc(lessons.startsAt))
          .limit(1),
      ]);

      const pendingDocumentsCount = docRows.filter((d) => d.status === 'PENDING').length;
      const rejectedDocumentsCount = docRows.filter((d) => d.status === 'REJECTED').length;
      const hasVerifiedDoc = docRows.some((d) => d.status === 'VERIFIED');
      const rto = rtoRows[0] ?? null;

      const data: LearnerHomeDTO = {
        enrolled: balInfo.enrolmentCount > 0,
        learner: ownLearner,
        nextLesson: nextLessonRows[0] ? mapLessonRow(nextLessonRows[0]) : null,
        enrolmentCount: balInfo.enrolmentCount,
        balances: balInfo.balances,
        pendingDocumentsCount,
        rejectedDocumentsCount,
        outstandingBalancePaise: invTotals.outstandingPaise,
        licenceStatus: rto?.licenceStatus ?? null,
        licenceExpiryDate: rto?.expiryDate ?? null,
        licenceStepIndex: mapLicenceStepIndex(rto?.licenceStatus ?? null, hasVerifiedDoc),
        canSelfBook:
          (req.auth!.roles.includes(ROLES.LEARNER) && balInfo.enrolmentCount > 0) ||
          req.auth!.permissions.includes(PERMISSIONS.LESSON_SCHEDULE),
      };
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- Parent / Guardian Read-Only Home ----------------
  router.get('/home/parent', requireAuth, async (req, res, next) => {
    try {
      if (!req.auth!.roles.includes(ROLES.PARENT)) {
        throw forbiddenError(ERROR_CODES.FORBIDDEN, 'Parent/Guardian role required.');
      }
      const branchIds = req.auth!.branchIds;
      const links =
        branchIds.length > 0
          ? await db
              .select({
                learnerId: guardianLinks.learnerId,
                learnerCode: learners.learnerCode,
                fullName: learners.fullName,
                relationship: guardianLinks.relationship,
                canViewSchedule: guardianLinks.canViewSchedule,
                canViewProgress: guardianLinks.canViewProgress,
                canViewPayments: guardianLinks.canViewPayments,
              })
              .from(guardianLinks)
              .innerJoin(learners, eq(guardianLinks.learnerId, learners.id))
              .where(
                and(
                  eq(guardianLinks.guardianUserId, req.auth!.userId),
                  inArray(guardianLinks.branchId, branchIds),
                  isNull(guardianLinks.revokedAt),
                ),
              )
              .orderBy(asc(learners.fullName))
          : [];

      const children: ParentLinkedChildDTO[] = links;
      if (children.length === 0) {
        const empty: ParentHomeDTO = {
          status: 'NO_ACTIVE_LINK',
          children: [],
          selectedChild: null,
          nextLesson: null,
          attendance: null,
          recentProgress: [],
          sessionBalances: [],
          payments: null,
        };
        res.status(200).json({ data: empty });
        return;
      }

      const rawChildId = typeof req.query.learnerId === 'string' ? req.query.learnerId : undefined;
      const requestedId = rawChildId ? parseParam(uuidSchema, rawChildId, 'learnerId') : undefined;
      if (requestedId && !children.some((c) => c.learnerId === requestedId)) {
        throw forbiddenError(
          ERROR_CODES.FORBIDDEN,
          'You do not have active access to that learner.',
        );
      }
      const selectedChild = requestedId
        ? children.find((c) => c.learnerId === requestedId)!
        : children[0]!;

      const now = new Date();
      let nextLesson: LessonDTO | null = null;
      if (selectedChild.canViewSchedule) {
        const [row] = await db
          .select(lessonSelectFields)
          .from(lessons)
          .leftJoin(learners, eq(lessons.learnerId, learners.id))
          .leftJoin(enquiries, eq(lessons.enquiryId, enquiries.id))
          .innerJoin(instructors, eq(lessons.instructorId, instructors.id))
          .innerJoin(users, eq(instructors.userId, users.id))
          .innerJoin(vehicles, eq(lessons.vehicleId, vehicles.id))
          .where(
            and(
              eq(lessons.learnerId, selectedChild.learnerId),
              inArray(lessons.status, [...ACTIVE_BLOCKING_LESSON_STATUSES]),
              gte(lessons.startsAt, now),
            ),
          )
          .orderBy(asc(lessons.startsAt))
          .limit(1);
        nextLesson = row ? mapLessonRow(row) : null;
      }

      let attendance: ParentHomeDTO['attendance'] = null;
      let recentProgress: LessonRecordDTO[] = [];
      if (selectedChild.canViewProgress) {
        const recRows = await db
          .select({
            id: lessonRecords.id,
            lessonId: lessonRecords.lessonId,
            branchId: lessonRecords.branchId,
            learnerId: lessonRecords.learnerId,
            instructorId: lessonRecords.instructorId,
            instructorName: users.fullName,
            lessonStartsAt: lessons.startsAt,
            attendanceStatus: lessonRecords.attendanceStatus,
            outcome: lessonRecords.outcome,
            elapsedMinutes: lessonRecords.elapsedMinutes,
            disruptionResolution: lessonRecords.disruptionResolution,
            topicsPractised: lessonRecords.topicsPractised,
            notes: lessonRecords.notes,
            nextSteps: lessonRecords.nextSteps,
            sessionConsumed: lessons.sessionConsumed,
            overrideReason: lessonRecords.overrideReason,
            overriddenAt: lessonRecords.overriddenAt,
            createdAt: lessonRecords.createdAt,
            updatedAt: lessonRecords.updatedAt,
          })
          .from(lessonRecords)
          .innerJoin(lessons, eq(lessonRecords.lessonId, lessons.id))
          .innerJoin(instructors, eq(lessonRecords.instructorId, instructors.id))
          .innerJoin(users, eq(instructors.userId, users.id))
          .where(eq(lessonRecords.learnerId, selectedChild.learnerId))
          .orderBy(desc(lessons.startsAt));

        let completed = 0;
        let noShow = 0;
        let disrupted = 0;
        for (const r of recRows) {
          if (r.outcome === 'COMPLETED') completed += 1;
          else if (r.outcome === 'NO_SHOW') noShow += 1;
          else if (r.outcome === 'DISRUPTED') disrupted += 1;
        }
        attendance = { completed, noShow, disrupted, recorded: recRows.length };

        const top5 = recRows.slice(0, 5);
        const recIds = top5.map((r) => r.id);
        const skillRows =
          recIds.length > 0
            ? await db
                .select()
                .from(skillAssessments)
                .where(inArray(skillAssessments.lessonRecordId, recIds))
            : [];
        const skillsByRec = new Map<string, LessonRecordDTO['skills']>();
        for (const s of skillRows) {
          const list = skillsByRec.get(s.lessonRecordId) ?? [];
          list.push({
            skillCode: s.skillCode as SkillCode,
            rating: s.rating,
            comment: s.comment,
          });
          skillsByRec.set(s.lessonRecordId, list);
        }

        // privateNotes ALWAYS stripped to null for Parent callers
        recentProgress = top5.map((r) => ({
          id: r.id,
          lessonId: r.lessonId,
          branchId: r.branchId,
          learnerId: r.learnerId,
          instructorId: r.instructorId,
          instructorName: r.instructorName,
          lessonStartsAt: r.lessonStartsAt.toISOString(),
          attendanceStatus: r.attendanceStatus as LessonRecordDTO['attendanceStatus'],
          outcome: r.outcome as LessonRecordDTO['outcome'],
          elapsedMinutes: r.elapsedMinutes,
          disruptionResolution: r.disruptionResolution as LessonRecordDTO['disruptionResolution'],
          topicsPractised: r.topicsPractised,
          notes: r.notes,
          privateNotes: null,
          nextSteps: r.nextSteps,
          sessionConsumed: r.sessionConsumed,
          overrideReason: r.overrideReason,
          overriddenAt: r.overriddenAt ? r.overriddenAt.toISOString() : null,
          skills: skillsByRec.get(r.id) ?? [],
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        }));
      }

      const balInfo = await computeEnrolmentBalances(db, selectedChild.learnerId);

      // Payments strictly omitted unless explicit guardian consent `canViewPayments = true`
      const paymentsSummary = selectedChild.canViewPayments
        ? await computeLearnerInvoiceTotals(db, selectedChild.learnerId, branchIds)
        : null;

      const data: ParentHomeDTO = {
        status: 'OK',
        children,
        selectedChild,
        nextLesson,
        attendance,
        recentProgress,
        sessionBalances: balInfo.balances,
        payments: paymentsSummary,
      };
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- Instructor My Schedule (Today IST) ----------------
  router.get('/home/instructor', requireAuth, async (req, res, next) => {
    try {
      if (!req.auth!.roles.includes(ROLES.INSTRUCTOR)) {
        throw forbiddenError(ERROR_CODES.FORBIDDEN, 'Instructor role required.');
      }
      const { todayIst, startUtc, endUtc } = getTodayIstBounds();
      const [inst] = await db
        .select({ id: instructors.id })
        .from(instructors)
        .where(
          and(
            eq(instructors.userId, req.auth!.userId),
            inArray(instructors.branchId, req.auth!.branchIds),
          ),
        )
        .limit(1);

      if (!inst) {
        const empty: InstructorHomeDTO = {
          todayDateIst: todayIst,
          instructorFound: false,
          nextLesson: null,
          todayLessons: [],
        };
        res.status(200).json({ data: empty });
        return;
      }

      const todayRows = await db
        .select(lessonSelectFields)
        .from(lessons)
        .leftJoin(learners, eq(lessons.learnerId, learners.id))
        .leftJoin(enquiries, eq(lessons.enquiryId, enquiries.id))
        .innerJoin(instructors, eq(lessons.instructorId, instructors.id))
        .innerJoin(users, eq(instructors.userId, users.id))
        .innerJoin(vehicles, eq(lessons.vehicleId, vehicles.id))
        .where(
          and(
            eq(lessons.instructorId, inst.id),
            gte(lessons.startsAt, startUtc),
            lte(lessons.startsAt, endUtc),
          ),
        )
        .orderBy(asc(lessons.startsAt));

      const todayLessons = todayRows.map(mapLessonRow);
      const nextActive =
        todayLessons.find(
          (l) =>
            l.status === 'IN_PROGRESS' || l.status === 'SCHEDULED' || l.status === 'CONFIRMED',
        ) ?? null;

      let lastPracticeNotes: string | null = null;
      if (nextActive?.learnerId) {
        const [lastRec] = await db
          .select({ notes: lessonRecords.notes, privateNotes: lessonRecords.privateNotes, topicsPractised: lessonRecords.topicsPractised })
          .from(lessonRecords)
          .innerJoin(lessons, eq(lessonRecords.lessonId, lessons.id))
          .where(eq(lessonRecords.learnerId, nextActive.learnerId))
          .orderBy(desc(lessons.startsAt))
          .limit(1);
        if (lastRec) {
          lastPracticeNotes = lastRec.privateNotes || lastRec.notes || lastRec.topicsPractised || null;
        }
      }

      const data: InstructorHomeDTO = {
        todayDateIst: todayIst,
        instructorFound: true,
        nextLesson: nextActive ? { ...nextActive, lastPracticeNotes } : null,
        todayLessons,
      };
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  // ---------------- Receptionist / Admin Front Desk Summary ----------------
  router.get('/home/front-desk', requireAuth, async (req, res, next) => {
    try {
      const isStaff =
        req.auth!.roles.includes(ROLES.RECEPTIONIST) || req.auth!.roles.includes(ROLES.ADMIN);
      if (!isStaff) {
        throw forbiddenError(ERROR_CODES.FORBIDDEN, 'Front desk access required.');
      }
      const branchIds = req.auth!.branchIds;
      const { todayIst, startUtc, endUtc } = getTodayIstBounds();
      if (branchIds.length === 0) {
        res.status(200).json({
          data: {
            todayDateIst: todayIst,
            todayLessons: [],
            followUpsDueCount: 0,
            followUpsDue: [],
            pendingDocumentsCount: 0,
            paymentsDueCount: 0,
            paymentsDueAmountPaise: 0,
            unassignedLessonsCount: 0,
            disruptedPendingReviewCount: 0,
          } satisfies FrontDeskHomeDTO,
        });
        return;
      }

      const [todayRows, followUpRows, pendingDocsRows, invRows, disruptedRows] = await Promise.all([
        db
          .select(lessonSelectFields)
          .from(lessons)
          .leftJoin(learners, eq(lessons.learnerId, learners.id))
          .leftJoin(enquiries, eq(lessons.enquiryId, enquiries.id))
          .innerJoin(instructors, eq(lessons.instructorId, instructors.id))
          .innerJoin(users, eq(instructors.userId, users.id))
          .innerJoin(vehicles, eq(lessons.vehicleId, vehicles.id))
          .where(
            and(
              inArray(lessons.branchId, branchIds),
              gte(lessons.startsAt, startUtc),
              lte(lessons.startsAt, endUtc),
            ),
          )
          .orderBy(asc(lessons.startsAt)),
        db
          .select({
            id: enquiries.id,
            fullName: enquiries.fullName,
            phone: enquiries.phone,
            status: enquiries.status,
            followUpDate: enquiries.followUpDate,
          })
          .from(enquiries)
          .where(
            and(
              inArray(enquiries.branchId, branchIds),
              lte(enquiries.followUpDate, todayIst),
              sql`${enquiries.status} NOT IN ('CONVERTED', 'LOST')`,
            ),
          )
          .orderBy(asc(enquiries.followUpDate))
          .limit(20),
        db
          .select({ id: documents.id })
          .from(documents)
          .where(and(inArray(documents.branchId, branchIds), eq(documents.status, 'PENDING'))),
        db
          .select({ id: invoices.id, totalPaise: invoices.totalPaise })
          .from(invoices)
          .where(inArray(invoices.branchId, branchIds)),
        db
          .select({ id: lessonRecords.id })
          .from(lessonRecords)
          .where(
            and(
              inArray(lessonRecords.branchId, branchIds),
              eq(lessonRecords.outcome, 'DISRUPTED'),
              eq(lessonRecords.disruptionResolution, 'PENDING_REVIEW'),
            ),
          ),
      ]);

      let paymentsDueCount = 0;
      let paymentsDueAmountPaise = 0;
      if (invRows.length > 0) {
        const invIds = invRows.map((i) => i.id);
        const payRows = await db
          .select({ id: payments.id, invoiceId: payments.invoiceId, amountPaise: payments.amountPaise })
          .from(payments)
          .where(inArray(payments.invoiceId, invIds));
        const payIds = payRows.map((p) => p.id);
        const refRows =
          payIds.length > 0
            ? await db
                .select({ paymentId: refunds.paymentId, amountPaise: refunds.amountPaise })
                .from(refunds)
                .where(inArray(refunds.paymentId, payIds))
            : [];
        const refByPay = new Map<string, number>();
        for (const r of refRows) {
          refByPay.set(r.paymentId, (refByPay.get(r.paymentId) ?? 0) + r.amountPaise);
        }
        const paidByInv = new Map<string, number>();
        for (const p of payRows) {
          const net = p.amountPaise - (refByPay.get(p.id) ?? 0);
          paidByInv.set(p.invoiceId, (paidByInv.get(p.invoiceId) ?? 0) + net);
        }
        for (const i of invRows) {
          const paid = paidByInv.get(i.id) ?? 0;
          if (paid < i.totalPaise) {
            paymentsDueCount += 1;
            paymentsDueAmountPaise += i.totalPaise - paid;
          }
        }
      }

      const data: FrontDeskHomeDTO = {
        todayDateIst: todayIst,
        todayLessons: todayRows.map(mapLessonRow),
        followUpsDueCount: followUpRows.length,
        followUpsDue: followUpRows,
        pendingDocumentsCount: pendingDocsRows.length,
        paymentsDueCount,
        paymentsDueAmountPaise,
        unassignedLessonsCount: 0, // Schema requires non-null instructor_id & vehicle_id
        disruptedPendingReviewCount: disruptedRows.length,
      };
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
