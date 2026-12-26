import { Router, type RequestHandler } from 'express';
import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import {
  ACTIVE_BLOCKING_LESSON_STATUSES,
  createVehicleSchema,
  PERMISSIONS,
  UNAVAILABLE_VEHICLE_STATUSES,
  updateVehicleStatusSchema,
  uuidSchema,
  type PermissionCode,
  type VehicleCategory,
  type VehicleDTO,
  type VehicleStatus,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { learners, lessons, vehicles } from '../../db/schema/index.js';
import { conflictError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';

function mapVehicleRow(r: typeof vehicles.$inferSelect): VehicleDTO {
  return {
    id: r.id,
    branchId: r.branchId,
    registrationNumber: r.registrationNumber,
    vehicleCategory: r.vehicleCategory as VehicleCategory,
    makeModel: r.makeModel,
    status: r.status as VehicleStatus,
    notes: r.notes,
    isActive: r.isActive,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function createVehiclesRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  router.get(
    '/',
    requireAuth,
    requirePermission(PERMISSIONS.VEHICLE_READ),
    async (req, res, next) => {
      try {
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const rows = await db
          .select()
          .from(vehicles)
          .where(inArray(vehicles.branchId, branchIds))
          .orderBy(asc(vehicles.registrationNumber));
        res.status(200).json({ data: rows.map(mapVehicleRow) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.VEHICLE_MANAGE),
    async (req, res, next) => {
      try {
        const input = parseBody(createVehicleSchema, req);
        const branchId = req.auth!.branchIds[0];
        if (!branchId) throw notFoundError('No active branch assigned.');

        const [dup] = await db
          .select({ id: vehicles.id })
          .from(vehicles)
          .where(
            and(
              eq(vehicles.branchId, branchId),
              eq(vehicles.registrationNumber, input.registrationNumber),
            ),
          )
          .limit(1);
        if (dup) {
          throw conflictError(
            'DUPLICATE_RESOURCE',
            'A vehicle with this registration number already exists.',
          );
        }

        const created = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(vehicles)
            .values({
              branchId,
              registrationNumber: input.registrationNumber,
              vehicleCategory: input.vehicleCategory,
              makeModel: input.makeModel,
              status: 'AVAILABLE',
              notes: input.notes ?? null,
              isActive: true,
            })
            .returning();

          await auditService.record(
            {
              branchId,
              actorUserId: req.auth!.userId,
              action: 'vehicle.created',
              targetType: 'vehicle',
              targetId: row!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                registrationNumber: input.registrationNumber,
                vehicleCategory: input.vehicleCategory,
              },
            },
            tx,
          );
          return mapVehicleRow(row!);
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Status update — identifies affected future active bookings when marked unavailable (FR-VEH-05, BR-05)
  router.patch(
    '/:vehicleId/status',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.VEHICLE_MANAGE),
    async (req, res, next) => {
      try {
        const vehicleId = parseParam(uuidSchema, req.params.vehicleId, 'vehicleId');
        const input = parseBody(updateVehicleStatusSchema, req);

        const [existing] = await db
          .select()
          .from(vehicles)
          .where(
            and(eq(vehicles.id, vehicleId), inArray(vehicles.branchId, req.auth!.branchIds)),
          )
          .limit(1);
        if (!existing) throw notFoundError('Vehicle not found.');

        const result = await db.transaction(async (tx) => {
          const [row] = await tx
            .update(vehicles)
            .set({
              status: input.status,
              isActive: input.status !== 'INACTIVE',
              updatedAt: new Date(),
            })
            .where(eq(vehicles.id, vehicleId))
            .returning();

          const affectedBookings = UNAVAILABLE_VEHICLE_STATUSES.includes(input.status)
            ? await tx
                .select({
                  id: lessons.id,
                  startsAt: lessons.startsAt,
                  endsAt: lessons.endsAt,
                  status: lessons.status,
                  learnerName: learners.fullName,
                })
                .from(lessons)
                .innerJoin(learners, eq(lessons.learnerId, learners.id))
                .where(
                  and(
                    eq(lessons.vehicleId, vehicleId),
                    gte(lessons.startsAt, new Date()),
                    inArray(lessons.status, [...ACTIVE_BLOCKING_LESSON_STATUSES]),
                  ),
                )
                .orderBy(asc(lessons.startsAt))
            : [];

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: 'vehicle.status_changed',
              targetType: 'vehicle',
              targetId: vehicleId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              beforeSummary: { status: existing.status },
              afterSummary: {
                status: input.status,
                reason: input.reason ?? null,
                affectedBookingsCount: affectedBookings.length,
              },
            },
            tx,
          );

          return {
            vehicle: mapVehicleRow(row!),
            affectedBookings: affectedBookings.map((b) => ({
              ...b,
              startsAt: b.startsAt.toISOString(),
              endsAt: b.endsAt.toISOString(),
            })),
          };
        });

        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
