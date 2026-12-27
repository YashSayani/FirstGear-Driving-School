import { Router, type RequestHandler } from 'express';
import { and, asc, desc, eq, gt, inArray } from 'drizzle-orm';
import {
  createTestAppointmentSchema,
  ERROR_CODES,
  PERMISSIONS,
  ROLES,
  updateRtoCaseSchema,
  updateTestAppointmentSchema,
  upsertRtoCaseSchema,
  uuidSchema,
  type FormAssistanceStatus,
  type LicenceStatus,
  type PermissionCode,
  type RtoCaseDTO,
  type TestResult,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import {
  enrolments,
  entitlementLedger,
  learners,
  rtoCases,
  testAppointments,
  vehicles,
} from '../../db/schema/index.js';
import { AppError, forbiddenError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { resolveAccessibleLearnerIds } from '../auth/scope.js';

function todayIstIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function computeExpiryWarning(expiryDate: string | null): RtoCaseDTO['expiryWarning'] {
  if (!expiryDate) return 'UNKNOWN';
  const today = todayIstIso();
  if (expiryDate < today) return 'EXPIRED';
  const diffMs =
    new Date(`${expiryDate}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return diffDays <= 30 ? 'EXPIRING_SOON' : 'OK';
}

async function loadEligibleLicenceLearnerIds(
  db: DbClient,
  branchIds: string[],
): Promise<string[]> {
  if (branchIds.length === 0) return [];
  const rows = await db
    .select({ learnerId: enrolments.learnerId })
    .from(enrolments)
    .innerJoin(entitlementLedger, eq(entitlementLedger.enrolmentId, enrolments.id))
    .where(
      and(
        inArray(enrolments.branchId, branchIds),
        eq(entitlementLedger.entitlementType, 'LICENCE_ASSISTANCE'),
        gt(entitlementLedger.delta, 0),
      ),
    );
  return Array.from(new Set(rows.map((r) => r.learnerId)));
}

export function createRtoRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  // Returns learners in scope who are enrolled in a course granting LICENCE_ASSISTANCE (e.g., Car + Licence)
  router.get(
    '/rto/eligible-learners',
    requireAuth,
    requirePermission(PERMISSIONS.ADMISSION_MANAGE),
    async (req, res, next) => {
      try {
        const eligibleIds = await loadEligibleLicenceLearnerIds(db, req.auth!.branchIds);
        if (eligibleIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const rows = await db
          .select({
            id: learners.id,
            fullName: learners.fullName,
            learnerCode: learners.learnerCode,
            phone: learners.phone,
          })
          .from(learners)
          .where(and(inArray(learners.id, eligibleIds), eq(learners.isActive, true)))
          .orderBy(asc(learners.fullName));
        res.status(200).json({ data: rows });
      } catch (err) {
        next(err);
      }
    },
  );

  // Lets a signed-in learner check whether their plan includes RTO & Learner Licence tracking
  router.get('/rto/eligibility', requireAuth, async (req, res, next) => {
    try {
      const isLearner = req.auth!.roles.includes(ROLES.LEARNER);
      if (!isLearner) {
        res.status(200).json({ data: { eligible: true } });
        return;
      }
      const [ownLearner] = await db
        .select({ id: learners.id })
        .from(learners)
        .where(
          and(
            eq(learners.userId, req.auth!.userId),
            inArray(learners.branchId, req.auth!.branchIds),
          ),
        )
        .limit(1);
      if (!ownLearner) {
        res.status(200).json({ data: { eligible: false } });
        return;
      }
      const eligibleIds = await loadEligibleLicenceLearnerIds(db, req.auth!.branchIds);
      res.status(200).json({ data: { eligible: eligibleIds.includes(ownLearner.id) } });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/rto/cases',
    requireAuth,
    requirePermission(PERMISSIONS.LEARNER_READ),
    async (req, res, next) => {
      try {
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const allowedLearnerIds = await resolveAccessibleLearnerIds(db, req.auth!);
        if (allowedLearnerIds !== null && allowedLearnerIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const caseConds = [inArray(rtoCases.branchId, branchIds)];
        if (allowedLearnerIds !== null) caseConds.push(inArray(rtoCases.learnerId, allowedLearnerIds));

        const caseRows = await db
          .select({
            id: rtoCases.id,
            learnerId: rtoCases.learnerId,
            learnerName: learners.fullName,
            learnerCode: learners.learnerCode,
            enrolmentId: rtoCases.enrolmentId,
            licenceStatus: rtoCases.licenceStatus,
            llNumber: rtoCases.llNumber,
            applicationDate: rtoCases.applicationDate,
            issueDate: rtoCases.issueDate,
            expiryDate: rtoCases.expiryDate,
            formAssistanceStatus: rtoCases.formAssistanceStatus,
            docsCollected: rtoCases.docsCollected,
            notes: rtoCases.notes,
            updatedAt: rtoCases.updatedAt,
          })
          .from(rtoCases)
          .innerJoin(learners, eq(rtoCases.learnerId, learners.id))
          .where(and(...caseConds))
          .orderBy(desc(rtoCases.updatedAt));

        const caseIds = caseRows.map((c) => c.id);
        const apptRows =
          caseIds.length > 0
            ? await db
                .select({
                  id: testAppointments.id,
                  rtoCaseId: testAppointments.rtoCaseId,
                  learnerId: testAppointments.learnerId,
                  appointmentDate: testAppointments.appointmentDate,
                  appointmentTime: testAppointments.appointmentTime,
                  vehicleId: testAppointments.vehicleId,
                  vehicleRegNo: vehicles.registrationNumber,
                  result: testAppointments.result,
                  attemptNumber: testAppointments.attemptNumber,
                  feedbackRequested: testAppointments.feedbackRequested,
                  notes: testAppointments.notes,
                  createdAt: testAppointments.createdAt,
                })
                .from(testAppointments)
                .leftJoin(vehicles, eq(testAppointments.vehicleId, vehicles.id))
                .where(inArray(testAppointments.rtoCaseId, caseIds))
                .orderBy(asc(testAppointments.attemptNumber), desc(testAppointments.appointmentDate))
            : [];

        const apptsByCase = new Map<string, typeof apptRows>();
        for (const appt of apptRows) {
          const list = apptsByCase.get(appt.rtoCaseId) ?? [];
          list.push(appt);
          apptsByCase.set(appt.rtoCaseId, list);
        }

        const data: RtoCaseDTO[] = caseRows.map((c) => ({
          id: c.id,
          learnerId: c.learnerId,
          learnerName: c.learnerName,
          learnerCode: c.learnerCode,
          enrolmentId: c.enrolmentId,
          licenceStatus: c.licenceStatus as LicenceStatus,
          llNumber: c.llNumber,
          applicationDate: c.applicationDate,
          issueDate: c.issueDate,
          expiryDate: c.expiryDate,
          earliestTestEligibleDate: c.issueDate ? addDaysIso(c.issueDate, 30) : null,
          expiryWarning: computeExpiryWarning(c.expiryDate),
          formAssistanceStatus: c.formAssistanceStatus as FormAssistanceStatus,
          docsCollected: c.docsCollected,
          notes: c.notes,
          appointments: (apptsByCase.get(c.id) ?? []).map((a) => ({
            id: a.id,
            rtoCaseId: a.rtoCaseId,
            learnerId: a.learnerId,
            appointmentDate: a.appointmentDate,
            appointmentTime: a.appointmentTime,
            vehicleId: a.vehicleId,
            vehicleRegNo: a.vehicleRegNo ?? null,
            result: a.result as TestResult,
            attemptNumber: a.attemptNumber,
            feedbackRequested: a.feedbackRequested,
            notes: a.notes,
            createdAt: a.createdAt.toISOString(),
          })),
          updatedAt: c.updatedAt.toISOString(),
        }));

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/rto/cases',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ADMISSION_MANAGE),
    async (req, res, next) => {
      try {
        const input = parseBody(upsertRtoCaseSchema, req);
        const [learner] = await db
          .select()
          .from(learners)
          .where(
            and(eq(learners.id, input.learnerId), inArray(learners.branchId, req.auth!.branchIds)),
          )
          .limit(1);
        if (!learner) throw notFoundError('Learner not found.');

        // Enforce licence plan entitlement (LICENCE_ASSISTANCE) server-side
        const eligibleIds = await loadEligibleLicenceLearnerIds(db, [learner.branchId]);
        if (!eligibleIds.includes(learner.id)) {
          throw forbiddenError(
            ERROR_CODES.FORBIDDEN,
            'RTO & Learner Licence tracking is only available for learners enrolled in a licence plan (such as Car + Licence).',
          );
        }

        if (input.enrolmentId) {
          const [enr] = await db
            .select({ id: enrolments.id })
            .from(enrolments)
            .where(
              and(eq(enrolments.id, input.enrolmentId), eq(enrolments.learnerId, learner.id)),
            )
            .limit(1);
          if (!enr) throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid enrolment.');
        }

        const [existing] = await db
          .select({ id: rtoCases.id })
          .from(rtoCases)
          .where(and(eq(rtoCases.branchId, learner.branchId), eq(rtoCases.learnerId, learner.id)))
          .limit(1);

        const record = existing
          ? (
              await db
                .update(rtoCases)
                .set({
                  enrolmentId: input.enrolmentId ?? null,
                  licenceStatus: input.licenceStatus,
                  llNumber: input.llNumber ?? null,
                  applicationDate: input.applicationDate ?? null,
                  issueDate: input.issueDate ?? null,
                  expiryDate: input.expiryDate ?? null,
                  formAssistanceStatus: input.formAssistanceStatus,
                  docsCollected: input.docsCollected,
                  notes: input.notes ?? null,
                  updatedByUserId: req.auth!.userId,
                  updatedAt: new Date(),
                })
                .where(eq(rtoCases.id, existing.id))
                .returning()
            )[0]!
          : (
              await db
                .insert(rtoCases)
                .values({
                  branchId: learner.branchId,
                  learnerId: learner.id,
                  enrolmentId: input.enrolmentId ?? null,
                  licenceStatus: input.licenceStatus,
                  llNumber: input.llNumber ?? null,
                  applicationDate: input.applicationDate ?? null,
                  issueDate: input.issueDate ?? null,
                  expiryDate: input.expiryDate ?? null,
                  formAssistanceStatus: input.formAssistanceStatus,
                  docsCollected: input.docsCollected,
                  notes: input.notes ?? null,
                  updatedByUserId: req.auth!.userId,
                })
                .returning()
            )[0]!;

        await auditService.record({
          branchId: learner.branchId,
          actorUserId: req.auth!.userId,
          action: existing ? 'rto.case_updated' : 'rto.case_created',
          targetType: 'rto_case',
          targetId: record.id,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: {
            licenceStatus: record.licenceStatus,
            issueDate: record.issueDate,
            expiryDate: record.expiryDate,
          },
        });

        res.status(existing ? 200 : 201).json({ data: record });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/rto/cases/:caseId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ADMISSION_MANAGE),
    async (req, res, next) => {
      try {
        const caseId = parseParam(uuidSchema, req.params.caseId, 'caseId');
        const input = parseBody(updateRtoCaseSchema, req);

        const [existing] = await db
          .select()
          .from(rtoCases)
          .where(and(eq(rtoCases.id, caseId), inArray(rtoCases.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!existing) throw notFoundError('RTO case not found.');

        const [updated] = await db
          .update(rtoCases)
          .set({
            ...(input.licenceStatus !== undefined ? { licenceStatus: input.licenceStatus } : {}),
            ...(input.llNumber !== undefined ? { llNumber: input.llNumber } : {}),
            ...(input.applicationDate !== undefined
              ? { applicationDate: input.applicationDate }
              : {}),
            ...(input.issueDate !== undefined ? { issueDate: input.issueDate } : {}),
            ...(input.expiryDate !== undefined ? { expiryDate: input.expiryDate } : {}),
            ...(input.formAssistanceStatus !== undefined
              ? { formAssistanceStatus: input.formAssistanceStatus }
              : {}),
            ...(input.docsCollected !== undefined ? { docsCollected: input.docsCollected } : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
            updatedByUserId: req.auth!.userId,
            updatedAt: new Date(),
          })
          .where(eq(rtoCases.id, caseId))
          .returning();

        await auditService.record({
          branchId: existing.branchId,
          actorUserId: req.auth!.userId,
          action: 'rto.case_updated',
          targetType: 'rto_case',
          targetId: caseId,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: { licenceStatus: updated!.licenceStatus, expiryDate: updated!.expiryDate },
        });

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/rto/cases/:caseId/appointments',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ADMISSION_MANAGE),
    async (req, res, next) => {
      try {
        const caseId = parseParam(uuidSchema, req.params.caseId, 'caseId');
        const input = parseBody(createTestAppointmentSchema, req);

        const [rtoCase] = await db
          .select()
          .from(rtoCases)
          .where(and(eq(rtoCases.id, caseId), inArray(rtoCases.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!rtoCase) throw notFoundError('RTO case not found.');

        if (input.vehicleId) {
          const [veh] = await db
            .select({ id: vehicles.id })
            .from(vehicles)
            .where(and(eq(vehicles.id, input.vehicleId), eq(vehicles.branchId, rtoCase.branchId)))
            .limit(1);
          if (!veh) throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid vehicle.');
        }

        const existingAppts = await db
          .select({ id: testAppointments.id })
          .from(testAppointments)
          .where(eq(testAppointments.rtoCaseId, caseId));

        const [appt] = await db
          .insert(testAppointments)
          .values({
            branchId: rtoCase.branchId,
            rtoCaseId: caseId,
            learnerId: rtoCase.learnerId,
            appointmentDate: input.appointmentDate,
            appointmentTime: input.appointmentTime ?? null,
            vehicleId: input.vehicleId ?? null,
            result: input.result,
            attemptNumber: existingAppts.length + 1,
            notes: input.notes ?? null,
            createdByUserId: req.auth!.userId,
          })
          .returning();

        await auditService.record({
          branchId: rtoCase.branchId,
          actorUserId: req.auth!.userId,
          action: 'rto.appointment_scheduled',
          targetType: 'test_appointment',
          targetId: appt!.id,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: {
            appointmentDate: input.appointmentDate,
            attemptNumber: appt!.attemptNumber,
            result: appt!.result,
          },
        });

        res.status(201).json({ data: appt });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/rto/appointments/:appointmentId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ADMISSION_MANAGE),
    async (req, res, next) => {
      try {
        const appointmentId = parseParam(uuidSchema, req.params.appointmentId, 'appointmentId');
        const input = parseBody(updateTestAppointmentSchema, req);

        const [existing] = await db
          .select()
          .from(testAppointments)
          .where(
            and(
              eq(testAppointments.id, appointmentId),
              inArray(testAppointments.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!existing) throw notFoundError('Test appointment not found.');

        const [updated] = await db
          .update(testAppointments)
          .set({
            ...(input.appointmentDate !== undefined
              ? { appointmentDate: input.appointmentDate }
              : {}),
            ...(input.appointmentTime !== undefined
              ? { appointmentTime: input.appointmentTime }
              : {}),
            ...(input.vehicleId !== undefined ? { vehicleId: input.vehicleId } : {}),
            ...(input.result !== undefined ? { result: input.result } : {}),
            ...(input.feedbackRequested !== undefined
              ? { feedbackRequested: input.feedbackRequested }
              : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
            updatedAt: new Date(),
          })
          .where(eq(testAppointments.id, appointmentId))
          .returning();

        await auditService.record({
          branchId: existing.branchId,
          actorUserId: req.auth!.userId,
          action: 'rto.appointment_updated',
          targetType: 'test_appointment',
          targetId: appointmentId,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: {
            result: updated!.result,
            feedbackRequested: updated!.feedbackRequested,
          },
        });

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
