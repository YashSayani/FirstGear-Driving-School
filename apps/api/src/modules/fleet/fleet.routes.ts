import { Router, type RequestHandler } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  createFuelRecordSchema,
  createIncidentSchema,
  createMaintenanceRecordSchema,
  createTrafficFineSchema,
  createVehicleDocumentSchema,
  PERMISSIONS,
  ROLES,
  updateTrafficFineSchema,
  uuidSchema,
  type ExpiryState,
  type FineAttributionStatus,
  type FinePaymentStatus,
  type IncidentSeverity,
  type IncidentStatus,
  type IncidentType,
  type MaintenanceType,
  type PermissionCode,
  type VehicleDocumentType,
  type VehicleOperatingCostSummaryDTO,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import {
  fuelRecords,
  instructors,
  maintenanceRecords,
  trafficFines,
  users,
  vehicleDocuments,
  vehicleIncidents,
  vehicles,
} from '../../db/schema/index.js';
import { forbiddenError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';

const EXPIRING_SOON_DAYS = 30;

function computeExpiryState(expiryDateStr: string): {
  expiryState: ExpiryState;
  daysUntilExpiry: number;
} {
  const todayIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const todayMs = new Date(`${todayIst}T00:00:00+05:30`).getTime();
  const expiryMs = new Date(`${expiryDateStr}T00:00:00+05:30`).getTime();
  const days = Math.round((expiryMs - todayMs) / 86_400_000);
  if (days < 0) return { expiryState: 'EXPIRED', daysUntilExpiry: days };
  if (days <= EXPIRING_SOON_DAYS) return { expiryState: 'EXPIRING_SOON', daysUntilExpiry: days };
  return { expiryState: 'VALID', daysUntilExpiry: days };
}

export function createFleetRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  const loadVehicleInScope = async (vehicleId: string, branchIds: string[]) => {
    const [veh] = await db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.id, vehicleId), inArray(vehicles.branchId, branchIds)))
      .limit(1);
    if (!veh) throw notFoundError('Vehicle not found.');
    return veh;
  };

  // Branch-wide fleet alerts (expiring/expired docs, open incidents, unassigned fines)
  router.get(
    '/fleet/alerts',
    requireAuth,
    requirePermission(PERMISSIONS.VEHICLE_READ),
    async (req, res, next) => {
      try {
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({
            data: { expiringDocs: [], expiredDocs: [], openIncidentsCount: 0, unassignedFinesCount: 0 },
          });
          return;
        }

        const docs = await db
          .select({
            id: vehicleDocuments.id,
            vehicleId: vehicleDocuments.vehicleId,
            registrationNumber: vehicles.registrationNumber,
            documentType: vehicleDocuments.documentType,
            expiryDate: vehicleDocuments.expiryDate,
          })
          .from(vehicleDocuments)
          .innerJoin(vehicles, eq(vehicleDocuments.vehicleId, vehicles.id))
          .where(inArray(vehicleDocuments.branchId, branchIds));

        const expiringDocs = [];
        const expiredDocs = [];
        for (const d of docs) {
          const { expiryState, daysUntilExpiry } = computeExpiryState(d.expiryDate);
          if (expiryState === 'EXPIRED') expiredDocs.push({ ...d, daysUntilExpiry });
          if (expiryState === 'EXPIRING_SOON') expiringDocs.push({ ...d, daysUntilExpiry });
        }

        const [openInc] = await db
          .select({ total: sql<number>`count(*)::int` })
          .from(vehicleIncidents)
          .where(
            and(
              inArray(vehicleIncidents.branchId, branchIds),
              inArray(vehicleIncidents.status, ['OPEN', 'UNDER_REVIEW']),
            ),
          );

        const [unassigned] = await db
          .select({ total: sql<number>`count(*)::int` })
          .from(trafficFines)
          .where(
            and(
              inArray(trafficFines.branchId, branchIds),
              eq(trafficFines.attributionStatus, 'UNASSIGNED_UNDER_REVIEW'),
            ),
          );

        res.status(200).json({
          data: {
            expiringDocs,
            expiredDocs,
            openIncidentsCount: openInc?.total ?? 0,
            unassignedFinesCount: unassigned?.total ?? 0,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // Full fleet detail & server-computed operating cost summary (FR-VEH-10)
  router.get(
    '/vehicles/:vehicleId/fleet',
    requireAuth,
    requirePermission(PERMISSIONS.VEHICLE_READ),
    async (req, res, next) => {
      try {
        const vehicleId = parseParam(uuidSchema, req.params.vehicleId, 'vehicleId');
        const vehicle = await loadVehicleInScope(vehicleId, req.auth!.branchIds);

        const [docRows, maintRows, fuelRows, incidentRows, fineRows] = await Promise.all([
          db
            .select()
            .from(vehicleDocuments)
            .where(eq(vehicleDocuments.vehicleId, vehicleId))
            .orderBy(desc(vehicleDocuments.expiryDate)),
          db
            .select()
            .from(maintenanceRecords)
            .where(eq(maintenanceRecords.vehicleId, vehicleId))
            .orderBy(desc(maintenanceRecords.serviceDate)),
          db
            .select()
            .from(fuelRecords)
            .where(eq(fuelRecords.vehicleId, vehicleId))
            .orderBy(desc(fuelRecords.fueledDate)),
          db
            .select({
              id: vehicleIncidents.id,
              vehicleId: vehicleIncidents.vehicleId,
              lessonId: vehicleIncidents.lessonId,
              incidentType: vehicleIncidents.incidentType,
              severity: vehicleIncidents.severity,
              status: vehicleIncidents.status,
              occurredAt: vehicleIncidents.occurredAt,
              description: vehicleIncidents.description,
              resolutionNotes: vehicleIncidents.resolutionNotes,
              reportedByName: users.fullName,
              createdAt: vehicleIncidents.createdAt,
            })
            .from(vehicleIncidents)
            .leftJoin(users, eq(vehicleIncidents.reportedByUserId, users.id))
            .where(eq(vehicleIncidents.vehicleId, vehicleId))
            .orderBy(desc(vehicleIncidents.occurredAt)),
          db
            .select({
              id: trafficFines.id,
              vehicleId: trafficFines.vehicleId,
              lessonId: trafficFines.lessonId,
              challanNumber: trafficFines.challanNumber,
              fineDate: trafficFines.fineDate,
              amountPaise: trafficFines.amountPaise,
              attributionStatus: trafficFines.attributionStatus,
              attributedInstructorId: trafficFines.attributedInstructorId,
              attributedInstructorName: users.fullName,
              evidenceNotes: trafficFines.evidenceNotes,
              paymentStatus: trafficFines.paymentStatus,
              notes: trafficFines.notes,
              createdAt: trafficFines.createdAt,
            })
            .from(trafficFines)
            .leftJoin(instructors, eq(trafficFines.attributedInstructorId, instructors.id))
            .leftJoin(users, eq(instructors.userId, users.id))
            .where(eq(trafficFines.vehicleId, vehicleId))
            .orderBy(desc(trafficFines.fineDate)),
        ]);

        const documents = docRows.map((d) => {
          const { expiryState, daysUntilExpiry } = computeExpiryState(d.expiryDate);
          return {
            id: d.id,
            vehicleId: d.vehicleId,
            documentType: d.documentType as VehicleDocumentType,
            referenceNumber: d.referenceNumber,
            issuedDate: d.issuedDate,
            expiryDate: d.expiryDate,
            expiryState,
            daysUntilExpiry,
            notes: d.notes,
            createdAt: d.createdAt.toISOString(),
          };
        });

        const maintenanceCostPaise = maintRows.reduce((s, r) => s + r.costPaise, 0);
        const totalDowntimeHours = maintRows.reduce((s, r) => s + (r.downtimeHours ?? 0), 0);
        const fuelCostPaise = fuelRows.reduce((s, r) => s + r.costPaise, 0);
        const totalFuelMl = fuelRows.reduce((s, r) => s + r.litersMl, 0);
        const finesCostPaise = fineRows.reduce((s, r) => s + r.amountPaise, 0);

        const summary: VehicleOperatingCostSummaryDTO = {
          maintenanceCostPaise,
          fuelCostPaise,
          finesCostPaise,
          totalOperatingCostPaise: maintenanceCostPaise + fuelCostPaise + finesCostPaise,
          totalDowntimeHours,
          totalFuelMl,
          expiringDocumentsCount: documents.filter((d) => d.expiryState === 'EXPIRING_SOON').length,
          expiredDocumentsCount: documents.filter((d) => d.expiryState === 'EXPIRED').length,
          openIncidentsCount: incidentRows.filter(
            (i) => i.status === 'OPEN' || i.status === 'UNDER_REVIEW',
          ).length,
          unassignedFinesCount: fineRows.filter(
            (f) => f.attributionStatus === 'UNASSIGNED_UNDER_REVIEW',
          ).length,
        };

        res.status(200).json({
          data: {
            vehicle: {
              ...vehicle,
              createdAt: vehicle.createdAt.toISOString(),
              updatedAt: vehicle.updatedAt.toISOString(),
            },
            summary,
            documents,
            maintenance: maintRows.map((r) => ({
              id: r.id,
              vehicleId: r.vehicleId,
              maintenanceType: r.maintenanceType as MaintenanceType,
              serviceDate: r.serviceDate,
              description: r.description,
              vendorName: r.vendorName,
              odometerKm: r.odometerKm,
              costPaise: r.costPaise,
              downtimeHours: r.downtimeHours,
              returnedToServiceAt: r.returnedToServiceAt
                ? r.returnedToServiceAt.toISOString()
                : null,
              createdAt: r.createdAt.toISOString(),
            })),
            fuel: fuelRows.map((r) => ({
              id: r.id,
              vehicleId: r.vehicleId,
              fueledDate: r.fueledDate,
              litersMl: r.litersMl,
              costPaise: r.costPaise,
              odometerKm: r.odometerKm,
              stationName: r.stationName,
              notes: r.notes,
              createdAt: r.createdAt.toISOString(),
            })),
            incidents: incidentRows.map((i) => ({
              id: i.id,
              vehicleId: i.vehicleId,
              lessonId: i.lessonId,
              incidentType: i.incidentType as IncidentType,
              severity: i.severity as IncidentSeverity,
              status: i.status as IncidentStatus,
              occurredAt: i.occurredAt.toISOString(),
              description: i.description,
              resolutionNotes: i.resolutionNotes,
              reportedByName: i.reportedByName ?? null,
              createdAt: i.createdAt.toISOString(),
            })),
            fines: fineRows.map((f) => ({
              id: f.id,
              vehicleId: f.vehicleId,
              lessonId: f.lessonId,
              challanNumber: f.challanNumber,
              fineDate: f.fineDate,
              amountPaise: f.amountPaise,
              attributionStatus: f.attributionStatus as FineAttributionStatus,
              attributedInstructorId: f.attributedInstructorId,
              attributedInstructorName: f.attributedInstructorName ?? null,
              evidenceNotes: f.evidenceNotes,
              paymentStatus: f.paymentStatus as FinePaymentStatus,
              notes: f.notes,
              createdAt: f.createdAt.toISOString(),
            })),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // Add vehicle document (FR-VEH-06)
  router.post(
    '/vehicles/:vehicleId/documents',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.VEHICLE_MANAGE),
    async (req, res, next) => {
      try {
        const vehicleId = parseParam(uuidSchema, req.params.vehicleId, 'vehicleId');
        const input = parseBody(createVehicleDocumentSchema, req);
        const vehicle = await loadVehicleInScope(vehicleId, req.auth!.branchIds);

        const [created] = await db
          .insert(vehicleDocuments)
          .values({
            branchId: vehicle.branchId,
            vehicleId,
            documentType: input.documentType,
            referenceNumber: input.referenceNumber ?? null,
            issuedDate: input.issuedDate ?? null,
            expiryDate: input.expiryDate,
            notes: input.notes ?? null,
            createdByUserId: req.auth!.userId,
          })
          .returning();

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Add maintenance / servicing record (FR-VEH-07; optional safe return-to-service)
  router.post(
    '/vehicles/:vehicleId/maintenance',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.VEHICLE_MANAGE),
    async (req, res, next) => {
      try {
        const vehicleId = parseParam(uuidSchema, req.params.vehicleId, 'vehicleId');
        const input = parseBody(createMaintenanceRecordSchema, req);
        const vehicle = await loadVehicleInScope(vehicleId, req.auth!.branchIds);

        const created = await db.transaction(async (tx) => {
          const returnedAt = input.markReturnedToService ? new Date() : null;
          const [row] = await tx
            .insert(maintenanceRecords)
            .values({
              branchId: vehicle.branchId,
              vehicleId,
              maintenanceType: input.maintenanceType,
              serviceDate: input.serviceDate,
              description: input.description,
              vendorName: input.vendorName ?? null,
              odometerKm: input.odometerKm ?? null,
              costPaise: input.costPaise,
              downtimeHours: input.downtimeHours ?? null,
              returnedToServiceAt: returnedAt,
              createdByUserId: req.auth!.userId,
            })
            .returning();

          if (input.markReturnedToService) {
            await tx
              .update(vehicles)
              .set({ status: 'AVAILABLE', isActive: true, updatedAt: new Date() })
              .where(eq(vehicles.id, vehicleId));
          }

          await auditService.record(
            {
              branchId: vehicle.branchId,
              actorUserId: req.auth!.userId,
              action: 'vehicle.maintenance_recorded',
              targetType: 'vehicle',
              targetId: vehicleId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                maintenanceType: input.maintenanceType,
                costPaise: input.costPaise,
                markReturnedToService: Boolean(input.markReturnedToService),
              },
            },
            tx,
          );
          return row!;
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Add fuel record (FR-VEH-07)
  router.post(
    '/vehicles/:vehicleId/fuel',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.VEHICLE_MANAGE),
    async (req, res, next) => {
      try {
        const vehicleId = parseParam(uuidSchema, req.params.vehicleId, 'vehicleId');
        const input = parseBody(createFuelRecordSchema, req);
        const vehicle = await loadVehicleInScope(vehicleId, req.auth!.branchIds);

        const [created] = await db
          .insert(fuelRecords)
          .values({
            branchId: vehicle.branchId,
            vehicleId,
            fueledDate: input.fueledDate,
            litersMl: input.litersMl,
            costPaise: input.costPaise,
            odometerKm: input.odometerKm ?? null,
            stationName: input.stationName ?? null,
            notes: input.notes ?? null,
            createdByUserId: req.auth!.userId,
          })
          .returning();

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Report incident / breakdown / damage (Admin OR Instructor per FR-INST-06 / RBAC_MATRIX.md)
  router.post(
    '/vehicles/:vehicleId/incidents',
    requireAuth,
    requireCsrf,
    async (req, res, next) => {
      try {
        const allowed =
          req.auth!.roles.includes(ROLES.ADMIN) ||
          req.auth!.roles.includes(ROLES.INSTRUCTOR) ||
          req.auth!.roles.includes(ROLES.RECEPTIONIST);
        if (!allowed) {
          throw forbiddenError('FORBIDDEN', 'You do not have permission to report vehicle issues.');
        }

        const vehicleId = parseParam(uuidSchema, req.params.vehicleId, 'vehicleId');
        const input = parseBody(createIncidentSchema, req);
        const vehicle = await loadVehicleInScope(vehicleId, req.auth!.branchIds);

        const created = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(vehicleIncidents)
            .values({
              branchId: vehicle.branchId,
              vehicleId,
              lessonId: input.lessonId ?? null,
              incidentType: input.incidentType,
              severity: input.severity,
              status: 'OPEN',
              occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
              description: input.description,
              reportedByUserId: req.auth!.userId,
            })
            .returning();

          await auditService.record(
            {
              branchId: vehicle.branchId,
              actorUserId: req.auth!.userId,
              action: 'vehicle.incident_reported',
              targetType: 'vehicle',
              targetId: vehicleId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: { incidentType: input.incidentType, severity: input.severity },
            },
            tx,
          );
          return row!;
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Add traffic fine (FR-VEH-09, BR-10: defaults to UNASSIGNED_UNDER_REVIEW)
  router.post(
    '/vehicles/:vehicleId/fines',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.VEHICLE_MANAGE),
    async (req, res, next) => {
      try {
        const vehicleId = parseParam(uuidSchema, req.params.vehicleId, 'vehicleId');
        const input = parseBody(createTrafficFineSchema, req);
        const vehicle = await loadVehicleInScope(vehicleId, req.auth!.branchIds);

        const created = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(trafficFines)
            .values({
              branchId: vehicle.branchId,
              vehicleId,
              lessonId: input.lessonId ?? null,
              challanNumber: input.challanNumber ?? null,
              fineDate: input.fineDate,
              amountPaise: input.amountPaise,
              attributionStatus: input.attributionStatus,
              attributedInstructorId:
                input.attributionStatus === 'ATTRIBUTED'
                  ? (input.attributedInstructorId ?? null)
                  : null,
              evidenceNotes: input.evidenceNotes ?? null,
              paymentStatus: input.paymentStatus,
              notes: input.notes ?? null,
              createdByUserId: req.auth!.userId,
            })
            .returning();

          await auditService.record(
            {
              branchId: vehicle.branchId,
              actorUserId: req.auth!.userId,
              action: 'vehicle.fine_recorded',
              targetType: 'traffic_fine',
              targetId: row!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                vehicleId,
                amountPaise: input.amountPaise,
                attributionStatus: input.attributionStatus,
              },
            },
            tx,
          );
          return row!;
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Update traffic fine attribution / status (BR-10 evidence enforced)
  router.patch(
    '/traffic-fines/:fineId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.VEHICLE_MANAGE),
    async (req, res, next) => {
      try {
        const fineId = parseParam(uuidSchema, req.params.fineId, 'fineId');
        const input = parseBody(updateTrafficFineSchema, req);

        const [existing] = await db
          .select()
          .from(trafficFines)
          .where(
            and(eq(trafficFines.id, fineId), inArray(trafficFines.branchId, req.auth!.branchIds)),
          )
          .limit(1);
        if (!existing) throw notFoundError('Traffic fine not found.');

        const [updated] = await db
          .update(trafficFines)
          .set({
            ...(input.attributionStatus !== undefined
              ? { attributionStatus: input.attributionStatus }
              : {}),
            ...(input.attributedInstructorId !== undefined
              ? { attributedInstructorId: input.attributedInstructorId }
              : {}),
            ...(input.evidenceNotes !== undefined ? { evidenceNotes: input.evidenceNotes } : {}),
            ...(input.paymentStatus !== undefined ? { paymentStatus: input.paymentStatus } : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
            updatedAt: new Date(),
          })
          .where(eq(trafficFines.id, fineId))
          .returning();

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
