import { Router, type RequestHandler } from 'express';
import { and, asc, count, desc, eq, gt, gte, inArray, lt, lte, ne, or } from 'drizzle-orm';
import {
  ACTIVE_BLOCKING_LESSON_STATUSES,
  cancelLessonSchema,
  completeLessonSchema,
  createLeaveSchema,
  createLessonSchema,
  createTrialBookingSchema,
  ERROR_CODES,
  listLessonsQuerySchema,
  PERMISSIONS,
  rescheduleLessonSchema,
  ROLES,
  selfBookLessonSchema,
  setAvailabilitySchema,
  UNAVAILABLE_VEHICLE_STATUSES,
  uuidSchema,
  type EntitlementType,
  type LessonDTO,
  type LessonStatus,
  type PermissionCode,
  type SelfBookingOptionsDTO,
  type VehicleCategory,
  type VehicleStatus,
} from '@firstgear/shared';
import type { DbClient, DbExecutor } from '../../db/index.js';
import {
  enquiries,
  enrolments,
  entitlementLedger,
  instructorAvailability,
  instructorLeaves,
  instructors,
  learners,
  lessonEvents,
  lessons,
  users,
  vehicles,
} from '../../db/schema/index.js';
import { AppError, conflictError, forbiddenError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam, parseQuery } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { resolveAccessibleLearnerIds } from '../auth/scope.js';
import { emitLessonLifecycleNotifications } from '../notifications/notifications.service.js';
import { loadBranchSchedulingSettings } from '../settings/settings.service.js';
import {
  DEFAULT_CANCELLATION_THRESHOLD_HOURS,
  findHolidayForDate,
  isLateCancellation,
  isWithinOperatingHours,
  matchesAvailabilityRules,
  violatesTravelBuffer,
} from './scheduling.rules.js';

async function getRemainingEntitlement(
  executor: DbExecutor,
  enrolmentId: string,
  entitlementType: string,
): Promise<number> {
  const rows = await executor
    .select({ delta: entitlementLedger.delta })
    .from(entitlementLedger)
    .where(
      and(
        eq(entitlementLedger.enrolmentId, enrolmentId),
        eq(entitlementLedger.entitlementType, entitlementType),
      ),
    );
  return rows.reduce((sum, r) => sum + r.delta, 0);
}

async function consumeLessonEntitlementOnce(
  tx: DbExecutor,
  input: {
    branchId: string;
    enrolmentId: string;
    entitlementType: string;
    lessonId: string;
    reason: 'LESSON_COMPLETED' | 'LATE_CANCELLATION';
    actorUserId: string;
  },
): Promise<boolean> {
  // Unique idempotency_key guarantees a lesson can NEVER consume more than once (BR-04, FR-LESSON-08)
  const inserted = await tx
    .insert(entitlementLedger)
    .values({
      branchId: input.branchId,
      enrolmentId: input.enrolmentId,
      entitlementType: input.entitlementType,
      delta: -1,
      reason: input.reason,
      referenceType: 'lesson',
      referenceId: input.lessonId,
      idempotencyKey: `lesson:${input.lessonId}:consume`,
      actorUserId: input.actorUserId,
    })
    .onConflictDoNothing({ target: entitlementLedger.idempotencyKey })
    .returning({ id: entitlementLedger.id });

  return inserted.length > 0;
}

async function validateBookingEligibility(
  tx: DbExecutor,
  input: {
    branchIds: string[];
    enrolmentId: string;
    instructorId: string;
    vehicleId: string;
    entitlementType: EntitlementType;
    startsAt: Date;
    skipEntitlementCheck?: boolean;
    excludeLessonId?: string;
  },
) {
  const [enrolment] = await tx
    .select()
    .from(enrolments)
    .where(and(eq(enrolments.id, input.enrolmentId), inArray(enrolments.branchId, input.branchIds)))
    .limit(1);
  if (!enrolment || enrolment.status !== 'ACTIVE') {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Enrolment is not active.');
  }

  const [learner] = await tx
    .select()
    .from(learners)
    .where(eq(learners.id, enrolment.learnerId))
    .limit(1);
  if (!learner || !learner.isActive) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Learner is not active.');
  }

  if (!input.skipEntitlementCheck) {
    const remaining = await getRemainingEntitlement(tx, enrolment.id, input.entitlementType);
    if (remaining <= 0) {
      throw conflictError(
        ERROR_CODES.INSUFFICIENT_ENTITLEMENT,
        `No remaining ${input.entitlementType.toLowerCase()} sessions on this enrolment.`,
      );
    }
  }

  // Reject past-start bookings and reschedules using server time (BOOK-13)
  if (input.startsAt.getTime() <= Date.now()) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Lessons cannot be booked or rescheduled in the past.',
    );
  }

  const durationMs = enrolment.lessonDurationMinutesSnapshot * 60 * 1000;
  const endsAt = new Date(input.startsAt.getTime() + durationMs);

  // Load branch-configured operating hours, holidays & travel buffer (SET-01, BOOK-05)
  const branchConfig = await loadBranchSchedulingSettings(tx, enrolment.branchId);
  const { operatingHours, holidays, pickupTravelBufferMinutes } = branchConfig;

  // School operating hours in branch timezone (FR-BOOK-01, SET-01)
  if (
    !isWithinOperatingHours(
      input.startsAt,
      endsAt,
      operatingHours.start,
      operatingHours.end,
      operatingHours.timezone,
    )
  ) {
    throw new AppError(
      400,
      ERROR_CODES.OUTSIDE_OPERATING_HOURS,
      `Lessons must start and end between ${operatingHours.start} and ${operatingHours.end} (${operatingHours.timezone}) on the same day.`,
    );
  }

  // Configured school holidays (SET-01)
  const holiday = findHolidayForDate(input.startsAt, holidays, operatingHours.timezone);
  if (holiday) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      `Cannot schedule on configured holiday: ${holiday.label} (${holiday.date}).`,
    );
  }

  const [instructor] = await tx
    .select()
    .from(instructors)
    .where(
      and(eq(instructors.id, input.instructorId), eq(instructors.branchId, enrolment.branchId)),
    )
    .limit(1);
  if (!instructor || !instructor.isActive || instructor.employmentStatus !== 'ACTIVE') {
    throw conflictError(ERROR_CODES.INSTRUCTOR_UNAVAILABLE, 'Selected instructor is unavailable.');
  }

  const requiredCategory = enrolment.vehicleCategorySnapshot as VehicleCategory;
  if (!instructor.vehicleCategories.includes(requiredCategory)) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      `Selected instructor is not qualified to teach ${requiredCategory === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car'} lessons.`,
    );
  }

  const rules = await tx
    .select()
    .from(instructorAvailability)
    .where(eq(instructorAvailability.instructorId, instructor.id));
  if (!matchesAvailabilityRules(input.startsAt, endsAt, rules, operatingHours.timezone)) {
    throw conflictError(
      ERROR_CODES.INSTRUCTOR_UNAVAILABLE,
      'Requested slot is outside the instructor’s weekly availability.',
    );
  }

  // Check instructor leave overlap
  const [overlappingLeave] = await tx
    .select({ id: instructorLeaves.id })
    .from(instructorLeaves)
    .where(
      and(
        eq(instructorLeaves.instructorId, instructor.id),
        eq(instructorLeaves.status, 'ACTIVE'),
        lt(instructorLeaves.startsAt, endsAt),
        gt(instructorLeaves.endsAt, input.startsAt),
      ),
    )
    .limit(1);
  if (overlappingLeave) {
    throw conflictError(
      ERROR_CODES.INSTRUCTOR_UNAVAILABLE,
      'Selected instructor has reported leave/unavailability during this time.',
    );
  }

  const [vehicle] = await tx
    .select()
    .from(vehicles)
    .where(and(eq(vehicles.id, input.vehicleId), eq(vehicles.branchId, enrolment.branchId)))
    .limit(1);
  if (
    !vehicle ||
    !vehicle.isActive ||
    UNAVAILABLE_VEHICLE_STATUSES.includes(vehicle.status as VehicleStatus)
  ) {
    throw conflictError(
      ERROR_CODES.VEHICLE_UNAVAILABLE,
      'Selected vehicle is marked unavailable (Maintenance, Breakdown, or Inactive).',
    );
  }
  if (vehicle.vehicleCategory !== requiredCategory) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Selected vehicle category does not match the learner’s enrolled course.',
    );
  }

  // Pickup travel buffer check across same instructor or same vehicle (BOOK-05)
  if (pickupTravelBufferMinutes > 0) {
    const bufferMs = pickupTravelBufferMinutes * 60 * 1000;
    const windowStart = new Date(input.startsAt.getTime() - bufferMs);
    const windowEnd = new Date(endsAt.getTime() + bufferMs);
    const nearbyConds = [
      eq(lessons.branchId, enrolment.branchId),
      inArray(lessons.status, [...ACTIVE_BLOCKING_LESSON_STATUSES]),
      or(eq(lessons.instructorId, instructor.id), eq(lessons.vehicleId, vehicle.id)),
      lt(lessons.startsAt, windowEnd),
      gt(lessons.endsAt, windowStart),
    ];
    if (input.excludeLessonId) {
      nearbyConds.push(ne(lessons.id, input.excludeLessonId));
    }
    const nearbyLessons = await tx
      .select({ startsAt: lessons.startsAt, endsAt: lessons.endsAt })
      .from(lessons)
      .where(and(...nearbyConds));

    if (violatesTravelBuffer(input.startsAt, endsAt, nearbyLessons, pickupTravelBufferMinutes)) {
      throw conflictError(
        ERROR_CODES.SLOT_CONFLICT,
        `Requires at least ${pickupTravelBufferMinutes} minutes travel buffer between lessons for the same instructor or vehicle.`,
      );
    }
  }

  return { enrolment, learner, instructor, vehicle, endsAt };
}

export function createSchedulingRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  // ---------------- Instructor Availability & Leaves ----------------
  router.get(
    '/instructors/:instructorId/availability',
    requireAuth,
    requirePermission(PERMISSIONS.INSTRUCTOR_READ),
    async (req, res, next) => {
      try {
        const instructorId = parseParam(uuidSchema, req.params.instructorId, 'instructorId');
        const [inst] = await db
          .select({ id: instructors.id })
          .from(instructors)
          .where(
            and(
              eq(instructors.id, instructorId),
              inArray(instructors.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!inst) throw notFoundError('Instructor not found.');

        const rows = await db
          .select()
          .from(instructorAvailability)
          .where(eq(instructorAvailability.instructorId, instructorId))
          .orderBy(asc(instructorAvailability.dayOfWeek), asc(instructorAvailability.startTime));
        res.status(200).json({ data: rows });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/instructors/:instructorId/availability',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.AVAILABILITY_MANAGE),
    async (req, res, next) => {
      try {
        const instructorId = parseParam(uuidSchema, req.params.instructorId, 'instructorId');
        const input = parseBody(setAvailabilitySchema, req);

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

        // Non-admins may only update their own availability
        if (!req.auth!.roles.includes(ROLES.ADMIN) && inst.userId !== req.auth!.userId) {
          throw forbiddenError(ERROR_CODES.FORBIDDEN, 'You can only update your own availability.');
        }

        const saved = await db.transaction(async (tx) => {
          await tx
            .delete(instructorAvailability)
            .where(eq(instructorAvailability.instructorId, instructorId));
          if (input.rules.length === 0) return [];
          return tx
            .insert(instructorAvailability)
            .values(
              input.rules.map((r) => ({
                instructorId,
                dayOfWeek: r.dayOfWeek,
                startTime: r.startTime,
                endTime: r.endTime,
                isActive: true,
              })),
            )
            .returning();
        });

        res.status(200).json({ data: saved });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/instructors/:instructorId/leaves',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.AVAILABILITY_MANAGE),
    async (req, res, next) => {
      try {
        const instructorId = parseParam(uuidSchema, req.params.instructorId, 'instructorId');
        const input = parseBody(createLeaveSchema, req);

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
        if (!req.auth!.roles.includes(ROLES.ADMIN) && inst.userId !== req.auth!.userId) {
          throw forbiddenError(ERROR_CODES.FORBIDDEN, 'You can only report your own leave.');
        }

        const startsAt = new Date(input.startsAt);
        const endsAt = new Date(input.endsAt);

        const result = await db.transaction(async (tx) => {
          const [leave] = await tx
            .insert(instructorLeaves)
            .values({
              branchId: inst.branchId,
              instructorId,
              startsAt,
              endsAt,
              reason: input.reason ?? null,
              status: 'ACTIVE',
              createdByUserId: req.auth!.userId,
            })
            .returning();

          const affectedBookings = await tx
            .select({
              id: lessons.id,
              startsAt: lessons.startsAt,
              endsAt: lessons.endsAt,
              learnerName: learners.fullName,
              status: lessons.status,
            })
            .from(lessons)
            .innerJoin(learners, eq(lessons.learnerId, learners.id))
            .where(
              and(
                eq(lessons.instructorId, instructorId),
                inArray(lessons.status, [...ACTIVE_BLOCKING_LESSON_STATUSES]),
                lt(lessons.startsAt, endsAt),
                gt(lessons.endsAt, startsAt),
              ),
            )
            .orderBy(asc(lessons.startsAt));

          await auditService.record(
            {
              branchId: inst.branchId,
              actorUserId: req.auth!.userId,
              action: 'instructor.leave_recorded',
              targetType: 'instructor_leave',
              targetId: leave!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                instructorId,
                affectedBookingsCount: affectedBookings.length,
              },
            },
            tx,
          );

          return {
            leave: {
              ...leave!,
              startsAt: leave!.startsAt.toISOString(),
              endsAt: leave!.endsAt.toISOString(),
              createdAt: leave!.createdAt.toISOString(),
            },
            affectedBookings: affectedBookings.map((b) => ({
              ...b,
              startsAt: b.startsAt.toISOString(),
              endsAt: b.endsAt.toISOString(),
            })),
          };
        });

        res.status(201).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  // ---------------- Lessons ----------------
  router.get(
    '/lessons',
    requireAuth,
    requirePermission(PERMISSIONS.LESSON_READ),
    async (req, res, next) => {
      try {
        const query = parseQuery(listLessonsQuerySchema, req);
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({
            data: [],
            pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 1 },
          });
          return;
        }

        const conditions = [inArray(lessons.branchId, branchIds)];

        // Enforce instructor, learner, and parent object-level scope (RBAC_MATRIX.md §4)
        const isStaffManager =
          req.auth!.roles.includes(ROLES.ADMIN) || req.auth!.roles.includes(ROLES.RECEPTIONIST);
        if (!isStaffManager) {
          if (req.auth!.roles.includes(ROLES.INSTRUCTOR)) {
            const [ownInst] = await db
              .select({ id: instructors.id })
              .from(instructors)
              .where(eq(instructors.userId, req.auth!.userId))
              .limit(1);
            if (!ownInst) {
              res.status(200).json({
                data: [],
                pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 1 },
              });
              return;
            }
            conditions.push(eq(lessons.instructorId, ownInst.id));
          } else {
            const allowedLearnerIds = await resolveAccessibleLearnerIds(db, req.auth!, {
              requireConsent: req.auth!.roles.includes(ROLES.PARENT) ? 'schedule' : undefined,
            });
            if (allowedLearnerIds !== null && allowedLearnerIds.length === 0) {
              res.status(200).json({
                data: [],
                pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 1 },
              });
              return;
            }
            if (allowedLearnerIds !== null) {
              conditions.push(inArray(lessons.learnerId, allowedLearnerIds));
            }
          }
        } else if (query.instructorId) {
          conditions.push(eq(lessons.instructorId, query.instructorId));
        }

        if (query.status) conditions.push(eq(lessons.status, query.status));
        if (query.learnerId) conditions.push(eq(lessons.learnerId, query.learnerId));
        if (query.date) {
          const dayStart = new Date(`${query.date}T00:00:00+05:30`);
          const dayEnd = new Date(`${query.date}T23:59:59.999+05:30`);
          conditions.push(gte(lessons.startsAt, dayStart), lte(lessons.startsAt, dayEnd));
        }

        const whereClause = and(...conditions);
        const offset = (query.page - 1) * query.pageSize;

        const [totalRow] = await db.select({ total: count() }).from(lessons).where(whereClause);
        const rows = await db
          .select({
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
          })
          .from(lessons)
          .leftJoin(learners, eq(lessons.learnerId, learners.id))
          .leftJoin(enquiries, eq(lessons.enquiryId, enquiries.id))
          .innerJoin(instructors, eq(lessons.instructorId, instructors.id))
          .innerJoin(users, eq(instructors.userId, users.id))
          .innerJoin(vehicles, eq(lessons.vehicleId, vehicles.id))
          .where(whereClause)
          .orderBy(desc(lessons.startsAt))
          .limit(query.pageSize)
          .offset(offset);

        const data: LessonDTO[] = rows.map((r) => ({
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
    '/lessons',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.LESSON_SCHEDULE),
    async (req, res, next) => {
      try {
        const input = parseBody(createLessonSchema, req);
        const startsAt = new Date(input.startsAt);

        const created = await db.transaction(async (tx) => {
          const { enrolment, learner, instructor, vehicle, endsAt } =
            await validateBookingEligibility(tx, {
              branchIds: req.auth!.branchIds,
              enrolmentId: input.enrolmentId,
              instructorId: input.instructorId,
              vehicleId: input.vehicleId,
              entitlementType: input.entitlementType,
              startsAt,
            });

          // Atomic INSERT — PostgreSQL EXCLUDE USING gist enforces zero overlap under concurrency (23P01 -> 409)
          const [lesson] = await tx
            .insert(lessons)
            .values({
              branchId: enrolment.branchId,
              enrolmentId: enrolment.id,
              learnerId: learner.id,
              instructorId: instructor.id,
              vehicleId: vehicle.id,
              entitlementType: input.entitlementType,
              startsAt,
              endsAt,
              status: 'SCHEDULED',
              pickupAddress: input.pickupAddress ?? learner.pickupAddress ?? null,
              preferredInstructorNote: input.preferredInstructorNote ?? null,
              notes: input.notes ?? null,
              sessionConsumed: false,
              createdByUserId: req.auth!.userId,
            })
            .returning();

          await tx.insert(lessonEvents).values({
            lessonId: lesson!.id,
            action: 'BOOKED',
            actorUserId: req.auth!.userId,
          });

          await emitLessonLifecycleNotifications(tx, {
            action: 'BOOKED',
            branchId: enrolment.branchId,
            lessonId: lesson!.id,
            learnerId: learner.id,
            instructorIds: [instructor.id],
            startsAt,
          });

          await auditService.record(
            {
              branchId: enrolment.branchId,
              actorUserId: req.auth!.userId,
              action: 'lesson.booked',
              targetType: 'lesson',
              targetId: lesson!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                learnerId: learner.id,
                instructorId: instructor.id,
                vehicleId: vehicle.id,
                startsAt: startsAt.toISOString(),
                endsAt: endsAt.toISOString(),
              },
            },
            tx,
          );

          return lesson!;
        });

        res.status(201).json({
          data: {
            ...created,
            startsAt: created.startsAt.toISOString(),
            endsAt: created.endsAt.toISOString(),
            cancelledAt: null,
            createdAt: created.createdAt.toISOString(),
            updatedAt: created.updatedAt.toISOString(),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // Scoped learner self-booking options (FR-BOOK-06 — zero other-learner or staff PII exposed)
  router.get('/scheduling/self-booking-options', requireAuth, async (req, res, next) => {
    try {
      if (!req.auth!.roles.includes(ROLES.LEARNER)) {
        throw forbiddenError(
          ERROR_CODES.FORBIDDEN,
          'Self-booking options are available to learners only.',
        );
      }
      const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      const todayIst = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayIst;
      const branchId = req.auth!.branchIds[0];
      if (!branchId) throw notFoundError('No active branch assigned.');

      const branchConfig = await loadBranchSchedulingSettings(db, branchId);
      const dayStart = new Date(`${dateStr}T00:00:00+05:30`);
      const dayEnd = new Date(`${dateStr}T23:59:59.999+05:30`);

      const [ownLearner] = await db
        .select({ id: learners.id, isActive: learners.isActive })
        .from(learners)
        .where(
          and(eq(learners.userId, req.auth!.userId), eq(learners.branchId, branchId)),
        )
        .limit(1);

      const enrolmentRows =
        ownLearner && ownLearner.isActive
          ? await db
              .select({
                id: enrolments.id,
                courseName: enrolments.courseNameSnapshot,
                vehicleCategory: enrolments.vehicleCategorySnapshot,
                lessonDurationMinutes: enrolments.lessonDurationMinutesSnapshot,
              })
              .from(enrolments)
              .where(
                and(eq(enrolments.learnerId, ownLearner.id), eq(enrolments.status, 'ACTIVE')),
              )
              .orderBy(desc(enrolments.createdAt))
          : [];

      const enrIds = enrolmentRows.map((e) => e.id);
      const ledgerRows =
        enrIds.length > 0
          ? await db
              .select({
                enrolmentId: entitlementLedger.enrolmentId,
                entitlementType: entitlementLedger.entitlementType,
                delta: entitlementLedger.delta,
              })
              .from(entitlementLedger)
              .where(inArray(entitlementLedger.enrolmentId, enrIds))
          : [];

      const instRows = await db
        .select({
          id: instructors.id,
          fullName: users.fullName,
          vehicleCategories: instructors.vehicleCategories,
        })
        .from(instructors)
        .innerJoin(users, eq(instructors.userId, users.id))
        .where(
          and(
            eq(instructors.branchId, branchId),
            eq(instructors.isActive, true),
            eq(instructors.employmentStatus, 'ACTIVE'),
          ),
        )
        .orderBy(asc(users.fullName));

      const instIds = instRows.map((i) => i.id);
      const availRows =
        instIds.length > 0
          ? await db
              .select({
                instructorId: instructorAvailability.instructorId,
                dayOfWeek: instructorAvailability.dayOfWeek,
                startTime: instructorAvailability.startTime,
                endTime: instructorAvailability.endTime,
              })
              .from(instructorAvailability)
              .where(inArray(instructorAvailability.instructorId, instIds))
          : [];

      const activeVehRows = await db
        .select({
          id: vehicles.id,
          registrationNumber: vehicles.registrationNumber,
          makeModel: vehicles.makeModel,
          vehicleCategory: vehicles.vehicleCategory,
          isGearless: vehicles.isGearless,
          status: vehicles.status,
        })
        .from(vehicles)
        .where(and(eq(vehicles.branchId, branchId), eq(vehicles.isActive, true)))
        .orderBy(asc(vehicles.registrationNumber));

      // Anonymized busy intervals only (no learner names, IDs, or notes!)
      const busyRows = await db
        .select({
          instructorId: lessons.instructorId,
          vehicleId: lessons.vehicleId,
          startsAt: lessons.startsAt,
          endsAt: lessons.endsAt,
        })
        .from(lessons)
        .where(
          and(
            eq(lessons.branchId, branchId),
            inArray(lessons.status, [...ACTIVE_BLOCKING_LESSON_STATUSES]),
            lt(lessons.startsAt, dayEnd),
            gt(lessons.endsAt, dayStart),
          ),
        );

      const allowedTypes = ['PRACTICAL', 'THEORY', 'SIMULATOR'] as const;
      const balanceByEnr = new Map<string, Map<string, number>>();
      for (const r of ledgerRows) {
        const inner = balanceByEnr.get(r.enrolmentId) ?? new Map<string, number>();
        inner.set(r.entitlementType, (inner.get(r.entitlementType) ?? 0) + r.delta);
        balanceByEnr.set(r.enrolmentId, inner);
      }

      const payload: SelfBookingOptionsDTO = {
        date: dateStr,
        operatingHours: branchConfig.operatingHours,
        holidays: branchConfig.holidays,
        pickupTravelBufferMinutes: branchConfig.pickupTravelBufferMinutes,
        enrolments: enrolmentRows.map((e) => {
          const inner = balanceByEnr.get(e.id) ?? new Map<string, number>();
          return {
            id: e.id,
            courseName: e.courseName,
            vehicleCategory: e.vehicleCategory as VehicleCategory,
            lessonDurationMinutes: e.lessonDurationMinutes,
            balances: allowedTypes.map((entitlementType) => ({
              entitlementType,
              remaining: Math.max(0, inner.get(entitlementType) ?? 0),
            })),
          };
        }),
        instructors: instRows.map((i) => ({
          id: i.id,
          fullName: i.fullName,
          vehicleCategories: i.vehicleCategories as VehicleCategory[],
          availability: availRows
            .filter((a) => a.instructorId === i.id)
            .map((a) => ({
              dayOfWeek: a.dayOfWeek,
              startTime: a.startTime,
              endTime: a.endTime,
            })),
        })),
        vehicles: activeVehRows
          .filter((v) => !UNAVAILABLE_VEHICLE_STATUSES.includes(v.status as VehicleStatus))
          .map((v) => ({
            id: v.id,
            registrationNumber: v.registrationNumber,
            makeModel: v.makeModel,
            vehicleCategory: v.vehicleCategory as VehicleCategory,
            isGearless: v.isGearless,
          })),
        busySlots: busyRows.map((b) => ({
          instructorId: b.instructorId,
          vehicleId: b.vehicleId,
          startsAt: b.startsAt.toISOString(),
          endsAt: b.endsAt.toISOString(),
        })),
      };

      res.status(200).json({ data: payload });
    } catch (err) {
      next(err);
    }
  });

  // Learner self-booking endpoint (FR-BOOK-06 — owner approved 2026-12-27).
  // Strictly scoped to own active enrolment; PARENT and other roles denied.
  router.post('/lessons/self', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      if (!req.auth!.roles.includes(ROLES.LEARNER)) {
        throw forbiddenError(
          ERROR_CODES.FORBIDDEN,
          'Only learners can book a lesson for themselves here.',
        );
      }
      const input = parseBody(selfBookLessonSchema, req);
      const startsAt = new Date(input.startsAt);

      const created = await db.transaction(async (tx) => {
        const [ownLearner] = await tx
          .select({ id: learners.id, branchId: learners.branchId })
          .from(learners)
          .where(
            and(
              eq(learners.userId, req.auth!.userId),
              inArray(learners.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!ownLearner) {
          throw forbiddenError(
            ERROR_CODES.FORBIDDEN,
            'No learner profile is linked to your account.',
          );
        }

        const [targetEnrolment] = await tx
          .select({ id: enrolments.id, learnerId: enrolments.learnerId })
          .from(enrolments)
          .where(
            and(
              eq(enrolments.id, input.enrolmentId),
              inArray(enrolments.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!targetEnrolment || targetEnrolment.learnerId !== ownLearner.id) {
          throw forbiddenError(
            ERROR_CODES.FORBIDDEN,
            'You can only book lessons on your own active enrolment.',
          );
        }

        const { enrolment, learner, instructor, vehicle, endsAt } =
          await validateBookingEligibility(tx, {
            branchIds: req.auth!.branchIds,
            enrolmentId: input.enrolmentId,
            instructorId: input.instructorId,
            vehicleId: input.vehicleId,
            entitlementType: input.entitlementType,
            startsAt,
            skipEntitlementCheck: false,
          });

        const [lesson] = await tx
          .insert(lessons)
          .values({
            branchId: enrolment.branchId,
            enrolmentId: enrolment.id,
            learnerId: learner.id,
            instructorId: instructor.id,
            vehicleId: vehicle.id,
            entitlementType: input.entitlementType,
            startsAt,
            endsAt,
            status: 'SCHEDULED',
            pickupAddress: input.pickupAddress ?? learner.pickupAddress ?? null,
            preferredInstructorNote: input.preferredInstructorNote ?? null,
            notes: input.notes ?? null,
            sessionConsumed: false,
            createdByUserId: req.auth!.userId,
          })
          .returning();

        await tx.insert(lessonEvents).values({
          lessonId: lesson!.id,
          action: 'BOOKED',
          actorUserId: req.auth!.userId,
        });

        await emitLessonLifecycleNotifications(tx, {
          action: 'BOOKED',
          branchId: enrolment.branchId,
          lessonId: lesson!.id,
          learnerId: learner.id,
          instructorIds: [instructor.id],
          startsAt,
        });

        await auditService.record(
          {
            branchId: enrolment.branchId,
            actorUserId: req.auth!.userId,
            action: 'lesson.self_booked',
            targetType: 'lesson',
            targetId: lesson!.id,
            outcome: 'SUCCESS',
            requestId: req.requestId,
            afterSummary: {
              learnerId: learner.id,
              instructorId: instructor.id,
              vehicleId: vehicle.id,
              startsAt: startsAt.toISOString(),
              endsAt: endsAt.toISOString(),
            },
          },
          tx,
        );

        return lesson!;
      });

      res.status(201).json({
        data: {
          ...created,
          startsAt: created.startsAt.toISOString(),
          endsAt: created.endsAt.toISOString(),
          cancelledAt: null,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/lessons/:lessonId/reschedule',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.LESSON_RESCHEDULE),
    async (req, res, next) => {
      try {
        const lessonId = parseParam(uuidSchema, req.params.lessonId, 'lessonId');
        const input = parseBody(rescheduleLessonSchema, req);
        const newStartsAt = new Date(input.startsAt);

        const updated = await db.transaction(async (tx) => {
          const [existing] = await tx
            .select()
            .from(lessons)
            .where(and(eq(lessons.id, lessonId), inArray(lessons.branchId, req.auth!.branchIds)))
            .limit(1);
          if (!existing) throw notFoundError('Lesson not found.');
          if (!ACTIVE_BLOCKING_LESSON_STATUSES.includes(existing.status as LessonStatus)) {
            throw conflictError(
              ERROR_CODES.INVALID_STATE_TRANSITION,
              'Only active scheduled lessons can be rescheduled.',
            );
          }

          const targetInstructorId = input.instructorId ?? existing.instructorId;
          const targetVehicleId = input.vehicleId ?? existing.vehicleId;

          if (!existing.enrolmentId) {
            throw conflictError(
              ERROR_CODES.INVALID_STATE_TRANSITION,
              'Trial bookings cannot be rescheduled through the enrolled lesson endpoint.',
            );
          }

          const { endsAt } = await validateBookingEligibility(tx, {
            branchIds: req.auth!.branchIds,
            enrolmentId: existing.enrolmentId,
            instructorId: targetInstructorId,
            vehicleId: targetVehicleId,
            entitlementType: existing.entitlementType as EntitlementType,
            startsAt: newStartsAt,
            skipEntitlementCheck: true,
            excludeLessonId: lessonId,
          });

          const [row] = await tx
            .update(lessons)
            .set({
              startsAt: newStartsAt,
              endsAt,
              instructorId: targetInstructorId,
              vehicleId: targetVehicleId,
              updatedAt: new Date(),
            })
            .where(eq(lessons.id, lessonId))
            .returning();

          const [rsEvent] = await tx
            .insert(lessonEvents)
            .values({
              lessonId,
              action: 'RESCHEDULED',
              previousStartsAt: existing.startsAt,
              previousEndsAt: existing.endsAt,
              previousInstructorId: existing.instructorId,
              previousVehicleId: existing.vehicleId,
              actorUserId: req.auth!.userId,
              reason: input.reason,
            })
            .returning({ id: lessonEvents.id });

          await emitLessonLifecycleNotifications(tx, {
            action: 'RESCHEDULED',
            branchId: existing.branchId,
            lessonId,
            eventId: rsEvent?.id,
            learnerId: existing.learnerId,
            instructorIds: [existing.instructorId, targetInstructorId],
            startsAt: newStartsAt,
            reason: input.reason,
          });

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: 'lesson.rescheduled',
              targetType: 'lesson',
              targetId: lessonId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              beforeSummary: {
                startsAt: existing.startsAt.toISOString(),
                instructorId: existing.instructorId,
                vehicleId: existing.vehicleId,
              },
              afterSummary: {
                startsAt: newStartsAt.toISOString(),
                instructorId: targetInstructorId,
                vehicleId: targetVehicleId,
                reason: input.reason,
              },
            },
            tx,
          );

          return row!;
        });

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  // Cancel lesson with BR-03 3-hour rule
  router.post(
    '/lessons/:lessonId/cancel',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.LESSON_CANCEL),
    async (req, res, next) => {
      try {
        const lessonId = parseParam(uuidSchema, req.params.lessonId, 'lessonId');
        const input = parseBody(cancelLessonSchema, req);

        if (input.waiveLateConsumption && !req.auth!.roles.includes(ROLES.ADMIN)) {
          throw forbiddenError(
            ERROR_CODES.FORBIDDEN,
            'Only an Admin can waive late cancellation session consumption.',
          );
        }

        const result = await db.transaction(async (tx) => {
          const [existing] = await tx
            .select()
            .from(lessons)
            .where(and(eq(lessons.id, lessonId), inArray(lessons.branchId, req.auth!.branchIds)))
            .limit(1);
          if (!existing) throw notFoundError('Lesson not found.');
          if (!ACTIVE_BLOCKING_LESSON_STATUSES.includes(existing.status as LessonStatus)) {
            throw conflictError(
              ERROR_CODES.INVALID_STATE_TRANSITION,
              'This lesson cannot be cancelled in its current state.',
            );
          }

          const now = new Date();
          const late = isLateCancellation(
            existing.startsAt,
            now,
            DEFAULT_CANCELLATION_THRESHOLD_HOURS,
          );
          const shouldConsume = late && !input.waiveLateConsumption;

          let consumed = false;
          if (shouldConsume && existing.enrolmentId) {
            consumed = await consumeLessonEntitlementOnce(tx, {
              branchId: existing.branchId,
              enrolmentId: existing.enrolmentId,
              entitlementType: existing.entitlementType,
              lessonId,
              reason: 'LATE_CANCELLATION',
              actorUserId: req.auth!.userId,
            });
          }

          const [row] = await tx
            .update(lessons)
            .set({
              status: 'CANCELLED',
              cancellationReason: input.reason,
              cancelledAt: now,
              cancelledByUserId: req.auth!.userId,
              lateCancellationExceptionBy:
                late && input.waiveLateConsumption ? req.auth!.userId : null,
              lateCancellationExceptionReason:
                late && input.waiveLateConsumption ? (input.exceptionReason ?? null) : null,
              sessionConsumed: existing.sessionConsumed || consumed,
              updatedAt: now,
            })
            .where(eq(lessons.id, lessonId))
            .returning();

          await tx.insert(lessonEvents).values({
            lessonId,
            action: 'CANCELLED',
            actorUserId: req.auth!.userId,
            reason: input.reason,
          });

          await emitLessonLifecycleNotifications(tx, {
            action: 'CANCELLED',
            branchId: existing.branchId,
            lessonId,
            learnerId: existing.learnerId,
            instructorIds: [existing.instructorId],
            startsAt: existing.startsAt,
            reason: input.reason,
          });

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: 'lesson.cancelled',
              targetType: 'lesson',
              targetId: lessonId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                late,
                sessionConsumed: shouldConsume,
                waivedByAdmin: Boolean(late && input.waiveLateConsumption),
                reason: input.reason,
              },
            },
            tx,
          );

          return { lesson: row!, late, sessionConsumed: shouldConsume };
        });

        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  // Complete lesson — idempotent single entitlement deduction (BR-04, FR-LESSON-08)
  router.post(
    '/lessons/:lessonId/complete',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.LESSON_COMPLETE),
    async (req, res, next) => {
      try {
        const lessonId = parseParam(uuidSchema, req.params.lessonId, 'lessonId');
        const input = parseBody(completeLessonSchema, req);

        const result = await db.transaction(async (tx) => {
          const [existing] = await tx
            .select()
            .from(lessons)
            .where(and(eq(lessons.id, lessonId), inArray(lessons.branchId, req.auth!.branchIds)))
            .limit(1);
          if (!existing) throw notFoundError('Lesson not found.');

          // Instructor can only complete their own assigned lesson
          if (!req.auth!.roles.includes(ROLES.ADMIN)) {
            const [inst] = await tx
              .select({ userId: instructors.userId })
              .from(instructors)
              .where(eq(instructors.id, existing.instructorId))
              .limit(1);
            if (!inst || inst.userId !== req.auth!.userId) {
              throw forbiddenError(
                ERROR_CODES.FORBIDDEN,
                'You can only complete lessons assigned to you.',
              );
            }
          }

          if (existing.status === 'COMPLETED') {
            return { lesson: existing, deductedNow: false };
          }
          if (!ACTIVE_BLOCKING_LESSON_STATUSES.includes(existing.status as LessonStatus)) {
            throw conflictError(
              ERROR_CODES.INVALID_STATE_TRANSITION,
              'Only active lessons can be marked completed.',
            );
          }

          const deductedNow = existing.enrolmentId
            ? await consumeLessonEntitlementOnce(tx, {
                branchId: existing.branchId,
                enrolmentId: existing.enrolmentId,
                entitlementType: existing.entitlementType,
                lessonId,
                reason: 'LESSON_COMPLETED',
                actorUserId: req.auth!.userId,
              })
            : false;

          const [row] = await tx
            .update(lessons)
            .set({
              status: 'COMPLETED',
              sessionConsumed: Boolean(existing.enrolmentId),
              ...(input.notes ? { notes: input.notes } : {}),
              updatedAt: new Date(),
            })
            .where(eq(lessons.id, lessonId))
            .returning();

          await tx.insert(lessonEvents).values({
            lessonId,
            action: 'COMPLETED',
            actorUserId: req.auth!.userId,
            reason: input.notes ?? null,
          });

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: 'lesson.completed',
              targetType: 'lesson',
              targetId: lessonId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: { deductedNow },
            },
            tx,
          );

          return { lesson: row!, deductedNow };
        });

        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  // Trial booking for an enquiry without requiring an enrolment (LEAD-06; trial fee stays Policy pending)
  router.post(
    '/enquiries/:enquiryId/trial',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.LESSON_SCHEDULE),
    async (req, res, next) => {
      try {
        const enquiryId = parseParam(uuidSchema, req.params.enquiryId, 'enquiryId');
        const input = parseBody(createTrialBookingSchema, req);
        const startsAt = new Date(input.startsAt);
        const endsAt = new Date(startsAt.getTime() + input.durationMinutes * 60_000);

        if (startsAt.getTime() <= Date.now()) {
          throw new AppError(
            400,
            ERROR_CODES.VALIDATION_ERROR,
            'Trial lessons cannot be scheduled in the past.',
          );
        }

        const created = await db.transaction(async (tx) => {
          const [enquiry] = await tx
            .select()
            .from(enquiries)
            .where(and(eq(enquiries.id, enquiryId), inArray(enquiries.branchId, req.auth!.branchIds)))
            .limit(1);
          if (!enquiry) throw notFoundError('Enquiry not found.');

          const branchConfig = await loadBranchSchedulingSettings(tx, enquiry.branchId);
          if (
            !isWithinOperatingHours(
              startsAt,
              endsAt,
              branchConfig.operatingHours.start,
              branchConfig.operatingHours.end,
              branchConfig.operatingHours.timezone,
            )
          ) {
            throw new AppError(
              400,
              ERROR_CODES.OUTSIDE_OPERATING_HOURS,
              `Trial must start and end between ${branchConfig.operatingHours.start} and ${branchConfig.operatingHours.end} (${branchConfig.operatingHours.timezone}).`,
            );
          }

          const holiday = findHolidayForDate(
            startsAt,
            branchConfig.holidays,
            branchConfig.operatingHours.timezone,
          );
          if (holiday) {
            throw new AppError(
              400,
              ERROR_CODES.VALIDATION_ERROR,
              `Cannot schedule trial on holiday: ${holiday.label} (${holiday.date}).`,
            );
          }

          const [instructor] = await tx
            .select()
            .from(instructors)
            .where(and(eq(instructors.id, input.instructorId), eq(instructors.branchId, enquiry.branchId)))
            .limit(1);
          if (!instructor || !instructor.isActive || instructor.employmentStatus !== 'ACTIVE') {
            throw conflictError(ERROR_CODES.INSTRUCTOR_UNAVAILABLE, 'Selected instructor is unavailable.');
          }

          const [vehicle] = await tx
            .select()
            .from(vehicles)
            .where(and(eq(vehicles.id, input.vehicleId), eq(vehicles.branchId, enquiry.branchId)))
            .limit(1);
          if (
            !vehicle ||
            !vehicle.isActive ||
            UNAVAILABLE_VEHICLE_STATUSES.includes(vehicle.status as VehicleStatus)
          ) {
            throw conflictError(ERROR_CODES.VEHICLE_UNAVAILABLE, 'Selected vehicle is unavailable.');
          }

          const [trialLesson] = await tx
            .insert(lessons)
            .values({
              branchId: enquiry.branchId,
              enrolmentId: null,
              learnerId: null,
              enquiryId: enquiry.id,
              isTrial: true,
              preferredInstructorNote: input.preferredInstructorNote ?? null,
              instructorId: instructor.id,
              vehicleId: vehicle.id,
              entitlementType: 'PRACTICAL',
              startsAt,
              endsAt,
              status: 'SCHEDULED',
              notes: input.notes ?? null,
              sessionConsumed: false,
              createdByUserId: req.auth!.userId,
            })
            .returning();

          await tx
            .update(enquiries)
            .set({ status: 'TRIAL_SCHEDULED', updatedAt: new Date() })
            .where(eq(enquiries.id, enquiry.id));

          await tx.insert(lessonEvents).values({
            lessonId: trialLesson!.id,
            action: 'TRIAL_BOOKED',
            actorUserId: req.auth!.userId,
            reason: input.notes ?? 'Trial lesson booked without enrolment',
          });

          await auditService.record(
            {
              branchId: enquiry.branchId,
              actorUserId: req.auth!.userId,
              action: 'enquiry.trial_scheduled',
              targetType: 'lesson',
              targetId: trialLesson!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                enquiryId: enquiry.id,
                isTrial: true,
                trialFeeStatus: 'POLICY_PENDING',
                startsAt: startsAt.toISOString(),
              },
            },
            tx,
          );

          return {
            ...trialLesson!,
            startsAt: trialLesson!.startsAt.toISOString(),
            endsAt: trialLesson!.endsAt.toISOString(),
            trialFeeStatus: 'POLICY_PENDING' as const,
          };
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
