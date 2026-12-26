import { Router, type RequestHandler } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  createEnrolmentSchema,
  createLearnerSchema,
  ERROR_CODES,
  listLearnersQuerySchema,
  PERMISSIONS,
  ROLES,
  updateLearnerSchema,
  uuidSchema,
  type EnquiryDTO,
  type EnquirySource,
  type EnquiryStatus,
  type LearnerDetailDTO,
  type PermissionCode,
  type VehicleCategory,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import {
  courses,
  enquiries,
  enrolments,
  guardianLinks,
  learners,
  roles,
  userBranchMemberships,
  userRoles,
  users,
} from '../../db/schema/index.js';
import { conflictError, notFoundError } from '../../lib/errors.js';
import { hashPassword } from '../../lib/security.js';
import { parseBody, parseParam, parseQuery } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { assertLearnerAccessible, resolveAccessibleLearnerIds } from '../auth/scope.js';
import {
  assertLearnerInScope,
  createEnrolmentWithLedgerSnapshot,
  generateLearnerCode,
  listLearnersScoped,
  loadEnrolmentsWithBalances,
  loadLearnerDocuments,
  mapLearnerRow,
} from './learners.helpers.js';

export function createLearnersRouter(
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
    requirePermission(PERMISSIONS.LEARNER_READ),
    async (req, res, next) => {
      try {
        const query = parseQuery(listLearnersQuerySchema, req);
        const allowedLearnerIds = await resolveAccessibleLearnerIds(db, req.auth!);
        const { rows, total } = await listLearnersScoped(
          db,
          req.auth!.branchIds,
          query,
          allowedLearnerIds,
        );
        res.status(200).json({
          data: rows,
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

  router.get(
    '/:learnerId',
    requireAuth,
    requirePermission(PERMISSIONS.LEARNER_READ),
    async (req, res, next) => {
      try {
        const learnerId = parseParam(uuidSchema, req.params.learnerId, 'learnerId');
        await assertLearnerAccessible(db, req.auth!, learnerId);
        const learner = await assertLearnerInScope(db, learnerId, req.auth!.branchIds);

        const [enrolmentList, documentList, enquiryRows] = await Promise.all([
          loadEnrolmentsWithBalances(db, learnerId, req.auth!.branchIds),
          loadLearnerDocuments(db, learnerId, req.auth!.branchIds),
          db
            .select({
              id: enquiries.id,
              branchId: enquiries.branchId,
              fullName: enquiries.fullName,
              phone: enquiries.phone,
              preferredContactMethod: enquiries.preferredContactMethod,
              source: enquiries.source,
              interestedCourseId: enquiries.interestedCourseId,
              interestedCourseName: courses.name,
              vehicleCategory: enquiries.vehicleCategory,
              preferredSchedule: enquiries.preferredSchedule,
              pickupRequired: enquiries.pickupRequired,
              notes: enquiries.notes,
              status: enquiries.status,
              assignedStaffUserId: enquiries.assignedStaffUserId,
              assignedStaffName: users.fullName,
              followUpDate: enquiries.followUpDate,
              convertedLearnerId: enquiries.convertedLearnerId,
              createdAt: enquiries.createdAt,
              updatedAt: enquiries.updatedAt,
            })
            .from(enquiries)
            .leftJoin(courses, eq(enquiries.interestedCourseId, courses.id))
            .leftJoin(users, eq(enquiries.assignedStaffUserId, users.id))
            .where(
              and(
                eq(enquiries.convertedLearnerId, learnerId),
                inArray(enquiries.branchId, req.auth!.branchIds),
              ),
            )
            .orderBy(desc(enquiries.createdAt)),
        ]);

        const detail: LearnerDetailDTO = {
          ...mapLearnerRow(learner),
          enrolments: enrolmentList,
          documents: documentList,
          enquiries: enquiryRows.map(
            (r): EnquiryDTO => ({
              id: r.id,
              branchId: r.branchId,
              fullName: r.fullName,
              phone: r.phone,
              preferredContactMethod: r.preferredContactMethod,
              source: r.source as EnquirySource,
              interestedCourseId: r.interestedCourseId,
              interestedCourseName: r.interestedCourseName ?? null,
              vehicleCategory: (r.vehicleCategory as VehicleCategory | null) ?? null,
              preferredSchedule: r.preferredSchedule,
              pickupRequired: r.pickupRequired,
              notes: r.notes,
              status: r.status as EnquiryStatus,
              assignedStaffUserId: r.assignedStaffUserId,
              assignedStaffName: r.assignedStaffName ?? null,
              followUpDate: r.followUpDate,
              convertedLearnerId: r.convertedLearnerId,
              createdAt: r.createdAt.toISOString(),
              updatedAt: r.updatedAt.toISOString(),
            }),
          ),
        };

        res.status(200).json({ data: detail });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.LEARNER_CREATE),
    async (req, res, next) => {
      try {
        const input = parseBody(createLearnerSchema, req);
        const branchId = req.auth!.branchIds[0];
        if (!branchId) throw notFoundError('No active branch assigned.');

        const created = await db.transaction(async (tx) => {
          let portalUserId: string | null = null;
          let guardianUserId: string | null = null;

          // Provision optional Learner login with server-enforced LEARNER role & forced password change
          if (input.portalAccount) {
            const [existingUser] = await tx
              .select({ id: users.id })
              .from(users)
              .where(eq(users.email, input.portalAccount.email))
              .limit(1);
            if (existingUser) {
              throw conflictError(
                ERROR_CODES.DUPLICATE_RESOURCE,
                'A user account with this learner login email already exists.',
              );
            }
            const [learnerRole] = await tx
              .select({ id: roles.id })
              .from(roles)
              .where(eq(roles.code, ROLES.LEARNER))
              .limit(1);
            if (!learnerRole) {
              throw new Error('LEARNER role is not configured in the database.');
            }
            const passwordHash = await hashPassword(input.portalAccount.password);
            const [portalUser] = await tx
              .insert(users)
              .values({
                email: input.portalAccount.email,
                fullName: input.fullName,
                phone: input.phone,
                passwordHash,
                mustChangePassword: true,
                isActive: true,
              })
              .returning({ id: users.id });
            if (!portalUser) throw new Error('Failed to create learner login account.');
            portalUserId = portalUser.id;

            await tx.insert(userRoles).values({
              userId: portalUser.id,
              roleId: learnerRole.id,
              assignedByUserId: req.auth!.userId,
            });
            await tx.insert(userBranchMemberships).values({
              userId: portalUser.id,
              branchId,
              isDefault: true,
            });
          }

          // Provision optional Parent/Guardian login with server-enforced PARENT role & forced password change
          if (input.guardianAccount) {
            const [existingGuardian] = await tx
              .select({ id: users.id })
              .from(users)
              .where(eq(users.email, input.guardianAccount.email))
              .limit(1);
            if (existingGuardian) {
              throw conflictError(
                ERROR_CODES.DUPLICATE_RESOURCE,
                'A user account with this parent / guardian login email already exists.',
              );
            }
            const [parentRole] = await tx
              .select({ id: roles.id })
              .from(roles)
              .where(eq(roles.code, ROLES.PARENT))
              .limit(1);
            if (!parentRole) {
              throw new Error('PARENT role is not configured in the database.');
            }
            const guardianPasswordHash = await hashPassword(input.guardianAccount.password);
            const [guardianUser] = await tx
              .insert(users)
              .values({
                email: input.guardianAccount.email,
                fullName: input.guardianAccount.fullName,
                phone: input.guardianAccount.phone ?? null,
                passwordHash: guardianPasswordHash,
                mustChangePassword: true,
                isActive: true,
              })
              .returning({ id: users.id });
            if (!guardianUser) throw new Error('Failed to create parent / guardian login account.');
            guardianUserId = guardianUser.id;

            await tx.insert(userRoles).values({
              userId: guardianUser.id,
              roleId: parentRole.id,
              assignedByUserId: req.auth!.userId,
            });
            await tx.insert(userBranchMemberships).values({
              userId: guardianUser.id,
              branchId,
              isDefault: true,
            });
          }

          const [row] = await tx
            .insert(learners)
            .values({
              branchId,
              userId: portalUserId,
              learnerCode: generateLearnerCode(),
              fullName: input.fullName,
              phone: input.phone,
              email: input.email ?? input.portalAccount?.email ?? null,
              dateOfBirth: input.dateOfBirth ?? null,
              address: input.address ?? null,
              emergencyContactName: input.emergencyContactName ?? null,
              emergencyContactPhone: input.emergencyContactPhone ?? null,
              pickupRequired: input.pickupRequired,
              pickupAddress: input.pickupAddress ?? null,
              pickupNotes: input.pickupNotes ?? null,
              isActive: true,
            })
            .returning();
          if (!row) throw new Error('Failed to create learner.');

          if (guardianUserId && input.guardianAccount) {
            await tx.insert(guardianLinks).values({
              branchId,
              learnerId: row.id,
              guardianUserId,
              relationship: input.guardianAccount.relationship,
              canViewSchedule: true,
              canViewProgress: true,
              canViewPayments: input.guardianAccount.canViewPayments,
              consentNotes: input.guardianAccount.consentNotes,
              createdByUserId: req.auth!.userId,
            });

            await auditService.record(
              {
                branchId,
                actorUserId: req.auth!.userId,
                action: 'guardian.link_created',
                targetType: 'guardian_link',
                targetId: row.id,
                outcome: 'SUCCESS',
                requestId: req.requestId,
                afterSummary: {
                  learnerId: row.id,
                  guardianUserId,
                  relationship: input.guardianAccount.relationship,
                  canViewPayments: input.guardianAccount.canViewPayments,
                },
              },
              tx,
            );
          }

          await auditService.record(
            {
              branchId,
              actorUserId: req.auth!.userId,
              action: 'learner.created',
              targetType: 'learner',
              targetId: row.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                learnerCode: row.learnerCode,
                portalAccountCreated: Boolean(portalUserId),
                guardianAccountCreated: Boolean(guardianUserId),
              },
            },
            tx,
          );
          return {
            learner: mapLearnerRow(row, 0),
            portalAccountCreated: Boolean(portalUserId),
            guardianAccountCreated: Boolean(guardianUserId),
          };
        });

        res.status(201).json({
          data: created.learner,
          portalAccountCreated: created.portalAccountCreated,
          guardianAccountCreated: created.guardianAccountCreated,
        });
      } catch (err) {
        const pgCode =
          typeof err === 'object' && err !== null
            ? ((err as { code?: string; cause?: { code?: string } }).code ??
              (err as { cause?: { code?: string } }).cause?.code)
            : undefined;
        if (pgCode === '23505') {
          next(
            conflictError(
              ERROR_CODES.DUPLICATE_RESOURCE,
              'A user account with that login email already exists.',
            ),
          );
          return;
        }
        next(err);
      }
    },
  );

  router.patch(
    '/:learnerId',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.LEARNER_UPDATE),
    async (req, res, next) => {
      try {
        const learnerId = parseParam(uuidSchema, req.params.learnerId, 'learnerId');
        const input = parseBody(updateLearnerSchema, req);
        const existing = await assertLearnerInScope(db, learnerId, req.auth!.branchIds);

        const updated = await db.transaction(async (tx) => {
          const [row] = await tx
            .update(learners)
            .set({
              ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
              ...(input.phone !== undefined ? { phone: input.phone } : {}),
              ...(input.email !== undefined ? { email: input.email } : {}),
              ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
              ...(input.address !== undefined ? { address: input.address } : {}),
              ...(input.emergencyContactName !== undefined
                ? { emergencyContactName: input.emergencyContactName }
                : {}),
              ...(input.emergencyContactPhone !== undefined
                ? { emergencyContactPhone: input.emergencyContactPhone }
                : {}),
              ...(input.pickupRequired !== undefined
                ? { pickupRequired: input.pickupRequired }
                : {}),
              ...(input.pickupAddress !== undefined ? { pickupAddress: input.pickupAddress } : {}),
              ...(input.pickupNotes !== undefined ? { pickupNotes: input.pickupNotes } : {}),
              updatedAt: new Date(),
            })
            .where(eq(learners.id, learnerId))
            .returning();

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: 'learner.updated',
              targetType: 'learner',
              targetId: learnerId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
            },
            tx,
          );
          return mapLearnerRow(row!);
        });

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  // Enrol learner in a course (price & entitlements snapshotted server-side)
  router.post(
    '/:learnerId/enrolments',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ENROLMENT_CREATE),
    async (req, res, next) => {
      try {
        const learnerId = parseParam(uuidSchema, req.params.learnerId, 'learnerId');
        const input = parseBody(createEnrolmentSchema, req);
        const learner = await assertLearnerInScope(db, learnerId, req.auth!.branchIds);

        const created = await db.transaction(async (tx) => {
          const summary = await createEnrolmentWithLedgerSnapshot(tx, {
            branchId: learner.branchId,
            learnerId,
            courseId: input.courseId,
            actorUserId: req.auth!.userId,
          });

          await auditService.record(
            {
              branchId: learner.branchId,
              actorUserId: req.auth!.userId,
              action: 'enrolment.created',
              targetType: 'enrolment',
              targetId: summary.enrolmentId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                learnerId,
                courseId: input.courseId,
                agreedPricePaise: summary.agreedPricePaise,
              },
            },
            tx,
          );

          const all = await loadEnrolmentsWithBalances(tx, learnerId, req.auth!.branchIds);
          return all.find((e) => e.id === summary.enrolmentId)!;
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Record enrolment form acceptance (FR-LEARNER-05)
  router.post(
    '/:learnerId/enrolments/:enrolmentId/accept-form',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.ENROLMENT_CREATE),
    async (req, res, next) => {
      try {
        const learnerId = parseParam(uuidSchema, req.params.learnerId, 'learnerId');
        const enrolmentId = parseParam(uuidSchema, req.params.enrolmentId, 'enrolmentId');
        const learner = await assertLearnerInScope(db, learnerId, req.auth!.branchIds);

        const [enrolment] = await db
          .select()
          .from(enrolments)
          .where(
            and(
              eq(enrolments.id, enrolmentId),
              eq(enrolments.learnerId, learnerId),
              eq(enrolments.branchId, learner.branchId),
            ),
          )
          .limit(1);
        if (!enrolment) throw notFoundError('Enrolment not found.');
        if (enrolment.enrolmentFormAcceptedAt) {
          throw conflictError(
            'INVALID_STATE_TRANSITION',
            'Enrolment form acceptance has already been recorded.',
          );
        }

        const acceptedAt = new Date();
        await db.transaction(async (tx) => {
          await tx
            .update(enrolments)
            .set({
              enrolmentFormAcceptedAt: acceptedAt,
              enrolmentFormAcceptedByUserId: req.auth!.userId,
              updatedAt: acceptedAt,
            })
            .where(eq(enrolments.id, enrolmentId));

          await auditService.record(
            {
              branchId: learner.branchId,
              actorUserId: req.auth!.userId,
              action: 'enrolment.form_accepted',
              targetType: 'enrolment',
              targetId: enrolmentId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
            },
            tx,
          );
        });

        res.status(200).json({ data: { enrolmentId, acceptedAt: acceptedAt.toISOString() } });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
