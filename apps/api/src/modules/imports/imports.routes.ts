import { Router, type RequestHandler } from 'express';
import { and, eq } from 'drizzle-orm';
import {
  ERROR_CODES,
  openingBalanceImportSchema,
  PERMISSIONS,
  type OpeningBalanceImportResultDTO,
  type PermissionCode,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import {
  courses,
  enrolments,
  entitlementLedger,
  invoiceLineItems,
  invoices,
  learners,
  payments,
} from '../../db/schema/index.js';
import { AppError } from '../../lib/errors.js';
import { parseBody } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';

/**
 * Opening-balance data migration endpoint with dry-run, row validation, and atomic rollback (NFR-04).
 */
export function createImportsRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  router.post(
    '/admin/import-opening-balances',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.SETTINGS_MANAGE),
    async (req, res, next) => {
      try {
        const branchId = req.auth!.branchIds[0];
        if (!branchId) {
          throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No active branch assigned.');
        }
        const input = parseBody(openingBalanceImportSchema, req);

        const result = await db.transaction(async (tx) => {
          const courseRows = await tx
            .select()
            .from(courses)
            .where(and(eq(courses.branchId, branchId), eq(courses.isActive, true)));
          const courseByCode = new Map(courseRows.map((c) => [c.code.toUpperCase(), c]));

          const existingLearners = await tx
            .select({ learnerCode: learners.learnerCode })
            .from(learners)
            .where(eq(learners.branchId, branchId));
          const existingCodes = new Set(existingLearners.map((l) => l.learnerCode.toUpperCase()));
          const seenPayloadCodes = new Set<string>();

          const errors: OpeningBalanceImportResultDTO['errors'] = [];
          let sessionsToGrant = 0;
          let billedPaise = 0;
          let paidPaise = 0;

          input.rows.forEach((row, idx) => {
            const normCode = row.learnerCode.toUpperCase();
            if (seenPayloadCodes.has(normCode)) {
              errors.push({
                rowIndex: idx,
                learnerCode: row.learnerCode,
                message: 'Duplicate learnerCode within import payload.',
              });
              return;
            }
            seenPayloadCodes.add(normCode);

            if (existingCodes.has(normCode)) {
              errors.push({
                rowIndex: idx,
                learnerCode: row.learnerCode,
                message: 'Learner code already exists in this branch.',
              });
              return;
            }

            if (!courseByCode.has(row.courseCode.toUpperCase())) {
              errors.push({
                rowIndex: idx,
                learnerCode: row.learnerCode,
                message: `Unknown or inactive course code "${row.courseCode}".`,
              });
              return;
            }

            sessionsToGrant += row.openingRemainingSessions;
            billedPaise += row.openingBilledPaise;
            paidPaise += row.openingPaidPaise;
          });

          const totals = {
            sessionsToGrant,
            billedPaise,
            paidPaise,
            outstandingPaise: Math.max(0, billedPaise - paidPaise),
          };

          if (input.dryRun || errors.length > 0) {
            return {
              dryRun: input.dryRun,
              committed: false,
              totalRows: input.rows.length,
              validRows: input.rows.length - errors.length,
              errors,
              totals,
            } satisfies OpeningBalanceImportResultDTO;
          }

          // Commit all rows atomically inside the same transaction
          for (const row of input.rows) {
            const course = courseByCode.get(row.courseCode.toUpperCase())!;
            const [learner] = await tx
              .insert(learners)
              .values({
                branchId,
                learnerCode: row.learnerCode,
                fullName: row.fullName,
                phone: row.phone,
                isActive: true,
              })
              .returning();

            const [enr] = await tx
              .insert(enrolments)
              .values({
                branchId,
                learnerId: learner!.id,
                courseId: course.id,
                courseCodeSnapshot: course.code,
                courseNameSnapshot: course.name,
                vehicleCategorySnapshot: course.vehicleCategory,
                agreedPricePaise: row.openingBilledPaise,
                lessonDurationMinutesSnapshot: course.lessonDurationMinutes,
                status: 'ACTIVE',
                createdByUserId: req.auth!.userId,
              })
              .returning();

            if (row.openingRemainingSessions > 0) {
              await tx.insert(entitlementLedger).values({
                branchId,
                enrolmentId: enr!.id,
                entitlementType: 'PRACTICAL',
                delta: row.openingRemainingSessions,
                reason: 'OPENING_BALANCE_IMPORT',
                referenceType: 'enrolment',
                referenceId: enr!.id,
                idempotencyKey: `import:${enr!.id}:opening`,
                actorUserId: req.auth!.userId,
              });
            }

            if (row.openingBilledPaise > 0) {
              const invNo = `FG-OB-${row.learnerCode.toUpperCase().replace(/[^A-Z0-9-]/g, '')}`;
              const [inv] = await tx
                .insert(invoices)
                .values({
                  branchId,
                  invoiceNumber: invNo,
                  learnerId: learner!.id,
                  enrolmentId: enr!.id,
                  currency: 'INR',
                  subtotalPaise: row.openingBilledPaise,
                  taxPaise: 0,
                  totalPaise: row.openingBilledPaise,
                  notes: 'Opening balance migration import',
                  createdByUserId: req.auth!.userId,
                })
                .returning();

              await tx.insert(invoiceLineItems).values({
                invoiceId: inv!.id,
                lineType: 'SCHOOL_CHARGE',
                description: `Opening balance — ${course.name}`,
                amountPaise: row.openingBilledPaise,
                taxRateBps: 0,
                taxPaise: 0,
                lineTotalPaise: row.openingBilledPaise,
                createdByUserId: req.auth!.userId,
              });

              if (row.openingPaidPaise > 0) {
                await tx.insert(payments).values({
                  branchId,
                  invoiceId: inv!.id,
                  learnerId: learner!.id,
                  receiptNumber: `FG-OBR-${row.learnerCode.toUpperCase().replace(/[^A-Z0-9-]/g, '')}`,
                  amountPaise: row.openingPaidPaise,
                  currency: 'INR',
                  method: 'OTHER',
                  referenceNumber: 'OPENING-BALANCE',
                  idempotencyKey: `import-pay:${inv!.id}:opening`,
                  notes: 'Historical paid amount imported during migration',
                  recordedByUserId: req.auth!.userId,
                });
              }
            }
          }

          await auditService.record(
            {
              branchId,
              actorUserId: req.auth!.userId,
              action: 'admin.opening_balances_imported',
              targetType: 'branch',
              targetId: branchId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                rowCount: input.rows.length,
                ...totals,
              },
            },
            tx,
          );

          return {
            dryRun: false,
            committed: true,
            totalRows: input.rows.length,
            validRows: input.rows.length,
            errors: [],
            totals,
          } satisfies OpeningBalanceImportResultDTO;
        });

        res.status(result.errors.length > 0 && !result.dryRun ? 400 : 200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  // Reject unauthorized route misuse
  return router;
}
