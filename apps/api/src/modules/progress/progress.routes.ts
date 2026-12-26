import { Router, type RequestHandler } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  ERROR_CODES,
  PERMISSIONS,
  recordLessonSchema,
  ROLES,
  SKILL_LABELS,
  uuidSchema,
  type AttendanceStatus,
  type DisruptionResolution,
  type LearnerProgressSummaryDTO,
  type LessonOutcome,
  type LessonRecordDTO,
  type PermissionCode,
  type SkillAssessmentDTO,
  type SkillCode,
  type SkillSummaryDTO,
} from '@firstgear/shared';
import type { DbClient, DbExecutor } from '../../db/index.js';
import {
  entitlementLedger,
  instructors,
  learners,
  lessonEvents,
  lessonRecords,
  lessons,
  skillAssessments,
  users,
} from '../../db/schema/index.js';
import { conflictError, forbiddenError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { assertLearnerAccessible } from '../auth/scope.js';

async function loadLessonRecordsWithSkills(
  executor: DbExecutor,
  recordRows: Array<{
    id: string;
    lessonId: string;
    branchId: string;
    learnerId: string;
    instructorId: string;
    instructorName: string;
    lessonStartsAt: Date;
    attendanceStatus: string;
    outcome: string;
    elapsedMinutes: number | null;
    disruptionResolution: string | null;
    topicsPractised: string | null;
    notes: string | null;
    privateNotes: string | null;
    nextSteps: string | null;
    sessionConsumed: boolean;
    overrideReason: string | null;
    overriddenAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }>,
  hidePrivateNotes: boolean = false,
): Promise<LessonRecordDTO[]> {
  if (recordRows.length === 0) return [];
  const ids = recordRows.map((r) => r.id);
  const skillRows = await executor
    .select()
    .from(skillAssessments)
    .where(inArray(skillAssessments.lessonRecordId, ids));

  const skillsByRecord = new Map<string, SkillAssessmentDTO[]>();
  for (const s of skillRows) {
    const list = skillsByRecord.get(s.lessonRecordId) ?? [];
    list.push({
      skillCode: s.skillCode as SkillCode,
      rating: s.rating,
      comment: s.comment,
    });
    skillsByRecord.set(s.lessonRecordId, list);
  }

  return recordRows.map((r) => ({
    id: r.id,
    lessonId: r.lessonId,
    branchId: r.branchId,
    learnerId: r.learnerId,
    instructorId: r.instructorId,
    instructorName: r.instructorName,
    lessonStartsAt: r.lessonStartsAt.toISOString(),
    attendanceStatus: r.attendanceStatus as AttendanceStatus,
    outcome: r.outcome as LessonOutcome,
    elapsedMinutes: r.elapsedMinutes,
    disruptionResolution: (r.disruptionResolution as DisruptionResolution | null) ?? null,
    topicsPractised: r.topicsPractised,
    notes: r.notes,
    privateNotes: hidePrivateNotes ? null : r.privateNotes,
    nextSteps: r.nextSteps,
    sessionConsumed: r.sessionConsumed,
    overrideReason: r.overrideReason,
    overriddenAt: r.overriddenAt ? r.overriddenAt.toISOString() : null,
    skills: skillsByRecord.get(r.id) ?? [],
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export function createProgressRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  // Read single lesson record (branch-scoped + assigned-instructor scoped)
  router.get(
    '/lessons/:lessonId/record',
    requireAuth,
    requirePermission(PERMISSIONS.LESSON_READ),
    async (req, res, next) => {
      try {
        const lessonId = parseParam(uuidSchema, req.params.lessonId, 'lessonId');
        const [lesson] = await db
          .select()
          .from(lessons)
          .where(and(eq(lessons.id, lessonId), inArray(lessons.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!lesson) throw notFoundError('Lesson not found.');

        // Object-level scope: deny-by-default across Instructor, Learner & Parent
        const isStaffManager =
          req.auth!.roles.includes(ROLES.ADMIN) || req.auth!.roles.includes(ROLES.RECEPTIONIST);
        if (!isStaffManager) {
          if (req.auth!.roles.includes(ROLES.INSTRUCTOR)) {
            const [ownInst] = await db
              .select({ id: instructors.id })
              .from(instructors)
              .where(eq(instructors.userId, req.auth!.userId))
              .limit(1);
            if (!ownInst || lesson.instructorId !== ownInst.id) {
              throw forbiddenError(
                ERROR_CODES.FORBIDDEN,
                'You can only view records for lessons assigned to you.',
              );
            }
          } else {
            if (!lesson.learnerId) {
              throw notFoundError('Lesson record not found.');
            }
            await assertLearnerAccessible(db, req.auth!, lesson.learnerId, {
              requireConsent: req.auth!.roles.includes(ROLES.PARENT) ? 'progress' : undefined,
            });
          }
        }

        const isStaffReader =
          isStaffManager || req.auth!.roles.includes(ROLES.INSTRUCTOR);
        const rows = await db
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
            privateNotes: lessonRecords.privateNotes,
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
          .where(eq(lessonRecords.lessonId, lessonId))
          .limit(1);

        const hydrated = await loadLessonRecordsWithSkills(db, rows, !isStaffReader);
        res.status(200).json({ data: hydrated[0] ?? null });
      } catch (err) {
        next(err);
      }
    },
  );

  // Record attendance, outcome, notes & skill ratings (or Admin override with mandatory reason)
  router.put(
    '/lessons/:lessonId/record',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ATTENDANCE_RECORD),
    async (req, res, next) => {
      try {
        const lessonId = parseParam(uuidSchema, req.params.lessonId, 'lessonId');
        const input = parseBody(recordLessonSchema, req);

        const saved = await db.transaction(async (tx) => {
          const [lesson] = await tx
            .select()
            .from(lessons)
            .where(and(eq(lessons.id, lessonId), inArray(lessons.branchId, req.auth!.branchIds)))
            .limit(1);
          if (!lesson) throw notFoundError('Lesson not found.');

          const isAdmin = req.auth!.roles.includes(ROLES.ADMIN);
          if (!isAdmin) {
            const [inst] = await tx
              .select({ userId: instructors.userId })
              .from(instructors)
              .where(eq(instructors.id, lesson.instructorId))
              .limit(1);
            if (!inst || inst.userId !== req.auth!.userId) {
              throw forbiddenError(
                ERROR_CODES.FORBIDDEN,
                'You can only record attendance for lessons assigned to you.',
              );
            }
          }

          if (lesson.status === 'CANCELLED') {
            throw conflictError(
              ERROR_CODES.INVALID_STATE_TRANSITION,
              'Cancelled lessons cannot receive attendance or progress records.',
            );
          }

          const [existingRecord] = await tx
            .select()
            .from(lessonRecords)
            .where(eq(lessonRecords.lessonId, lessonId))
            .limit(1);

          const isOverride = Boolean(existingRecord);
          if (isOverride) {
            if (!req.auth!.permissions.includes(PERMISSIONS.ATTENDANCE_OVERRIDE)) {
              throw forbiddenError(
                ERROR_CODES.FORBIDDEN,
                'Only authorized admins can override a recorded lesson.',
              );
            }
            if (!input.overrideReason?.trim()) {
              throw conflictError(
                ERROR_CODES.VALIDATION_ERROR,
                'An override reason is required when modifying an existing lesson record.',
              );
            }
          }

          if (!lesson.enrolmentId || !lesson.learnerId) {
            throw conflictError(
              ERROR_CODES.INVALID_STATE_TRANSITION,
              'Trial bookings do not support standard course progress records.',
            );
          }
          const lessonEnrolmentId = lesson.enrolmentId;
          const lessonLearnerId = lesson.learnerId;

          // OD-02 & OD-03: Only COMPLETED consumes automatically (idempotent once!).
          // NO_SHOW and DISRUPTED leave consumption untouched pending owner policy.
          let consumedNow = false;
          if (input.outcome === 'COMPLETED') {
            const inserted = await tx
              .insert(entitlementLedger)
              .values({
                branchId: lesson.branchId,
                enrolmentId: lessonEnrolmentId,
                entitlementType: lesson.entitlementType,
                delta: -1,
                reason: 'LESSON_COMPLETED',
                referenceType: 'lesson',
                referenceId: lesson.id,
                idempotencyKey: `lesson:${lesson.id}:consume`,
                actorUserId: req.auth!.userId,
              })
              .onConflictDoNothing({ target: entitlementLedger.idempotencyKey })
              .returning({ id: entitlementLedger.id });
            consumedNow = inserted.length > 0;
          }

          const disruptionResolution =
            input.outcome === 'DISRUPTED' ? 'PENDING_REVIEW' : null;
          const now = new Date();

          let recordId: string;
          if (existingRecord) {
            await tx
              .update(lessonRecords)
              .set({
                attendanceStatus: input.attendanceStatus,
                outcome: input.outcome,
                elapsedMinutes: input.elapsedMinutes ?? null,
                disruptionResolution,
                topicsPractised: input.topicsPractised ?? null,
                notes: input.notes ?? null,
                privateNotes: input.privateNotes ?? null,
                nextSteps: input.nextSteps ?? null,
                overrideReason: input.overrideReason ?? null,
                overriddenByUserId: req.auth!.userId,
                overriddenAt: now,
                updatedAt: now,
              })
              .where(eq(lessonRecords.id, existingRecord.id));
            recordId = existingRecord.id;
          } else {
            const [insertedRecord] = await tx
              .insert(lessonRecords)
              .values({
                lessonId: lesson.id,
                branchId: lesson.branchId,
                learnerId: lessonLearnerId,
                instructorId: lesson.instructorId,
                attendanceStatus: input.attendanceStatus,
                outcome: input.outcome,
                elapsedMinutes: input.elapsedMinutes ?? null,
                disruptionResolution,
                topicsPractised: input.topicsPractised ?? null,
                notes: input.notes ?? null,
                privateNotes: input.privateNotes ?? null,
                nextSteps: input.nextSteps ?? null,
                recordedByUserId: req.auth!.userId,
              })
              .returning({ id: lessonRecords.id });
            recordId = insertedRecord!.id;
          }

          // Replace skill assessments atomically
          await tx
            .delete(skillAssessments)
            .where(eq(skillAssessments.lessonRecordId, recordId));
          if (input.skills.length > 0) {
            await tx.insert(skillAssessments).values(
              input.skills.map((s) => ({
                lessonRecordId: recordId,
                skillCode: s.skillCode,
                rating: s.rating,
                comment: s.comment ?? null,
              })),
            );
          }

          await tx
            .update(lessons)
            .set({
              status: input.outcome,
              sessionConsumed: lesson.sessionConsumed || consumedNow,
              ...(input.notes ? { notes: input.notes } : {}),
              updatedAt: now,
            })
            .where(eq(lessons.id, lessonId));

          await tx.insert(lessonEvents).values({
            lessonId,
            action: isOverride ? 'RECORD_OVERRIDDEN' : `OUTCOME_${input.outcome}`,
            actorUserId: req.auth!.userId,
            reason: input.overrideReason ?? input.notes ?? null,
          });

          await auditService.record(
            {
              branchId: lesson.branchId,
              actorUserId: req.auth!.userId,
              action: isOverride ? 'lesson.record_overridden' : 'lesson.recorded',
              targetType: 'lesson',
              targetId: lessonId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              beforeSummary: existingRecord
                ? {
                    attendanceStatus: existingRecord.attendanceStatus,
                    outcome: existingRecord.outcome,
                  }
                : null,
              afterSummary: {
                attendanceStatus: input.attendanceStatus,
                outcome: input.outcome,
                consumedNow,
                skillsCount: input.skills.length,
                overrideReason: input.overrideReason ?? null,
              },
            },
            tx,
          );

          const rows = await tx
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
              privateNotes: lessonRecords.privateNotes,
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
            .where(eq(lessonRecords.id, recordId))
            .limit(1);

          return (await loadLessonRecordsWithSkills(tx, rows, false))[0]!;
        });

        res.status(200).json({ data: saved });
      } catch (err) {
        next(err);
      }
    },
  );

  // Learner progress summary — cross-instructor continuity (FR-LESSON-05, FR-LESSON-06)
  router.get(
    '/learners/:learnerId/progress',
    requireAuth,
    requirePermission(PERMISSIONS.LEARNER_READ),
    async (req, res, next) => {
      try {
        const learnerId = parseParam(uuidSchema, req.params.learnerId, 'learnerId');
        const [learner] = await db
          .select({ id: learners.id, branchId: learners.branchId })
          .from(learners)
          .where(and(eq(learners.id, learnerId), inArray(learners.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!learner) throw notFoundError('Learner not found.');

        // Object-level scope: deny-by-default across Learner, Instructor & Parent
        await assertLearnerAccessible(db, req.auth!, learnerId, {
          requireConsent: req.auth!.roles.includes(ROLES.PARENT) ? 'progress' : undefined,
        });

        const isStaffReader =
          req.auth!.roles.includes(ROLES.ADMIN) ||
          req.auth!.roles.includes(ROLES.RECEPTIONIST) ||
          req.auth!.roles.includes(ROLES.INSTRUCTOR);

        const rows = await db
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
            privateNotes: lessonRecords.privateNotes,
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
          .where(and(eq(lessonRecords.learnerId, learnerId), eq(lessonRecords.branchId, learner.branchId)))
          .orderBy(desc(lessons.startsAt));

        const records = await loadLessonRecordsWithSkills(db, rows, !isStaffReader);

        // Compute per-skill latest & average rating (records ordered newest first)
        const skillStats = new Map<SkillCode, { latest: number; sum: number; count: number }>();
        let completed = 0;
        let noShow = 0;
        let disrupted = 0;

        for (const rec of records) {
          if (rec.outcome === 'COMPLETED') completed += 1;
          if (rec.outcome === 'NO_SHOW') noShow += 1;
          if (rec.outcome === 'DISRUPTED') disrupted += 1;

          for (const s of rec.skills) {
            const existing = skillStats.get(s.skillCode);
            if (!existing) {
              skillStats.set(s.skillCode, { latest: s.rating, sum: s.rating, count: 1 });
            } else {
              existing.sum += s.rating;
              existing.count += 1;
            }
          }
        }

        const skills: SkillSummaryDTO[] = [];
        for (const [skillCode, stat] of skillStats.entries()) {
          skills.push({
            skillCode,
            label: SKILL_LABELS[skillCode],
            latestRating: stat.latest,
            averageRating: Math.round((stat.sum / stat.count) * 10) / 10,
            assessmentCount: stat.count,
          });
        }

        const summary: LearnerProgressSummaryDTO = {
          learnerId,
          totals: {
            completed,
            noShow,
            disrupted,
            recorded: records.length,
          },
          skills,
          records,
          ratingScalePolicy: 'POLICY_PENDING_1_TO_5',
        };

        res.status(200).json({ data: summary });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
