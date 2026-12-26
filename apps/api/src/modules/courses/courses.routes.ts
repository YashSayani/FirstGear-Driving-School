import { Router, type RequestHandler } from 'express';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  createCourseSchema,
  PERMISSIONS,
  updateCourseSchema,
  uuidSchema,
  type CourseDTO,
  type EntitlementType,
  type PermissionCode,
  type VehicleCategory,
} from '@firstgear/shared';
import type { DbClient, DbExecutor } from '../../db/index.js';
import { courseEntitlements, courses } from '../../db/schema/index.js';
import { conflictError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';

async function hydrateCourses(
  executor: DbExecutor,
  rows: (typeof courses.$inferSelect)[],
): Promise<CourseDTO[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const entRows = await executor
    .select()
    .from(courseEntitlements)
    .where(inArray(courseEntitlements.courseId, ids));

  const entMap = new Map<string, Array<{ entitlementType: EntitlementType; quantity: number }>>();
  for (const e of entRows) {
    const list = entMap.get(e.courseId) ?? [];
    list.push({
      entitlementType: e.entitlementType as EntitlementType,
      quantity: e.quantity,
    });
    entMap.set(e.courseId, list);
  }

  return rows.map((r) => ({
    id: r.id,
    branchId: r.branchId,
    code: r.code,
    name: r.name,
    description: r.description,
    vehicleCategory: r.vehicleCategory as VehicleCategory,
    basePricePaise: r.basePricePaise,
    lessonDurationMinutes: r.lessonDurationMinutes,
    isActive: r.isActive,
    entitlements: entMap.get(r.id) ?? [],
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export function createCoursesRouter(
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
    requirePermission(PERMISSIONS.COURSE_READ),
    async (req, res, next) => {
      try {
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const rows = await db
          .select()
          .from(courses)
          .where(inArray(courses.branchId, branchIds))
          .orderBy(asc(courses.name));
        res.status(200).json({ data: await hydrateCourses(db, rows) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.COURSE_MANAGE),
    async (req, res, next) => {
      try {
        const input = parseBody(createCourseSchema, req);
        const branchId = req.auth!.branchIds[0];
        if (!branchId) throw notFoundError('No active branch assigned.');

        const [existing] = await db
          .select({ id: courses.id })
          .from(courses)
          .where(and(eq(courses.branchId, branchId), eq(courses.code, input.code)))
          .limit(1);
        if (existing) {
          throw conflictError(
            'DUPLICATE_RESOURCE',
            'A course with this code already exists in your branch.',
          );
        }

        const created = await db.transaction(async (tx) => {
          const [courseRow] = await tx
            .insert(courses)
            .values({
              branchId,
              code: input.code,
              name: input.name,
              description: input.description ?? null,
              vehicleCategory: input.vehicleCategory,
              basePricePaise: input.basePricePaise,
              lessonDurationMinutes: input.lessonDurationMinutes,
              isActive: true,
            })
            .returning();
          if (!courseRow) throw new Error('Failed to create course.');

          await tx.insert(courseEntitlements).values(
            input.entitlements.map((e) => ({
              courseId: courseRow.id,
              entitlementType: e.entitlementType,
              quantity: e.quantity,
            })),
          );

          await auditService.record(
            {
              branchId,
              actorUserId: req.auth!.userId,
              action: 'course.created',
              targetType: 'course',
              targetId: courseRow.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                code: input.code,
                name: input.name,
                basePricePaise: input.basePricePaise,
              },
            },
            tx,
          );

          return (await hydrateCourses(tx, [courseRow]))[0]!;
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:courseId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.COURSE_MANAGE),
    async (req, res, next) => {
      try {
        const courseId = parseParam(uuidSchema, req.params.courseId, 'courseId');
        const input = parseBody(updateCourseSchema, req);

        const [existing] = await db
          .select()
          .from(courses)
          .where(and(eq(courses.id, courseId), inArray(courses.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!existing) throw notFoundError('Course not found.');

        const updated = await db.transaction(async (tx) => {
          const [row] = await tx
            .update(courses)
            .set({
              ...(input.name !== undefined ? { name: input.name } : {}),
              ...(input.description !== undefined ? { description: input.description } : {}),
              ...(input.basePricePaise !== undefined
                ? { basePricePaise: input.basePricePaise }
                : {}),
              ...(input.lessonDurationMinutes !== undefined
                ? { lessonDurationMinutes: input.lessonDurationMinutes }
                : {}),
              ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
              updatedAt: new Date(),
            })
            .where(eq(courses.id, courseId))
            .returning();

          if (input.entitlements) {
            await tx.delete(courseEntitlements).where(eq(courseEntitlements.courseId, courseId));
            await tx.insert(courseEntitlements).values(
              input.entitlements.map((e) => ({
                courseId,
                entitlementType: e.entitlementType,
                quantity: e.quantity,
              })),
            );
          }

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: 'course.updated',
              targetType: 'course',
              targetId: courseId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              beforeSummary: {
                name: existing.name,
                basePricePaise: existing.basePricePaise,
                isActive: existing.isActive,
              },
              afterSummary: {
                name: row?.name,
                basePricePaise: row?.basePricePaise,
                isActive: row?.isActive,
              },
            },
            tx,
          );

          return (await hydrateCourses(tx, [row!]))[0]!;
        });

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
