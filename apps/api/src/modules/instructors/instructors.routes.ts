import { Router, type RequestHandler } from 'express';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  createInstructorSchema,
  PERMISSIONS,
  ROLES,
  updateInstructorSchema,
  uuidSchema,
  type EmploymentStatus,
  type InstructorDTO,
  type InstructorShift,
  type PermissionCode,
  type VehicleCategory,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import {
  instructors,
  roles,
  userBranchMemberships,
  userRoles,
  users,
} from '../../db/schema/index.js';
import { AppError, conflictError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';

function mapInstructorRow(row: {
  id: string;
  branchId: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  employmentStatus: string;
  shift: string;
  vehicleCategories: string[];
  qualifications: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): InstructorDTO {
  return {
    id: row.id,
    branchId: row.branchId,
    userId: row.userId,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    employmentStatus: row.employmentStatus as EmploymentStatus,
    shift: row.shift as InstructorShift,
    vehicleCategories: row.vehicleCategories as VehicleCategory[],
    qualifications: row.qualifications,
    notes: row.notes,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function createInstructorsRouter(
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
    requirePermission(PERMISSIONS.INSTRUCTOR_READ),
    async (req, res, next) => {
      try {
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const rows = await db
          .select({
            id: instructors.id,
            branchId: instructors.branchId,
            userId: instructors.userId,
            fullName: users.fullName,
            email: users.email,
            phone: users.phone,
            employmentStatus: instructors.employmentStatus,
            shift: instructors.shift,
            vehicleCategories: instructors.vehicleCategories,
            qualifications: instructors.qualifications,
            notes: instructors.notes,
            isActive: instructors.isActive,
            createdAt: instructors.createdAt,
            updatedAt: instructors.updatedAt,
          })
          .from(instructors)
          .innerJoin(users, eq(instructors.userId, users.id))
          .where(inArray(instructors.branchId, branchIds))
          .orderBy(asc(users.fullName));

        res.status(200).json({ data: rows.map(mapInstructorRow) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.INSTRUCTOR_MANAGE),
    async (req, res, next) => {
      try {
        const input = parseBody(createInstructorSchema, req);
        const branchIds = req.auth!.branchIds;
        const primaryBranchId = branchIds[0];
        if (!primaryBranchId) throw notFoundError('No active branch assigned.');

        // Verify target user belongs to actor's branch and has INSTRUCTOR role
        const [membership] = await db
          .select({ branchId: userBranchMemberships.branchId })
          .from(userBranchMemberships)
          .where(
            and(
              eq(userBranchMemberships.userId, input.userId),
              inArray(userBranchMemberships.branchId, branchIds),
            ),
          )
          .limit(1);
        if (!membership) throw notFoundError('Staff user not found in your branch.');

        const [hasInstructorRole] = await db
          .select({ roleId: userRoles.roleId })
          .from(userRoles)
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .where(and(eq(userRoles.userId, input.userId), eq(roles.code, ROLES.INSTRUCTOR)))
          .limit(1);
        if (!hasInstructorRole) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            'The selected staff account must have the Instructor role.',
          );
        }

        const [dup] = await db
          .select({ id: instructors.id })
          .from(instructors)
          .where(eq(instructors.userId, input.userId))
          .limit(1);
        if (dup) {
          throw conflictError(
            'DUPLICATE_RESOURCE',
            'An instructor profile already exists for this user.',
          );
        }

        const uniqueCategories = [...new Set(input.vehicleCategories)];

        const created = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(instructors)
            .values({
              branchId: membership.branchId,
              userId: input.userId,
              shift: input.shift,
              vehicleCategories: uniqueCategories,
              qualifications: input.qualifications ?? null,
              notes: input.notes ?? null,
              employmentStatus: 'ACTIVE',
              isActive: true,
            })
            .returning();
          if (!row) throw new Error('Failed to create instructor profile.');

          await auditService.record(
            {
              branchId: membership.branchId,
              actorUserId: req.auth!.userId,
              action: 'instructor.created',
              targetType: 'instructor',
              targetId: row.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                userId: input.userId,
                shift: input.shift,
                vehicleCategories: uniqueCategories,
              },
            },
            tx,
          );

          const [userRow] = await tx
            .select({ fullName: users.fullName, email: users.email, phone: users.phone })
            .from(users)
            .where(eq(users.id, input.userId))
            .limit(1);

          return mapInstructorRow({
            ...row,
            fullName: userRow?.fullName ?? '',
            email: userRow?.email ?? '',
            phone: userRow?.phone ?? null,
          });
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:instructorId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.INSTRUCTOR_MANAGE),
    async (req, res, next) => {
      try {
        const instructorId = parseParam(uuidSchema, req.params.instructorId, 'instructorId');
        const input = parseBody(updateInstructorSchema, req);

        const [existing] = await db
          .select()
          .from(instructors)
          .where(
            and(
              eq(instructors.id, instructorId),
              inArray(instructors.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!existing) throw notFoundError('Instructor profile not found.');

        const updated = await db.transaction(async (tx) => {
          const [row] = await tx
            .update(instructors)
            .set({
              ...(input.employmentStatus !== undefined
                ? { employmentStatus: input.employmentStatus }
                : {}),
              ...(input.shift !== undefined ? { shift: input.shift } : {}),
              ...(input.vehicleCategories !== undefined
                ? { vehicleCategories: [...new Set(input.vehicleCategories)] }
                : {}),
              ...(input.qualifications !== undefined
                ? { qualifications: input.qualifications }
                : {}),
              ...(input.notes !== undefined ? { notes: input.notes } : {}),
              ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
              updatedAt: new Date(),
            })
            .where(eq(instructors.id, instructorId))
            .returning();

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: 'instructor.updated',
              targetType: 'instructor',
              targetId: instructorId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              beforeSummary: {
                shift: existing.shift,
                employmentStatus: existing.employmentStatus,
                isActive: existing.isActive,
              },
              afterSummary: {
                shift: row?.shift,
                employmentStatus: row?.employmentStatus,
                isActive: row?.isActive,
              },
            },
            tx,
          );

          const [userRow] = await tx
            .select({ fullName: users.fullName, email: users.email, phone: users.phone })
            .from(users)
            .where(eq(users.id, existing.userId))
            .limit(1);

          return mapInstructorRow({
            ...row!,
            fullName: userRow?.fullName ?? '',
            email: userRow?.email ?? '',
            phone: userRow?.phone ?? null,
          });
        });

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
