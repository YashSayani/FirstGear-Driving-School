import { Router, type RequestHandler } from 'express';
import { and, desc, eq, gte, inArray, lt, lte } from 'drizzle-orm';
import {
  buildCsvDocument,
  PERMISSIONS,
  reportDateRangeQuerySchema,
  reportExportQuerySchema,
  type DashboardOverviewDTO,
  type PermissionCode,
  type ReportExportType,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import {
  enquiries,
  enrolments,
  fuelRecords,
  installments,
  instructorLeaves,
  invoices,
  learners,
  lessons,
  maintenanceRecords,
  payments,
  refunds,
  rtoCases,
  testAppointments,
  trafficFines,
  vehicleIncidents,
  vehicles,
} from '../../db/schema/index.js';
import { parseQuery } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';

function todayIstBounds(): { todayIso: string; startUtc: Date; endUtc: Date } {
  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const startUtc = new Date(`${todayIso}T00:00:00+05:30`);
  const endUtc = new Date(`${todayIso}T23:59:59.999+05:30`);
  return { todayIso, startUtc, endUtc };
}

function parseIstRangeBounds(
  dateFrom?: string,
  dateTo?: string,
): { fromUtc: Date | null; toUtc: Date | null } {
  return {
    fromUtc: dateFrom ? new Date(`${dateFrom}T00:00:00+05:30`) : null,
    toUtc: dateTo ? new Date(`${dateTo}T23:59:59.999+05:30`) : null,
  };
}

export function createReportsRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  // Live operational, financial (billed vs collected vs outstanding), fleet & RTO overview
  router.get(
    '/reports/overview',
    requireAuth,
    requirePermission(PERMISSIONS.REPORT_VIEW),
    async (req, res, next) => {
      try {
        const query = parseQuery(reportDateRangeQuerySchema, req);
        const branchIds = req.auth!.branchIds;
        const { todayIso, startUtc, endUtc } = todayIstBounds();
        const { fromUtc, toUtc } = parseIstRangeBounds(query.dateFrom, query.dateTo);

        if (branchIds.length === 0) {
          res.status(200).json({
            data: {
              generatedAt: new Date().toISOString(),
              timezone: 'Asia/Kolkata',
              operations: {
                lessonsToday: 0,
                upcomingLessons: 0,
                completedLessonsToday: 0,
                activeLeavesToday: 0,
                unavailableVehicles: 0,
                totalVehicles: 0,
                pendingEnquiries: 0,
                totalEnquiries: 0,
                convertedEnquiries: 0,
                enquiryConversionRatePct: null,
                activeLearners: 0,
                activeEnrolments: 0,
              },
              finance: {
                billedPaise: 0,
                grossCollectedPaise: 0,
                refundedPaise: 0,
                netCollectedPaise: 0,
                outstandingPaise: 0,
                overdueInstallmentsCount: 0,
                invoiceCount: 0,
                paymentCount: 0,
              },
              fleet: {
                maintenancePaise: 0,
                fuelPaise: 0,
                finesPaise: 0,
                totalOperatingCostPaise: 0,
                openIncidentsCount: 0,
              },
              rto: {
                totalCases: 0,
                testsPassed: 0,
                testsFailed: 0,
                testsScheduled: 0,
                firstAttemptTotal: 0,
                firstAttemptPassed: 0,
                firstAttemptPassRatePct: null,
              },
            } satisfies DashboardOverviewDTO,
          });
          return;
        }

        const now = new Date();
        const [
          lessonRowsToday,
          upcomingLessonRows,
          leaveRowsToday,
          vehicleRows,
          enquiryRows,
          learnerRows,
          enrolmentRows,
          invoiceRows,
          paymentRows,
          refundRows,
          instRows,
          maintRows,
          fuelRows,
          fineRows,
          incidentRows,
          rtoCaseRows,
          apptRows,
        ] = await Promise.all([
          db
            .select({ status: lessons.status })
            .from(lessons)
            .where(
              and(
                inArray(lessons.branchId, branchIds),
                gte(lessons.startsAt, startUtc),
                lte(lessons.startsAt, endUtc),
              ),
            ),
          db
            .select({ id: lessons.id })
            .from(lessons)
            .where(
              and(
                inArray(lessons.branchId, branchIds),
                gte(lessons.startsAt, now),
                inArray(lessons.status, ['SCHEDULED', 'CONFIRMED']),
              ),
            ),
          db
            .select({ id: instructorLeaves.id })
            .from(instructorLeaves)
            .where(
              and(
                inArray(instructorLeaves.branchId, branchIds),
                eq(instructorLeaves.status, 'ACTIVE'),
                lte(instructorLeaves.startsAt, endUtc),
                gte(instructorLeaves.endsAt, startUtc),
              ),
            ),
          db
            .select({ status: vehicles.status })
            .from(vehicles)
            .where(inArray(vehicles.branchId, branchIds)),
          db
            .select({ status: enquiries.status })
            .from(enquiries)
            .where(
              and(
                inArray(enquiries.branchId, branchIds),
                ...(fromUtc ? [gte(enquiries.createdAt, fromUtc)] : []),
                ...(toUtc ? [lte(enquiries.createdAt, toUtc)] : []),
              ),
            ),
          db
            .select({ isActive: learners.isActive })
            .from(learners)
            .where(
              and(
                inArray(learners.branchId, branchIds),
                ...(fromUtc ? [gte(learners.createdAt, fromUtc)] : []),
                ...(toUtc ? [lte(learners.createdAt, toUtc)] : []),
              ),
            ),
          db
            .select({ status: enrolments.status })
            .from(enrolments)
            .where(
              and(
                inArray(enrolments.branchId, branchIds),
                ...(fromUtc ? [gte(enrolments.createdAt, fromUtc)] : []),
                ...(toUtc ? [lte(enrolments.createdAt, toUtc)] : []),
              ),
            ),
          db
            .select({ id: invoices.id, totalPaise: invoices.totalPaise })
            .from(invoices)
            .where(
              and(
                inArray(invoices.branchId, branchIds),
                ...(fromUtc ? [gte(invoices.createdAt, fromUtc)] : []),
                ...(toUtc ? [lte(invoices.createdAt, toUtc)] : []),
              ),
            ),
          db
            .select({ invoiceId: payments.invoiceId, amountPaise: payments.amountPaise })
            .from(payments)
            .where(
              and(
                inArray(payments.branchId, branchIds),
                ...(fromUtc ? [gte(payments.paidAt, fromUtc)] : []),
                ...(toUtc ? [lte(payments.paidAt, toUtc)] : []),
              ),
            ),
          db
            .select({ amountPaise: refunds.amountPaise })
            .from(refunds)
            .where(
              and(
                inArray(refunds.branchId, branchIds),
                ...(fromUtc ? [gte(refunds.createdAt, fromUtc)] : []),
                ...(toUtc ? [lte(refunds.createdAt, toUtc)] : []),
              ),
            ),
          db
            .select({
              invoiceId: installments.invoiceId,
              amountPaise: installments.amountPaise,
              sequenceNo: installments.sequenceNo,
              currentDueDate: installments.currentDueDate,
            })
            .from(installments)
            .where(
              and(
                inArray(installments.branchId, branchIds),
                lt(installments.currentDueDate, todayIso),
              ),
            ),
          db
            .select({ costPaise: maintenanceRecords.costPaise })
            .from(maintenanceRecords)
            .where(inArray(maintenanceRecords.branchId, branchIds)),
          db
            .select({ costPaise: fuelRecords.costPaise })
            .from(fuelRecords)
            .where(inArray(fuelRecords.branchId, branchIds)),
          db
            .select({ amountPaise: trafficFines.amountPaise })
            .from(trafficFines)
            .where(inArray(trafficFines.branchId, branchIds)),
          db
            .select({ status: vehicleIncidents.status })
            .from(vehicleIncidents)
            .where(inArray(vehicleIncidents.branchId, branchIds)),
          db
            .select({ id: rtoCases.id })
            .from(rtoCases)
            .where(inArray(rtoCases.branchId, branchIds)),
          db
            .select({ result: testAppointments.result, attemptNumber: testAppointments.attemptNumber })
            .from(testAppointments)
            .where(inArray(testAppointments.branchId, branchIds)),
        ]);

        const billedPaise = invoiceRows.reduce((s, r) => s + r.totalPaise, 0);
        const grossCollectedPaise = paymentRows.reduce((s, r) => s + r.amountPaise, 0);
        const refundedPaise = refundRows.reduce((s, r) => s + r.amountPaise, 0);
        const netCollectedPaise = grossCollectedPaise - refundedPaise;

        // Rough overdue count: installments due before today where invoice paid < invoice total
        const paidByInvoice = new Map<string, number>();
        for (const p of paymentRows) {
          paidByInvoice.set(p.invoiceId, (paidByInvoice.get(p.invoiceId) ?? 0) + p.amountPaise);
        }
        const totalByInvoice = new Map<string, number>();
        for (const i of invoiceRows) totalByInvoice.set(i.id, i.totalPaise);
        const overdueInstallmentsCount = instRows.filter((inst) => {
          const paid = paidByInvoice.get(inst.invoiceId) ?? 0;
          const total = totalByInvoice.get(inst.invoiceId) ?? 0;
          return paid < total;
        }).length;

        const pendingStatuses = new Set(['NEW', 'CONTACTED', 'TRIAL_REQUESTED', 'TRIAL_SCHEDULED']);
        const totalEnquiries = enquiryRows.length;
        const convertedEnquiries = enquiryRows.filter((e) => e.status === 'CONVERTED').length;

        const firstAttemptFinished = apptRows.filter(
          (a) => a.attemptNumber === 1 && (a.result === 'PASSED' || a.result === 'FAILED'),
        );
        const firstAttemptPassed = firstAttemptFinished.filter((a) => a.result === 'PASSED').length;

        const maintenancePaise = maintRows.reduce((s, r) => s + r.costPaise, 0);
        const fuelPaise = fuelRows.reduce((s, r) => s + r.costPaise, 0);
        const finesPaise = fineRows.reduce((s, r) => s + r.amountPaise, 0);

        const data: DashboardOverviewDTO = {
          generatedAt: new Date().toISOString(),
          timezone: 'Asia/Kolkata',
          operations: {
            lessonsToday: lessonRowsToday.length,
            upcomingLessons: upcomingLessonRows.length,
            completedLessonsToday: lessonRowsToday.filter((l) => l.status === 'COMPLETED').length,
            activeLeavesToday: leaveRowsToday.length,
            unavailableVehicles: vehicleRows.filter((v) =>
              ['BREAKDOWN', 'MAINTENANCE', 'INACTIVE'].includes(v.status),
            ).length,
            totalVehicles: vehicleRows.length,
            pendingEnquiries: enquiryRows.filter((e) => pendingStatuses.has(e.status)).length,
            totalEnquiries,
            convertedEnquiries,
            enquiryConversionRatePct:
              totalEnquiries > 0 ? Math.round((convertedEnquiries / totalEnquiries) * 100) : null,
            activeLearners: learnerRows.filter((l) => l.isActive).length,
            activeEnrolments: enrolmentRows.filter((e) => e.status === 'ACTIVE').length,
          },
          finance: {
            billedPaise,
            grossCollectedPaise,
            refundedPaise,
            netCollectedPaise,
            outstandingPaise: Math.max(0, billedPaise - netCollectedPaise),
            overdueInstallmentsCount,
            invoiceCount: invoiceRows.length,
            paymentCount: paymentRows.length,
          },
          fleet: {
            maintenancePaise,
            fuelPaise,
            finesPaise,
            totalOperatingCostPaise: maintenancePaise + fuelPaise + finesPaise,
            openIncidentsCount: incidentRows.filter((i) => i.status === 'OPEN').length,
          },
          rto: {
            totalCases: rtoCaseRows.length,
            testsPassed: apptRows.filter((a) => a.result === 'PASSED').length,
            testsFailed: apptRows.filter((a) => a.result === 'FAILED').length,
            testsScheduled: apptRows.filter((a) => a.result === 'SCHEDULED').length,
            firstAttemptTotal: firstAttemptFinished.length,
            firstAttemptPassed,
            firstAttemptPassRatePct:
              firstAttemptFinished.length > 0
                ? Math.round((firstAttemptPassed / firstAttemptFinished.length) * 100)
                : null,
          },
        };

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  // Formula-injection-safe CSV export (Admin only via REPORT_EXPORT + audited!)
  router.get(
    '/reports/export',
    requireAuth,
    requirePermission(PERMISSIONS.REPORT_EXPORT),
    async (req, res, next) => {
      try {
        const query = parseQuery(reportExportQuerySchema, req);
        const branchIds = req.auth!.branchIds;
        const type: ReportExportType = query.type;
        const { fromUtc, toUtc } = parseIstRangeBounds(query.dateFrom, query.dateTo);

        let headers: string[] = [];
        let rows: Array<Array<unknown>> = [];

        if (branchIds.length > 0) {
          if (type === 'learners') {
            headers = ['Learner Code', 'Full Name', 'Phone', 'Email', 'Active', 'Created At'];
            const data = await db
              .select()
              .from(learners)
              .where(inArray(learners.branchId, branchIds))
              .orderBy(desc(learners.createdAt));
            rows = data.map((r) => [
              r.learnerCode,
              r.fullName,
              r.phone,
              r.email ?? '',
              r.isActive ? 'Yes' : 'No',
              r.createdAt.toISOString(),
            ]);
          } else if (type === 'enquiries') {
            headers = ['Full Name', 'Phone', 'Source', 'Status', 'Follow-Up Date', 'Created At'];
            const data = await db
              .select()
              .from(enquiries)
              .where(inArray(enquiries.branchId, branchIds))
              .orderBy(desc(enquiries.createdAt));
            rows = data.map((r) => [
              r.fullName,
              r.phone,
              r.source,
              r.status,
              r.followUpDate ?? '',
              r.createdAt.toISOString(),
            ]);
          } else if (type === 'payments') {
            headers = ['Receipt Number', 'Method', 'Amount (INR)', 'Reference', 'Paid At'];
            const data = await db
              .select()
              .from(payments)
              .where(
                and(
                  inArray(payments.branchId, branchIds),
                  ...(fromUtc ? [gte(payments.paidAt, fromUtc)] : []),
                  ...(toUtc ? [lte(payments.paidAt, toUtc)] : []),
                ),
              )
              .orderBy(desc(payments.paidAt));
            rows = data.map((r) => [
              r.receiptNumber,
              r.method,
              (r.amountPaise / 100).toFixed(2),
              r.referenceNumber ?? '',
              r.paidAt.toISOString(),
            ]);
          } else if (type === 'fleet_expenses') {
            headers = ['Category', 'Date', 'Amount (INR)', 'Description'];
            const [m, f, tf] = await Promise.all([
              db
                .select()
                .from(maintenanceRecords)
                .where(inArray(maintenanceRecords.branchId, branchIds)),
              db.select().from(fuelRecords).where(inArray(fuelRecords.branchId, branchIds)),
              db.select().from(trafficFines).where(inArray(trafficFines.branchId, branchIds)),
            ]);
            rows = [
              ...m.map((r) => [
                `MAINTENANCE:${r.maintenanceType}`,
                r.serviceDate,
                (r.costPaise / 100).toFixed(2),
                r.description,
              ]),
              ...f.map((r) => [
                'FUEL',
                r.fueledDate,
                (r.costPaise / 100).toFixed(2),
                `${(r.litersMl / 1000).toFixed(2)} L`,
              ]),
              ...tf.map((r) => [
                `FINE:${r.attributionStatus}`,
                r.fineDate,
                (r.amountPaise / 100).toFixed(2),
                r.challanNumber ?? 'Traffic fine',
              ]),
            ];
          } else if (type === 'rto_outcomes') {
            headers = ['Attempt', 'Date', 'Result', 'Feedback Requested'];
            const data = await db
              .select()
              .from(testAppointments)
              .where(inArray(testAppointments.branchId, branchIds))
              .orderBy(desc(testAppointments.appointmentDate));
            rows = data.map((r) => [
              r.attemptNumber,
              r.appointmentDate,
              r.result,
              r.feedbackRequested ? 'Yes' : 'No',
            ]);
          } else if (type === 'lessons') {
            headers = ['Starts At', 'Ends At', 'Status', 'Type', 'Session Consumed'];
            const data = await db
              .select()
              .from(lessons)
              .where(
                and(
                  inArray(lessons.branchId, branchIds),
                  ...(fromUtc ? [gte(lessons.startsAt, fromUtc)] : []),
                  ...(toUtc ? [lte(lessons.startsAt, toUtc)] : []),
                ),
              )
              .orderBy(desc(lessons.startsAt));
            rows = data.map((r) => [
              r.startsAt.toISOString(),
              r.endsAt.toISOString(),
              r.status,
              r.entitlementType,
              r.sessionConsumed ? 'Yes' : 'No',
            ]);
          }
        }

        await auditService.record({
          branchId: req.auth!.branchIds[0] ?? null,
          actorUserId: req.auth!.userId,
          action: 'report.exported',
          targetType: 'report',
          targetId: type,
          outcome: 'SUCCESS',
          requestId: req.requestId,
          afterSummary: { format: 'CSV', rowCount: rows.length },
        });

        const csv = buildCsvDocument(headers, rows);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="firstgear-${type}.csv"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.status(200).send(csv);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
