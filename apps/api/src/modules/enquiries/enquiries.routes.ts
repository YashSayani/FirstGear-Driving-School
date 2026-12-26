import { Router, type RequestHandler } from 'express';
import { and, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import {
  convertEnquirySchema,
  createEnquirySchema,
  createFollowupSchema,
  duplicateEnquiryQuerySchema,
  listEnquiriesQuerySchema,
  PERMISSIONS,
  updateEnquirySchema,
  uuidSchema,
  type EnquiryDTO,
  type EnquirySource,
  type EnquiryStatus,
  type PermissionCode,
  type VehicleCategory,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { courses, enquiries, enquiryFollowups, learners, users } from '../../db/schema/index.js';
import { conflictError, notFoundError, validationError } from '../../lib/errors.js';
import { parseBody, parseParam, parseQuery } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import {
  createEnrolmentWithLedgerSnapshot,
  generateLearnerCode,
  mapLearnerRow,
} from '../learners/learners.helpers.js';

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

function todayIstIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function assertNotPastDate(dateStr: string | null | undefined, field: 'followUpDate' | 'nextFollowUpDate', label: string) {
  if (dateStr && dateStr < todayIstIso()) {
    throw validationError(`${label} cannot be in the past.`, {
      [field]: `${label} cannot be in the past.`,
    });
  }
}

export function createEnquiriesRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  // Duplicate phone warning check (FR-LEAD-05 — warns only, never auto-merges)
  router.get(
    '/duplicates',
    requireAuth,
    requirePermission(PERMISSIONS.ENQUIRY_READ),
    async (req, res, next) => {
      try {
        const query = parseQuery(duplicateEnquiryQuerySchema, req);
        const branchIds = req.auth!.branchIds;
        const tail = normalizePhoneDigits(query.phone);
        if (branchIds.length === 0 || tail.length < 4) {
          res.status(200).json({ data: [] });
          return;
        }
        const rows = await db
          .select({
            id: enquiries.id,
            fullName: enquiries.fullName,
            phone: enquiries.phone,
            status: enquiries.status,
            createdAt: enquiries.createdAt,
          })
          .from(enquiries)
          .where(and(inArray(enquiries.branchId, branchIds), ilike(enquiries.phone, `%${tail}`)))
          .orderBy(desc(enquiries.createdAt))
          .limit(5);

        res.status(200).json({
          data: rows.map((r) => ({
            ...r,
            createdAt: r.createdAt.toISOString(),
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/',
    requireAuth,
    requirePermission(PERMISSIONS.ENQUIRY_READ),
    async (req, res, next) => {
      try {
        const query = parseQuery(listEnquiriesQuerySchema, req);
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({
            data: [],
            pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 1 },
          });
          return;
        }

        const conditions = [inArray(enquiries.branchId, branchIds)];
        if (query.status) conditions.push(eq(enquiries.status, query.status));
        if (query.search) {
          const pattern = `%${query.search}%`;
          const cond = or(
            ilike(enquiries.fullName, pattern),
            ilike(enquiries.phone, pattern),
          );
          if (cond) conditions.push(cond);
        }

        const whereClause = and(...conditions);
        const offset = (query.page - 1) * query.pageSize;

        const [totalRow] = await db.select({ total: count() }).from(enquiries).where(whereClause);
        const rows = await db
          .select({
            id: enquiries.id,
            branchId: enquiries.branchId,
            fullName: enquiries.fullName,
            phone: enquiries.phone,
            preferredContactMethod: enquiries.preferredContactMethod,
            source: enquiries.source,
            interestedCourseId: enquiries.interestedCourseId,
            interestedCourseName: courses.name,
            vehicleCategory: enquiries.vehicleCategory,
            preferredSchedule: enquiries.preferredSchedule,
            pickupRequired: enquiries.pickupRequired,
            notes: enquiries.notes,
            status: enquiries.status,
            assignedStaffUserId: enquiries.assignedStaffUserId,
            assignedStaffName: users.fullName,
            followUpDate: enquiries.followUpDate,
            convertedLearnerId: enquiries.convertedLearnerId,
            createdAt: enquiries.createdAt,
            updatedAt: enquiries.updatedAt,
          })
          .from(enquiries)
          .leftJoin(courses, eq(enquiries.interestedCourseId, courses.id))
          .leftJoin(users, eq(enquiries.assignedStaffUserId, users.id))
          .where(whereClause)
          .orderBy(desc(enquiries.createdAt))
          .limit(query.pageSize)
          .offset(offset);

        const data: EnquiryDTO[] = rows.map((r) => ({
          id: r.id,
          branchId: r.branchId,
          fullName: r.fullName,
          phone: r.phone,
          preferredContactMethod: r.preferredContactMethod,
          source: r.source as EnquirySource,
          interestedCourseId: r.interestedCourseId,
          interestedCourseName: r.interestedCourseName ?? null,
          vehicleCategory: (r.vehicleCategory as VehicleCategory | null) ?? null,
          preferredSchedule: r.preferredSchedule,
          pickupRequired: r.pickupRequired,
          notes: r.notes,
          status: r.status as EnquiryStatus,
          assignedStaffUserId: r.assignedStaffUserId,
          assignedStaffName: r.assignedStaffName ?? null,
          followUpDate: r.followUpDate,
          convertedLearnerId: r.convertedLearnerId,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        }));

        const total = Number(totalRow?.total ?? 0);
        res.status(200).json({
          data,
          pagination: {
            page: query.page,
            pageSize: query.pageSize,
            total,
            totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ENQUIRY_MANAGE),
    async (req, res, next) => {
      try {
        const input = parseBody(createEnquirySchema, req);
        assertNotPastDate(input.followUpDate, 'followUpDate', 'Follow-up date');
        const branchId = req.auth!.branchIds[0];
        if (!branchId) throw notFoundError('No active branch assigned.');

        const tail = normalizePhoneDigits(input.phone);
        const possibleDuplicates =
          tail.length >= 4
            ? await db
                .select({
                  id: enquiries.id,
                  fullName: enquiries.fullName,
                  phone: enquiries.phone,
                  status: enquiries.status,
                })
                .from(enquiries)
                .where(and(eq(enquiries.branchId, branchId), ilike(enquiries.phone, `%${tail}`)))
                .limit(5)
            : [];

        const created = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(enquiries)
            .values({
              branchId,
              fullName: input.fullName,
              phone: input.phone,
              preferredContactMethod: input.preferredContactMethod ?? null,
              source: input.source,
              interestedCourseId: input.interestedCourseId ?? null,
              vehicleCategory: input.vehicleCategory ?? null,
              preferredSchedule: input.preferredSchedule ?? null,
              pickupRequired: input.pickupRequired,
              notes: input.notes ?? null,
              status: 'NEW',
              assignedStaffUserId: input.assignedStaffUserId ?? req.auth!.userId,
              followUpDate: input.followUpDate ?? null,
              createdByUserId: req.auth!.userId,
            })
            .returning();
          if (!row) throw new Error('Failed to create enquiry.');

          await auditService.record(
            {
              branchId,
              actorUserId: req.auth!.userId,
              action: 'enquiry.created',
              targetType: 'enquiry',
              targetId: row.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: { source: input.source, status: 'NEW' },
            },
            tx,
          );
          return row;
        });

        res.status(201).json({
          data: {
            ...created,
            createdAt: created.createdAt.toISOString(),
            updatedAt: created.updatedAt.toISOString(),
          },
          duplicateWarnings: possibleDuplicates,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:enquiryId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ENQUIRY_MANAGE),
    async (req, res, next) => {
      try {
        const enquiryId = parseParam(uuidSchema, req.params.enquiryId, 'enquiryId');
        const input = parseBody(updateEnquirySchema, req);

        const [existing] = await db
          .select()
          .from(enquiries)
          .where(
            and(eq(enquiries.id, enquiryId), inArray(enquiries.branchId, req.auth!.branchIds)),
          )
          .limit(1);
        if (!existing) throw notFoundError('Enquiry not found.');
        if (existing.status === 'CONVERTED' && input.status && input.status !== 'CONVERTED') {
          throw conflictError(
            'INVALID_STATE_TRANSITION',
            'Converted enquiries cannot be moved back to an earlier status.',
          );
        }
        if (input.followUpDate && input.followUpDate !== existing.followUpDate) {
          assertNotPastDate(input.followUpDate, 'followUpDate', 'Follow-up date');
        }

        const [updated] = await db
          .update(enquiries)
          .set({
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.interestedCourseId !== undefined
              ? { interestedCourseId: input.interestedCourseId }
              : {}),
            ...(input.vehicleCategory !== undefined
              ? { vehicleCategory: input.vehicleCategory }
              : {}),
            ...(input.preferredSchedule !== undefined
              ? { preferredSchedule: input.preferredSchedule }
              : {}),
            ...(input.pickupRequired !== undefined ? { pickupRequired: input.pickupRequired } : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
            ...(input.followUpDate !== undefined ? { followUpDate: input.followUpDate } : {}),
            ...(input.assignedStaffUserId !== undefined
              ? { assignedStaffUserId: input.assignedStaffUserId }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(enquiries.id, enquiryId))
          .returning();

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:enquiryId/followups',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ENQUIRY_MANAGE),
    async (req, res, next) => {
      try {
        const enquiryId = parseParam(uuidSchema, req.params.enquiryId, 'enquiryId');
        const input = parseBody(createFollowupSchema, req);
        assertNotPastDate(input.nextFollowUpDate, 'nextFollowUpDate', 'Next follow-up date');

        const [existing] = await db
          .select()
          .from(enquiries)
          .where(
            and(eq(enquiries.id, enquiryId), inArray(enquiries.branchId, req.auth!.branchIds)),
          )
          .limit(1);
        if (!existing) throw notFoundError('Enquiry not found.');

        const followup = await db.transaction(async (tx) => {
          const [created] = await tx
            .insert(enquiryFollowups)
            .values({
              enquiryId,
              staffUserId: req.auth!.userId,
              outcome: input.outcome,
              notes: input.notes ?? null,
              nextFollowUpDate: input.nextFollowUpDate ?? null,
            })
            .returning();

          if (existing.status !== 'CONVERTED') {
            await tx
              .update(enquiries)
              .set({
                ...(input.nextStatus ? { status: input.nextStatus } : {}),
                ...(input.nextFollowUpDate !== undefined
                  ? { followUpDate: input.nextFollowUpDate }
                  : {}),
                updatedAt: new Date(),
              })
              .where(eq(enquiries.id, enquiryId));
          }

          return created;
        });

        res.status(201).json({ data: followup });
      } catch (err) {
        next(err);
      }
    },
  );

  // Zero-rekey conversion: Enquiry -> Learner + optional Enrolment + Ledger Grant (FR-LEAD-06)
  router.post(
    '/:enquiryId/convert',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ENQUIRY_MANAGE),
    requirePermission(PERMISSIONS.LEARNER_CREATE),
    async (req, res, next) => {
      try {
        const enquiryId = parseParam(uuidSchema, req.params.enquiryId, 'enquiryId');
        const input = parseBody(convertEnquirySchema, req);

        const result = await db.transaction(async (tx) => {
          const [existing] = await tx
            .select()
            .from(enquiries)
            .where(
              and(eq(enquiries.id, enquiryId), inArray(enquiries.branchId, req.auth!.branchIds)),
            )
            .limit(1);
          if (!existing) throw notFoundError('Enquiry not found.');
          if (existing.status === 'CONVERTED' || existing.convertedLearnerId) {
            throw conflictError(
              'INVALID_STATE_TRANSITION',
              'This enquiry has already been converted to a learner.',
            );
          }

          const [createdLearner] = await tx
            .insert(learners)
            .values({
              branchId: existing.branchId,
              learnerCode: generateLearnerCode(),
              fullName: existing.fullName,
              phone: existing.phone,
              email: input.email ?? null,
              dateOfBirth: input.dateOfBirth ?? null,
              address: input.address ?? null,
              emergencyContactName: input.emergencyContactName ?? null,
              emergencyContactPhone: input.emergencyContactPhone ?? null,
              pickupRequired: existing.pickupRequired,
              pickupAddress: input.pickupAddress ?? null,
              pickupNotes: input.pickupNotes ?? null,
              isActive: true,
            })
            .returning();
          if (!createdLearner) throw new Error('Failed to create learner.');

          const targetCourseId = input.courseId ?? existing.interestedCourseId;
          let enrolmentSummary: {
            enrolmentId: string;
            agreedPricePaise: number;
            courseName: string;
          } | null = null;

          if (targetCourseId) {
            enrolmentSummary = await createEnrolmentWithLedgerSnapshot(tx, {
              branchId: existing.branchId,
              learnerId: createdLearner.id,
              courseId: targetCourseId,
              sourceEnquiryId: enquiryId,
              actorUserId: req.auth!.userId,
            });
          }

          await tx
            .update(enquiries)
            .set({
              status: 'CONVERTED',
              convertedLearnerId: createdLearner.id,
              updatedAt: new Date(),
            })
            .where(eq(enquiries.id, enquiryId));

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: 'enquiry.converted',
              targetType: 'enquiry',
              targetId: enquiryId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                learnerId: createdLearner.id,
                enrolmentId: enrolmentSummary?.enrolmentId ?? null,
                agreedPricePaise: enrolmentSummary?.agreedPricePaise ?? null,
              },
            },
            tx,
          );

          return {
            learner: mapLearnerRow(createdLearner, enrolmentSummary ? 1 : 0),
            enrolment: enrolmentSummary,
          };
        });

        res.status(201).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
