import { Router, type RequestHandler } from 'express';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  createNotificationSchema,
  ERROR_CODES,
  PERMISSIONS,
  uuidSchema,
  type NotificationChannel,
  type NotificationDTO,
  type NotificationStatus,
  type PermissionCode,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { notifications, users } from '../../db/schema/index.js';
import { AppError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { dispatchNextDayLessonReminders } from './notifications.service.js';

function mapNotification(row: typeof notifications.$inferSelect): NotificationDTO {
  return {
    id: row.id,
    recipientUserId: row.recipientUserId,
    eventType: row.eventType,
    channel: row.channel as NotificationChannel,
    title: row.title,
    message: row.message,
    deliveryStatus: row.deliveryStatus as NotificationStatus,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    lastError: row.lastError,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createNotificationsRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  // Strictly scoped to the signed-in user's own notifications
  router.get('/notifications', requireAuth, async (req, res, next) => {
    try {
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.recipientUserId, req.auth!.userId))
        .orderBy(desc(notifications.createdAt))
        .limit(50);

      const unreadCount = rows.filter((r) => !r.readAt).length;
      res.status(200).json({
        data: rows.map(mapNotification),
        unreadCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/notifications/:notificationId/read',
    requireAuth,
    requireCsrf,
    async (req, res, next) => {
      try {
        const notificationId = parseParam(uuidSchema, req.params.notificationId, 'notificationId');
        const [existing] = await db
          .select()
          .from(notifications)
          .where(
            and(
              eq(notifications.id, notificationId),
              eq(notifications.recipientUserId, req.auth!.userId),
            ),
          )
          .limit(1);
        if (!existing) throw notFoundError('Notification not found.');

        const [updated] = await db
          .update(notifications)
          .set({ readAt: new Date(), deliveryStatus: 'READ' })
          .where(eq(notifications.id, notificationId))
          .returning();

        res.status(200).json({ data: mapNotification(updated!) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/notifications/mark-all-read', requireAuth, requireCsrf, async (req, res, next) => {
    try {
      await db
        .update(notifications)
        .set({ readAt: new Date(), deliveryStatus: 'READ' })
        .where(
          and(eq(notifications.recipientUserId, req.auth!.userId), isNull(notifications.readAt)),
        );
      res.status(200).json({ data: { ok: true } });
    } catch (err) {
      next(err);
    }
  });

  // Admin outbox monitor (OD-08: external email/SMS/WhatsApp stay queued until providers configured)
  router.get(
    '/notifications/outbox',
    requireAuth,
    requirePermission(PERMISSIONS.SETTINGS_MANAGE),
    async (req, res, next) => {
      try {
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const rows = await db
          .select()
          .from(notifications)
          .where(inArray(notifications.branchId, branchIds))
          .orderBy(desc(notifications.createdAt))
          .limit(100);

        res.status(200).json({ data: rows.map(mapNotification) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Deduplicated notification dispatch (FR-NOTIFY-07, FR-NOTIFY-08)
  router.post(
    '/notifications',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.SETTINGS_MANAGE),
    async (req, res, next) => {
      try {
        const input = parseBody(createNotificationSchema, req);
        const branchId = req.auth!.branchIds[0];
        if (!branchId) throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No active branch.');

        const [recipient] = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, input.recipientUserId))
          .limit(1);
        if (!recipient) throw notFoundError('Recipient user not found.');

        const [dup] = await db
          .select()
          .from(notifications)
          .where(eq(notifications.dedupKey, input.dedupKey))
          .limit(1);
        if (dup) {
          res.status(200).json({ data: mapNotification(dup), deduplicated: true });
          return;
        }

        const isInApp = input.channel === 'IN_APP';
        const [created] = await db
          .insert(notifications)
          .values({
            branchId,
            recipientUserId: input.recipientUserId,
            eventType: input.eventType,
            channel: input.channel,
            title: input.title,
            message: input.message,
            dedupKey: input.dedupKey,
            deliveryStatus: isInApp ? 'SENT' : 'PENDING',
            attempts: isInApp ? 1 : 0,
            lastError: isInApp ? null : 'External provider not configured (OD-08 pending).',
            sentAt: isInApp ? new Date() : null,
          })
          .returning();

        await auditService.record({
          branchId,
          actorUserId: req.auth!.userId,
          action: 'notification.dispatched',
          targetType: 'notification',
          targetId: created!.id,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: { channel: input.channel, eventType: input.eventType },
        });

        res.status(201).json({ data: mapNotification(created!), deduplicated: false });
      } catch (err) {
        next(err);
      }
    },
  );

  // Admin-triggered deduplicated next-day reminders for active lessons in tomorrow's IST window (NOT-02)
  router.post(
    '/notifications/dispatch-reminders',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.SETTINGS_MANAGE),
    async (req, res, next) => {
      try {
        const result = await dispatchNextDayLessonReminders(db, {
          branchIds: req.auth!.branchIds,
        });

        await auditService.record({
          branchId: req.auth!.branchIds[0] ?? null,
          actorUserId: req.auth!.userId,
          action: 'notification.reminders_dispatched',
          targetType: 'notification',
          targetId: result.targetDateIst,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: {
            targetDateIst: result.targetDateIst,
            activeLessonsScanned: result.activeLessonsScanned,
            createdCount: result.createdCount,
            skippedDuplicatesCount: result.skippedDuplicatesCount,
          },
        });

        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  // Admin bounded retry trigger for failed/pending external outbox entries
  router.post(
    '/notifications/:notificationId/retry',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.SETTINGS_MANAGE),
    async (req, res, next) => {
      try {
        const notificationId = parseParam(uuidSchema, req.params.notificationId, 'notificationId');
        const [row] = await db
          .select()
          .from(notifications)
          .where(
            and(
              eq(notifications.id, notificationId),
              inArray(notifications.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!row) throw notFoundError('Notification not found.');

        if (row.channel === 'IN_APP') {
          res.status(200).json({ data: mapNotification(row) });
          return;
        }
        if (row.attempts >= row.maxAttempts) {
          throw new AppError(
            409,
            ERROR_CODES.CONFLICT,
            `Retry limit reached (${row.maxAttempts} attempts).`,
          );
        }

        const [updated] = await db
          .update(notifications)
          .set({
            attempts: sql`${notifications.attempts} + 1`,
            deliveryStatus: 'FAILED',
            lastError: 'External provider adapter not configured (OD-08 policy pending).',
          })
          .where(eq(notifications.id, notificationId))
          .returning();

        res.status(200).json({ data: mapNotification(updated!) });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
