import { Router, type RequestHandler } from 'express';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import {
  ERROR_CODES,
  generateCompPeriodSchema,
  PERMISSIONS,
  updateCompPeriodSchema,
  upsertCompRuleSchema,
  uuidSchema,
  type CompensationModel,
  type CompensationStatus,
  type InstructorCompRecordDTO,
  type InstructorCompRuleDTO,
  type PermissionCode,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import {
  instructorCompRecords,
  instructorCompRules,
  instructors,
  lessons,
  users,
} from '../../db/schema/index.js';
import { AppError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';

export function createCompensationRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  // Admin sees all branch instructors; Instructor sees ONLY own rules/records
  router.get(
    '/compensation/summary',
    requireAuth,
    requirePermission(PERMISSIONS.COMPENSATION_READ),
    async (req, res, next) => {
      try {
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: { rules: [], records: [] } });
          return;
        }
        const canManage = req.auth!.permissions.includes(PERMISSIONS.COMPENSATION_MANAGE);

        let ownInstructorId: string | null = null;
        if (!canManage) {
          const [inst] = await db
            .select({ id: instructors.id })
            .from(instructors)
            .where(eq(instructors.userId, req.auth!.userId))
            .limit(1);
          if (!inst) {
            res.status(200).json({ data: { rules: [], records: [] } });
            return;
          }
          ownInstructorId = inst.id;
        }

        const ruleRows = await db
          .select({
            id: instructorCompRules.id,
            instructorId: instructorCompRules.instructorId,
            instructorName: users.fullName,
            model: instructorCompRules.model,
            ratePaise: instructorCompRules.ratePaise,
            policyStatus: instructorCompRules.policyStatus,
            notes: instructorCompRules.notes,
            updatedAt: instructorCompRules.updatedAt,
          })
          .from(instructorCompRules)
          .innerJoin(instructors, eq(instructorCompRules.instructorId, instructors.id))
          .innerJoin(users, eq(instructors.userId, users.id))
          .where(
            ownInstructorId
              ? eq(instructorCompRules.instructorId, ownInstructorId)
              : inArray(instructorCompRules.branchId, branchIds),
          );

        const recRows = await db
          .select({
            id: instructorCompRecords.id,
            instructorId: instructorCompRecords.instructorId,
            instructorName: users.fullName,
            periodStart: instructorCompRecords.periodStart,
            periodEnd: instructorCompRecords.periodEnd,
            approvedLessonsCount: instructorCompRecords.approvedLessonsCount,
            approvedMinutes: instructorCompRecords.approvedMinutes,
            computedAmountPaise: instructorCompRecords.computedAmountPaise,
            adjustmentPaise: instructorCompRecords.adjustmentPaise,
            adjustmentReason: instructorCompRecords.adjustmentReason,
            status: instructorCompRecords.status,
            approvedAt: instructorCompRecords.approvedAt,
            createdAt: instructorCompRecords.createdAt,
          })
          .from(instructorCompRecords)
          .innerJoin(instructors, eq(instructorCompRecords.instructorId, instructors.id))
          .innerJoin(users, eq(instructors.userId, users.id))
          .where(
            ownInstructorId
              ? eq(instructorCompRecords.instructorId, ownInstructorId)
              : inArray(instructorCompRecords.branchId, branchIds),
          )
          .orderBy(desc(instructorCompRecords.periodStart));

        const rules: InstructorCompRuleDTO[] = ruleRows.map((r) => ({
          id: r.id,
          instructorId: r.instructorId,
          instructorName: r.instructorName,
          model: r.model as CompensationModel,
          ratePaise: r.ratePaise,
          policyStatus: r.policyStatus as 'POLICY_PENDING' | 'CONFIGURED',
          notes: r.notes,
          updatedAt: r.updatedAt.toISOString(),
        }));

        const records: InstructorCompRecordDTO[] = recRows.map((r) => ({
          id: r.id,
          instructorId: r.instructorId,
          instructorName: r.instructorName,
          periodStart: r.periodStart,
          periodEnd: r.periodEnd,
          approvedLessonsCount: r.approvedLessonsCount,
          approvedMinutes: r.approvedMinutes,
          computedAmountPaise: r.computedAmountPaise,
          adjustmentPaise: r.adjustmentPaise,
          totalPayablePaise: Math.max(0, r.computedAmountPaise + r.adjustmentPaise),
          adjustmentReason: r.adjustmentReason,
          status: r.status as CompensationStatus,
          approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        }));

        res.status(200).json({ data: { rules, records } });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/compensation/rules/:instructorId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.COMPENSATION_MANAGE),
    async (req, res, next) => {
      try {
        const instructorId = parseParam(uuidSchema, req.params.instructorId, 'instructorId');
        const input = parseBody(upsertCompRuleSchema, req);

        const [inst] = await db
          .select()
          .from(instructors)
          .where(
            and(
              eq(instructors.id, instructorId),
              inArray(instructors.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!inst) throw notFoundError('Instructor not found.');

        const [existing] = await db
          .select({ id: instructorCompRules.id })
          .from(instructorCompRules)
          .where(eq(instructorCompRules.instructorId, instructorId))
          .limit(1);

        const row = existing
          ? (
              await db
                .update(instructorCompRules)
                .set({
                  model: input.model,
                  ratePaise: input.ratePaise,
                  policyStatus: input.policyStatus,
                  notes: input.notes ?? null,
                  updatedByUserId: req.auth!.userId,
                  updatedAt: new Date(),
                })
                .where(eq(instructorCompRules.id, existing.id))
                .returning()
            )[0]!
          : (
              await db
                .insert(instructorCompRules)
                .values({
                  branchId: inst.branchId,
                  instructorId,
                  model: input.model,
                  ratePaise: input.ratePaise,
                  policyStatus: input.policyStatus,
                  notes: input.notes ?? null,
                  updatedByUserId: req.auth!.userId,
                })
                .returning()
            )[0]!;

        await auditService.record({
          branchId: inst.branchId,
          actorUserId: req.auth!.userId,
          action: 'compensation.rule_updated',
          targetType: 'instructor',
          targetId: instructorId,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: { model: input.model, ratePaise: input.ratePaise },
        });

        res.status(200).json({ data: row });
      } catch (err) {
        next(err);
      }
    },
  );

  // Generates a DRAFT compensation period strictly from COMPLETED lessons (never SCHEDULED — FR-COMP-04!)
  router.post(
    '/compensation/periods',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.COMPENSATION_MANAGE),
    async (req, res, next) => {
      try {
        const input = parseBody(generateCompPeriodSchema, req);
        const [inst] = await db
          .select()
          .from(instructors)
          .where(
            and(
              eq(instructors.id, input.instructorId),
              inArray(instructors.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!inst) throw notFoundError('Instructor not found.');

        const [rule] = await db
          .select()
          .from(instructorCompRules)
          .where(eq(instructorCompRules.instructorId, input.instructorId))
          .limit(1);
        if (!rule) {
          throw new AppError(
            400,
            ERROR_CODES.VALIDATION_ERROR,
            'Configure a compensation rule for this instructor before generating a period.',
          );
        }

        const startUtc = new Date(`${input.periodStart}T00:00:00+05:30`);
        const endUtc = new Date(`${input.periodEnd}T23:59:59+05:30`);

        const completedLessons = await db
          .select({ startsAt: lessons.startsAt, endsAt: lessons.endsAt })
          .from(lessons)
          .where(
            and(
              eq(lessons.instructorId, input.instructorId),
              eq(lessons.status, 'COMPLETED'),
              gte(lessons.startsAt, startUtc),
              lte(lessons.startsAt, endUtc),
            ),
          );

        const approvedLessonsCount = completedLessons.length;
        const approvedMinutes = completedLessons.reduce(
          (sum, l) =>
            sum + Math.max(0, Math.round((l.endsAt.getTime() - l.startsAt.getTime()) / 60_000)),
          0,
        );

        let computedAmountPaise = 0;
        if (rule.model === 'PER_LESSON') {
          computedAmountPaise = approvedLessonsCount * rule.ratePaise;
        } else if (rule.model === 'HOURLY') {
          computedAmountPaise = Math.round((approvedMinutes / 60) * rule.ratePaise);
        }

        const [created] = await db
          .insert(instructorCompRecords)
          .values({
            branchId: inst.branchId,
            instructorId: inst.id,
            periodStart: input.periodStart,
            periodEnd: input.periodEnd,
            approvedLessonsCount,
            approvedMinutes,
            computedAmountPaise,
            adjustmentPaise: 0,
            status: 'DRAFT',
          })
          .returning();

        await auditService.record({
          branchId: inst.branchId,
          actorUserId: req.auth!.userId,
          action: 'compensation.period_generated',
          targetType: 'instructor_comp_record',
          targetId: created!.id,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: { approvedLessonsCount, approvedMinutes, computedAmountPaise },
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/compensation/periods/:periodId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.COMPENSATION_MANAGE),
    async (req, res, next) => {
      try {
        const periodId = parseParam(uuidSchema, req.params.periodId, 'periodId');
        const input = parseBody(updateCompPeriodSchema, req);

        const [existing] = await db
          .select()
          .from(instructorCompRecords)
          .where(
            and(
              eq(instructorCompRecords.id, periodId),
              inArray(instructorCompRecords.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!existing) throw notFoundError('Compensation record not found.');

        const [updated] = await db
          .update(instructorCompRecords)
          .set({
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.status === 'APPROVED' && !existing.approvedAt
              ? { approvedByUserId: req.auth!.userId, approvedAt: new Date() }
              : {}),
            ...(input.adjustmentPaise !== undefined
              ? { adjustmentPaise: input.adjustmentPaise }
              : {}),
            ...(input.adjustmentReason !== undefined
              ? { adjustmentReason: input.adjustmentReason }
              : {}),
          })
          .where(eq(instructorCompRecords.id, periodId))
          .returning();

        await auditService.record({
          branchId: existing.branchId,
          actorUserId: req.auth!.userId,
          action: 'compensation.period_updated',
          targetType: 'instructor_comp_record',
          targetId: periodId,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          beforeSummary: { status: existing.status, adjustmentPaise: existing.adjustmentPaise },
          afterSummary: {
            status: updated!.status,
            adjustmentPaise: updated!.adjustmentPaise,
            adjustmentReason: updated!.adjustmentReason,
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
