import { Router, type RequestHandler } from 'express';
import {
  ERROR_CODES,
  PERMISSIONS,
  updateSchedulingSettingsSchema,
  type PermissionCode,
  type SchedulingSettingsDTO,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { schoolSettings } from '../../db/schema/index.js';
import { AppError } from '../../lib/errors.js';
import { parseBody } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import {
  findConflictingFutureLessons,
  loadBranchSchedulingSettings,
  SETTING_KEYS,
} from './settings.service.js';

export function createSettingsRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  router.get(
    '/settings',
    requireAuth,
    requirePermission(PERMISSIONS.SETTINGS_READ),
    async (req, res, next) => {
      try {
        const branchId = req.auth!.branchIds[0];
        if (!branchId) {
          throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No active branch assigned.');
        }

        const config = await loadBranchSchedulingSettings(db, branchId);
        const flaggedConflicts = await findConflictingFutureLessons(db, branchId, config);

        const data: SchedulingSettingsDTO = {
          branchId,
          ...config,
          flaggedConflicts,
        };
        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/settings',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.SETTINGS_MANAGE),
    async (req, res, next) => {
      try {
        const branchId = req.auth!.branchIds[0];
        if (!branchId) {
          throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No active branch assigned.');
        }
        const input = parseBody(updateSchedulingSettingsSchema, req);

        const result = await db.transaction(async (tx) => {
          const before = await loadBranchSchedulingSettings(tx, branchId);
          const now = new Date();
          const beforeSummary: Record<string, unknown> = {};
          const afterSummary: Record<string, unknown> = {};

          const upsertKey = async (key: string, value: Record<string, unknown>) => {
            await tx
              .insert(schoolSettings)
              .values({
                branchId,
                key,
                value,
                status: 'CONFIRMED',
                updatedByUserId: req.auth!.userId,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: [schoolSettings.branchId, schoolSettings.key],
                set: {
                  value,
                  status: 'CONFIRMED',
                  updatedByUserId: req.auth!.userId,
                  updatedAt: now,
                },
              });
          };

          if (input.operatingHours !== undefined) {
            beforeSummary.operatingHours = before.operatingHours;
            afterSummary.operatingHours = input.operatingHours;
            await upsertKey(SETTING_KEYS.OPERATING_HOURS, input.operatingHours);
          }

          if (input.pickupTravelBufferMinutes !== undefined) {
            beforeSummary.pickupTravelBufferMinutes = before.pickupTravelBufferMinutes;
            afterSummary.pickupTravelBufferMinutes = input.pickupTravelBufferMinutes;
            await upsertKey(SETTING_KEYS.PICKUP_TRAVEL_BUFFER_MINUTES, {
              minutes: input.pickupTravelBufferMinutes,
            });
          }

          if (input.holidays !== undefined) {
            const dedupedByDate = new Map<string, string>();
            for (const h of input.holidays) dedupedByDate.set(h.date, h.label);
            const sortedHolidays = Array.from(dedupedByDate.entries())
              .map(([date, label]) => ({ date, label }))
              .sort((a, b) => a.date.localeCompare(b.date));
            beforeSummary.holidaysCount = before.holidays.length;
            afterSummary.holidays = sortedHolidays;
            await upsertKey(SETTING_KEYS.HOLIDAYS, { dates: sortedHolidays });
          }

          const updatedConfig = await loadBranchSchedulingSettings(tx, branchId);
          const flaggedConflicts = await findConflictingFutureLessons(
            tx,
            branchId,
            updatedConfig,
            now,
          );

          await auditService.record(
            {
              branchId,
              actorUserId: req.auth!.userId,
              action: 'settings.updated',
              targetType: 'school_settings',
              targetId: branchId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              beforeSummary,
              afterSummary: {
                ...afterSummary,
                flaggedConflictsCount: flaggedConflicts.length,
              },
            },
            tx,
          );

          return {
            branchId,
            ...updatedConfig,
            flaggedConflicts,
          } satisfies SchedulingSettingsDTO;
        });

        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
