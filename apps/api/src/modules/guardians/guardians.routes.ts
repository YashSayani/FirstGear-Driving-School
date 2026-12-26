import { Router, type RequestHandler } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  createGuardianLinkSchema,
  ERROR_CODES,
  PERMISSIONS,
  uuidSchema,
  type GuardianLinkDTO,
  type PermissionCode,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { guardianLinks, learners, users } from '../../db/schema/index.js';
import { AppError, notFoundError } from '../../lib/errors.js';
import { createDisabledPaymentGatewayAdapter } from '../../lib/payment-gateway.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { assertLearnerAccessible } from '../auth/scope.js';

export function createGuardiansAndWebhooksRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();
  const gateway = createDisabledPaymentGatewayAdapter();

  router.get(
    '/learners/:learnerId/guardians',
    requireAuth,
    requirePermission(PERMISSIONS.LEARNER_READ),
    async (req, res, next) => {
      try {
        const learnerId = parseParam(uuidSchema, req.params.learnerId, 'learnerId');
        await assertLearnerAccessible(db, req.auth!, learnerId);
        const [learner] = await db
          .select({ id: learners.id })
          .from(learners)
          .where(and(eq(learners.id, learnerId), inArray(learners.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!learner) throw notFoundError('Learner not found.');

        const rows = await db
          .select({
            id: guardianLinks.id,
            learnerId: guardianLinks.learnerId,
            guardianUserId: guardianLinks.guardianUserId,
            guardianName: users.fullName,
            guardianEmail: users.email,
            relationship: guardianLinks.relationship,
            canViewSchedule: guardianLinks.canViewSchedule,
            canViewProgress: guardianLinks.canViewProgress,
            canViewPayments: guardianLinks.canViewPayments,
            consentRecordedAt: guardianLinks.consentRecordedAt,
            consentNotes: guardianLinks.consentNotes,
            revokedAt: guardianLinks.revokedAt,
          })
          .from(guardianLinks)
          .innerJoin(users, eq(guardianLinks.guardianUserId, users.id))
          .where(eq(guardianLinks.learnerId, learnerId))
          .orderBy(desc(guardianLinks.createdAt));

        const data: GuardianLinkDTO[] = rows.map((r) => ({
          ...r,
          consentRecordedAt: r.consentRecordedAt.toISOString(),
          revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
        }));

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/learners/:learnerId/guardians',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.LEARNER_UPDATE),
    async (req, res, next) => {
      try {
        const learnerId = parseParam(uuidSchema, req.params.learnerId, 'learnerId');
        const input = parseBody(createGuardianLinkSchema, req);

        const [learner] = await db
          .select()
          .from(learners)
          .where(and(eq(learners.id, learnerId), inArray(learners.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!learner) throw notFoundError('Learner not found.');

        const [guardian] = await db
          .select({ id: users.id, fullName: users.fullName, email: users.email })
          .from(users)
          .where(eq(users.email, input.guardianEmail.toLowerCase()))
          .limit(1);
        if (!guardian) {
          throw new AppError(
            404,
            ERROR_CODES.NOT_FOUND,
            'No user account found with that email. Create a Parent/Guardian account first.',
          );
        }

        const [created] = await db
          .insert(guardianLinks)
          .values({
            branchId: learner.branchId,
            learnerId,
            guardianUserId: guardian.id,
            relationship: input.relationship,
            canViewSchedule: input.canViewSchedule,
            canViewProgress: input.canViewProgress,
            canViewPayments: input.canViewPayments,
            consentNotes: input.consentNotes,
            createdByUserId: req.auth!.userId,
          })
          .returning();

        await auditService.record({
          branchId: learner.branchId,
          actorUserId: req.auth!.userId,
          action: 'guardian.link_created',
          targetType: 'guardian_link',
          targetId: created!.id,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: {
            learnerId,
            guardianUserId: guardian.id,
            canViewPayments: input.canViewPayments,
          },
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // BR-09: Revoking guardian access preserves learner account and history completely
  router.post(
    '/guardian-links/:linkId/revoke',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.USER_MANAGE),
    async (req, res, next) => {
      try {
        const linkId = parseParam(uuidSchema, req.params.linkId, 'linkId');
        const [existing] = await db
          .select()
          .from(guardianLinks)
          .where(
            and(
              eq(guardianLinks.id, linkId),
              inArray(guardianLinks.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!existing) throw notFoundError('Guardian link not found.');

        const [updated] = await db
          .update(guardianLinks)
          .set({ revokedAt: new Date() })
          .where(eq(guardianLinks.id, linkId))
          .returning();

        await auditService.record({
          branchId: existing.branchId,
          actorUserId: req.auth!.userId,
          action: 'guardian.link_revoked',
          targetType: 'guardian_link',
          targetId: linkId,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: { learnerId: existing.learnerId },
        });

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  // Fail-closed payment gateway webhook boundary (FR-PAY-12)
  router.post('/webhooks/payments/:provider', (_req, res) => {
    if (!gateway.isEnabled) {
      res.status(503).json({
        error: {
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
          message:
            'Online payment gateway is not enabled. Use offline payment recording until a provider and signing secret are configured.',
          requestId: _req.requestId ?? 'unknown',
        },
      });
      return;
    }
    res.status(401).json({
      error: {
        code: ERROR_CODES.UNAUTHENTICATED,
        message: 'Invalid webhook signature.',
        requestId: _req.requestId ?? 'unknown',
      },
    });
  });

  return router;
}
