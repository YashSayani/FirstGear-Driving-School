import { Router, type RequestHandler } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  createTheoryQuestionSchema,
  ERROR_CODES,
  PERMISSIONS,
  ROLES,
  submitTheoryAttemptSchema,
  updateTheoryQuestionSchema,
  uuidSchema,
  type PermissionCode,
  type TheoryAttemptDTO,
  type TheoryCategory,
  type TheoryQuestionDTO,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { learners, theoryAttempts, theoryQuestions } from '../../db/schema/index.js';
import { AppError, forbiddenError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';

export function createTheoryRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  function assertTheoryRoleAllowed(roles: string[]) {
    const allowed = roles.some(
      (r) => r === ROLES.ADMIN || r === ROLES.INSTRUCTOR || r === ROLES.LEARNER,
    );
    if (!allowed) {
      throw forbiddenError(
        ERROR_CODES.FORBIDDEN,
        'Theory practice is not available for this role.',
      );
    }
  }

  // Lists theory questions; strips correctOptionIndex/explanation unless Admin or Instructor
  router.get(
    '/theory/questions',
    requireAuth,
    requirePermission(PERMISSIONS.COURSE_READ),
    async (req, res, next) => {
      try {
        assertTheoryRoleAllowed(req.auth!.roles);
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const canManage = req.auth!.permissions.includes(PERMISSIONS.COURSE_MANAGE);
        const canSeeAnswers = canManage || req.auth!.roles.includes(ROLES.INSTRUCTOR);

        const rows = await db
          .select()
          .from(theoryQuestions)
          .where(
            canManage
              ? inArray(theoryQuestions.branchId, branchIds)
              : and(
                  inArray(theoryQuestions.branchId, branchIds),
                  eq(theoryQuestions.isActive, true),
                ),
          )
          .orderBy(desc(theoryQuestions.createdAt));

        const data: TheoryQuestionDTO[] = rows.map((q) => ({
          id: q.id,
          category: q.category as TheoryCategory,
          prompt: q.prompt,
          options: q.options,
          ...(canSeeAnswers
            ? { correctOptionIndex: q.correctOptionIndex, explanation: q.explanation }
            : {}),
          isActive: q.isActive,
        }));

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // Admin (COURSE_MANAGE) and Instructors may add practice questions for learners.
  // Instructors do NOT receive COURSE_MANAGE so course pricing stays Admin-only.
  router.post(
    '/theory/questions',
    requireAuth,
    requireCsrf,
    async (req, res, next) => {
      try {
        const canAddQuestion =
          req.auth!.permissions.includes(PERMISSIONS.COURSE_MANAGE) ||
          req.auth!.roles.includes(ROLES.INSTRUCTOR);
        if (!canAddQuestion) {
          throw forbiddenError(
            ERROR_CODES.FORBIDDEN,
            'Only administrators and instructors can add theory questions.',
          );
        }
        const input = parseBody(createTheoryQuestionSchema, req);
        const branchId = req.auth!.branchIds[0];
        if (!branchId) throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No active branch.');

        const [created] = await db
          .insert(theoryQuestions)
          .values({
            branchId,
            category: input.category,
            prompt: input.prompt,
            options: input.options,
            correctOptionIndex: input.correctOptionIndex,
            explanation: input.explanation ?? null,
            createdByUserId: req.auth!.userId,
          })
          .returning();

        await auditService.record({
          branchId,
          actorUserId: req.auth!.userId,
          action: 'theory.question_created',
          targetType: 'theory_question',
          targetId: created!.id,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: { category: created!.category },
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/theory/questions/:questionId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.COURSE_MANAGE),
    async (req, res, next) => {
      try {
        const questionId = parseParam(uuidSchema, req.params.questionId, 'questionId');
        const input = parseBody(updateTheoryQuestionSchema, req);

        const [existing] = await db
          .select()
          .from(theoryQuestions)
          .where(
            and(
              eq(theoryQuestions.id, questionId),
              inArray(theoryQuestions.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!existing) throw notFoundError('Theory question not found.');

        const [updated] = await db
          .update(theoryQuestions)
          .set({
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            ...(input.prompt !== undefined ? { prompt: input.prompt } : {}),
            ...(input.explanation !== undefined ? { explanation: input.explanation } : {}),
          })
          .where(eq(theoryQuestions.id, questionId))
          .returning();

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/theory/attempts',
    requireAuth,
    requirePermission(PERMISSIONS.COURSE_READ),
    async (req, res, next) => {
      try {
        assertTheoryRoleAllowed(req.auth!.roles);
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const canSeeAll = req.auth!.permissions.includes(PERMISSIONS.LEARNER_UPDATE);
        const rows = await db
          .select()
          .from(theoryAttempts)
          .where(
            canSeeAll
              ? inArray(theoryAttempts.branchId, branchIds)
              : and(
                  inArray(theoryAttempts.branchId, branchIds),
                  eq(theoryAttempts.submittedByUserId, req.auth!.userId),
                ),
          )
          .orderBy(desc(theoryAttempts.createdAt))
          .limit(50);

        const data: TheoryAttemptDTO[] = rows.map((r) => ({
          id: r.id,
          learnerId: r.learnerId,
          totalQuestions: r.totalQuestions,
          correctAnswers: r.correctAnswers,
          scorePercent: r.scorePercent,
          categoryBreakdown: r.categoryBreakdown,
          createdAt: r.createdAt.toISOString(),
        }));

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // Server-side scoring — client never supplies score or correctness!
  router.post(
    '/theory/attempts',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.COURSE_READ),
    async (req, res, next) => {
      try {
        assertTheoryRoleAllowed(req.auth!.roles);
        const input = parseBody(submitTheoryAttemptSchema, req);
        const branchIds = req.auth!.branchIds;
        const branchId = branchIds[0];
        if (!branchId) throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No active branch.');

        if (input.learnerId) {
          const [learner] = await db
            .select({ id: learners.id })
            .from(learners)
            .where(and(eq(learners.id, input.learnerId), inArray(learners.branchId, branchIds)))
            .limit(1);
          if (!learner) throw notFoundError('Learner not found.');
        }

        const qIds = Array.from(new Set(input.answers.map((a) => a.questionId)));
        const qRows = await db
          .select()
          .from(theoryQuestions)
          .where(
            and(
              inArray(theoryQuestions.id, qIds),
              inArray(theoryQuestions.branchId, branchIds),
              eq(theoryQuestions.isActive, true),
            ),
          );
        const qMap = new Map(qRows.map((q) => [q.id, q]));

        if (qMap.size !== qIds.length) {
          throw new AppError(
            400,
            ERROR_CODES.VALIDATION_ERROR,
            'One or more submitted questions are invalid or inactive.',
          );
        }

        const breakdown: Record<string, { total: number; correct: number }> = {};
        let correctCount = 0;
        const gradedAnswers: Array<{
          questionId: string;
          selectedOptionIndex: number;
          isCorrect: boolean;
          correctOptionIndex: number;
          explanation: string | null;
        }> = [];

        for (const ans of input.answers) {
          const q = qMap.get(ans.questionId)!;
          const isCorrect = ans.selectedOptionIndex === q.correctOptionIndex;
          if (isCorrect) correctCount += 1;
          const bucket = breakdown[q.category] ?? { total: 0, correct: 0 };
          bucket.total += 1;
          if (isCorrect) bucket.correct += 1;
          breakdown[q.category] = bucket;
          gradedAnswers.push({
            questionId: q.id,
            selectedOptionIndex: ans.selectedOptionIndex,
            isCorrect,
            correctOptionIndex: q.correctOptionIndex,
            explanation: q.explanation,
          });
        }

        const totalQuestions = input.answers.length;
        const scorePercent = Math.round((correctCount / totalQuestions) * 100);

        const [attempt] = await db
          .insert(theoryAttempts)
          .values({
            branchId,
            learnerId: input.learnerId ?? null,
            submittedByUserId: req.auth!.userId,
            totalQuestions,
            correctAnswers: correctCount,
            scorePercent,
            categoryBreakdown: breakdown,
            answersJson: gradedAnswers.map((a) => ({
              questionId: a.questionId,
              selectedOptionIndex: a.selectedOptionIndex,
              isCorrect: a.isCorrect,
            })),
          })
          .returning();

        res.status(201).json({
          data: {
            id: attempt!.id,
            learnerId: attempt!.learnerId,
            totalQuestions,
            correctAnswers: correctCount,
            scorePercent,
            categoryBreakdown: breakdown,
            feedback: gradedAnswers,
            createdAt: attempt!.createdAt.toISOString(),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
