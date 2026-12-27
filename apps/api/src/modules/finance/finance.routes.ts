import { randomInt } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  addManualLateFeeSchema,
  createInstallmentPlanSchema,
  createInvoiceSchema,
  createRefundSchema,
  ERROR_CODES,
  extendInstallmentDueDateSchema,
  listInvoicesQuerySchema,
  PERMISSIONS,
  recordOfflinePaymentSchema,
  ROLES,
  uuidSchema,
  type FinanceSummaryDTO,
  type InstallmentComputedState,
  type InvoiceLineType,
  type InvoiceSummaryDTO,
  type PaymentDTO,
  type PaymentMethod,
  type PaymentStatus,
  type PermissionCode,
} from '@firstgear/shared';
import type { DbClient, DbExecutor } from '../../db/index.js';
import {
  enrolments,
  installmentExtensions,
  installments,
  invoiceLineItems,
  invoices,
  learners,
  payments,
  refunds,
} from '../../db/schema/index.js';
import { AppError, conflictError, notFoundError } from '../../lib/errors.js';
import { parseBody, parseParam, parseQuery } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { resolveAccessibleLearnerIds } from '../auth/scope.js';

function todayIstIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function generateDocNumber(prefix: string): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${randomInt(100000, 999999)}`;
}

async function hydrateInvoices(
  executor: DbExecutor,
  invoiceRows: Array<{
    id: string;
    invoiceNumber: string;
    learnerId: string;
    learnerName: string;
    learnerCode: string;
    enrolmentId: string | null;
    totalPaise: number;
    taxPaise: number;
    createdAt: Date;
  }>,
): Promise<InvoiceSummaryDTO[]> {
  if (invoiceRows.length === 0) return [];
  const invoiceIds = invoiceRows.map((i) => i.id);
  const today = todayIstIso();

  const [lineRows, instRows, paymentRows] = await Promise.all([
    executor
      .select()
      .from(invoiceLineItems)
      .where(inArray(invoiceLineItems.invoiceId, invoiceIds))
      .orderBy(asc(invoiceLineItems.createdAt)),
    executor
      .select()
      .from(installments)
      .where(inArray(installments.invoiceId, invoiceIds))
      .orderBy(asc(installments.sequenceNo)),
    executor
      .select()
      .from(payments)
      .where(inArray(payments.invoiceId, invoiceIds))
      .orderBy(desc(payments.paidAt)),
  ]);

  const instIds = instRows.map((i) => i.id);
  const extRows =
    instIds.length > 0
      ? await executor
          .select()
          .from(installmentExtensions)
          .where(inArray(installmentExtensions.installmentId, instIds))
          .orderBy(desc(installmentExtensions.createdAt))
      : [];

  const paymentIds = paymentRows.map((p) => p.id);
  const refundRows =
    paymentIds.length > 0
      ? await executor
          .select()
          .from(refunds)
          .where(inArray(refunds.paymentId, paymentIds))
          .orderBy(desc(refunds.createdAt))
      : [];

  const linesByInv = new Map<string, typeof lineRows>();
  for (const l of lineRows) {
    const arr = linesByInv.get(l.invoiceId) ?? [];
    arr.push(l);
    linesByInv.set(l.invoiceId, arr);
  }
  const extsByInst = new Map<string, typeof extRows>();
  for (const e of extRows) {
    const arr = extsByInst.get(e.installmentId) ?? [];
    arr.push(e);
    extsByInst.set(e.installmentId, arr);
  }
  const refundsByPayment = new Map<string, typeof refundRows>();
  for (const r of refundRows) {
    const arr = refundsByPayment.get(r.paymentId) ?? [];
    arr.push(r);
    refundsByPayment.set(r.paymentId, arr);
  }
  const paymentsByInv = new Map<string, typeof paymentRows>();
  for (const p of paymentRows) {
    const arr = paymentsByInv.get(p.invoiceId) ?? [];
    arr.push(p);
    paymentsByInv.set(p.invoiceId, arr);
  }
  const instByInv = new Map<string, typeof instRows>();
  for (const i of instRows) {
    const arr = instByInv.get(i.invoiceId) ?? [];
    arr.push(i);
    instByInv.set(i.invoiceId, arr);
  }

  return invoiceRows.map((inv) => {
    const invLines = linesByInv.get(inv.id) ?? [];
    const schoolSubtotalPaise = invLines
      .filter((l) => l.lineType === 'SCHOOL_CHARGE')
      .reduce((s, l) => s + l.amountPaise, 0);
    const govtFeesPaise = invLines
      .filter((l) => l.lineType === 'GOVT_RTO_FEE')
      .reduce((s, l) => s + l.amountPaise, 0);
    const otherChargesPaise = invLines
      .filter((l) => l.lineType === 'OTHER_CHARGE')
      .reduce((s, l) => s + l.amountPaise, 0);
    const lateFeesPaise = invLines
      .filter((l) => l.lineType === 'MANUAL_LATE_FEE')
      .reduce((s, l) => s + l.amountPaise, 0);
    const hasConfiguredTax = invLines.some((l) => l.taxRateBps > 0);

    const invPayments: PaymentDTO[] = (paymentsByInv.get(inv.id) ?? []).map((p) => {
      const pRefunds = refundsByPayment.get(p.id) ?? [];
      const refundedPaise = pRefunds.reduce((s, r) => s + r.amountPaise, 0);
      const refundablePaise = Math.max(0, p.amountPaise - refundedPaise);
      const computedStatus: PaymentStatus =
        refundedPaise === 0
          ? 'PAID'
          : refundedPaise >= p.amountPaise
            ? 'REFUNDED'
            : 'PARTIALLY_REFUNDED';
      return {
        id: p.id,
        invoiceId: p.invoiceId,
        learnerId: p.learnerId,
        learnerName: inv.learnerName,
        amountPaise: p.amountPaise,
        method: p.method as PaymentMethod,
        referenceNumber: p.referenceNumber,
        receiptNumber: p.receiptNumber,
        refundedPaise,
        refundablePaise,
        computedStatus,
        notes: p.notes,
        paidAt: p.paidAt.toISOString(),
        refunds: pRefunds.map((r) => ({
          id: r.id,
          paymentId: r.paymentId,
          amountPaise: r.amountPaise,
          reason: r.reason,
          referenceNumber: r.referenceNumber,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    });

    const paidPaise = invPayments.reduce((s, p) => s + p.amountPaise, 0);
    const refundedPaise = invPayments.reduce((s, p) => s + p.refundedPaise, 0);
    const netCollectedPaise = paidPaise - refundedPaise;
    const outstandingPaise = Math.max(0, inv.totalPaise - netCollectedPaise);

    // Waterfall allocation of net collected funds across ordered installments to compute UPCOMING/PARTIAL/PAID/OVERDUE
    let remainingPool = netCollectedPaise;
    let overdueInstallmentsCount = 0;
    const invInstallments = (instByInv.get(inv.id) ?? []).map((inst) => {
      let state: InstallmentComputedState;
      if (remainingPool >= inst.amountPaise) {
        state = 'PAID';
        remainingPool -= inst.amountPaise;
      } else if (remainingPool > 0) {
        state = inst.currentDueDate < today ? 'OVERDUE' : 'PARTIAL';
        remainingPool = 0;
      } else {
        state = inst.currentDueDate < today ? 'OVERDUE' : 'UPCOMING';
      }
      if (state === 'OVERDUE') overdueInstallmentsCount += 1;

      return {
        id: inst.id,
        sequenceNo: inst.sequenceNo,
        amountPaise: inst.amountPaise,
        originalDueDate: inst.originalDueDate,
        currentDueDate: inst.currentDueDate,
        computedState: state,
        extensions: (extsByInst.get(inst.id) ?? []).map((e) => ({
          id: e.id,
          previousDueDate: e.previousDueDate,
          newDueDate: e.newDueDate,
          reason: e.reason,
          createdAt: e.createdAt.toISOString(),
        })),
      };
    });

    return {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      learnerId: inv.learnerId,
      learnerName: inv.learnerName,
      learnerCode: inv.learnerCode,
      enrolmentId: inv.enrolmentId,
      schoolSubtotalPaise,
      govtFeesPaise,
      otherChargesPaise,
      lateFeesPaise,
      taxPaise: inv.taxPaise,
      totalPaise: inv.totalPaise,
      paidPaise,
      refundedPaise,
      netCollectedPaise,
      outstandingPaise,
      overdueInstallmentsCount,
      gstPolicyStatus: hasConfiguredTax ? 'CONFIGURED' : 'POLICY_PENDING',
      lines: invLines.map((l) => ({
        id: l.id,
        lineType: l.lineType as InvoiceLineType,
        description: l.description,
        amountPaise: l.amountPaise,
        taxRateBps: l.taxRateBps,
        taxPaise: l.taxPaise,
        lineTotalPaise: l.lineTotalPaise,
      })),
      installments: invInstallments,
      payments: invPayments,
      createdAt: inv.createdAt.toISOString(),
    };
  });
}

export function createFinanceRouter(
  db: DbClient,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  // Branch-scoped financial summary distinguishing billed vs collected vs refunded vs outstanding (FR-REPORT-07)
  router.get(
    '/finance/summary',
    requireAuth,
    requirePermission(PERMISSIONS.PAYMENT_READ),
    async (req, res, next) => {
      try {
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({
            data: {
              billedPaise: 0,
              grossCollectedPaise: 0,
              refundedPaise: 0,
              netCollectedPaise: 0,
              outstandingPaise: 0,
              overdueInstallmentsCount: 0,
              overdueAmountPaise: 0,
              invoiceCount: 0,
              paymentCount: 0,
            } satisfies FinanceSummaryDTO,
          });
          return;
        }

        const allowedLearnerIds = await resolveAccessibleLearnerIds(db, req.auth!, {
          requireConsent: req.auth!.roles.includes(ROLES.PARENT) ? 'payments' : undefined,
        });
        if (allowedLearnerIds !== null && allowedLearnerIds.length === 0) {
          res.status(200).json({
            data: {
              billedPaise: 0,
              grossCollectedPaise: 0,
              refundedPaise: 0,
              netCollectedPaise: 0,
              outstandingPaise: 0,
              overdueInstallmentsCount: 0,
              overdueAmountPaise: 0,
              invoiceCount: 0,
              paymentCount: 0,
            } satisfies FinanceSummaryDTO,
          });
          return;
        }
        const sumConds = [inArray(invoices.branchId, branchIds)];
        if (allowedLearnerIds !== null) sumConds.push(inArray(invoices.learnerId, allowedLearnerIds));

        const invRows = await db
          .select({
            id: invoices.id,
            invoiceNumber: invoices.invoiceNumber,
            learnerId: invoices.learnerId,
            learnerName: learners.fullName,
            learnerCode: learners.learnerCode,
            enrolmentId: invoices.enrolmentId,
            totalPaise: invoices.totalPaise,
            taxPaise: invoices.taxPaise,
            createdAt: invoices.createdAt,
          })
          .from(invoices)
          .innerJoin(learners, eq(invoices.learnerId, learners.id))
          .where(and(...sumConds));

        const hydrated = await hydrateInvoices(db, invRows);
        let billedPaise = 0;
        let grossCollectedPaise = 0;
        let refundedPaise = 0;
        let overdueInstallmentsCount = 0;
        let overdueAmountPaise = 0;
        let paymentCount = 0;

        for (const inv of hydrated) {
          billedPaise += inv.totalPaise;
          grossCollectedPaise += inv.paidPaise;
          refundedPaise += inv.refundedPaise;
          paymentCount += inv.payments.length;
          for (const inst of inv.installments) {
            if (inst.computedState === 'OVERDUE') {
              overdueInstallmentsCount += 1;
              overdueAmountPaise += inst.amountPaise;
            }
          }
        }

        const netCollectedPaise = grossCollectedPaise - refundedPaise;
        const summary: FinanceSummaryDTO = {
          billedPaise,
          grossCollectedPaise,
          refundedPaise,
          netCollectedPaise,
          outstandingPaise: Math.max(0, billedPaise - netCollectedPaise),
          overdueInstallmentsCount,
          overdueAmountPaise,
          invoiceCount: hydrated.length,
          paymentCount,
        };

        res.status(200).json({ data: summary });
      } catch (err) {
        next(err);
      }
    },
  );

  // List invoices with lines, installments, payments & server-computed balances
  router.get(
    '/invoices',
    requireAuth,
    requirePermission(PERMISSIONS.PAYMENT_READ),
    async (req, res, next) => {
      try {
        const query = parseQuery(listInvoicesQuerySchema, req);
        const branchIds = req.auth!.branchIds;
        if (branchIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const allowedLearnerIds = await resolveAccessibleLearnerIds(db, req.auth!, {
          requireConsent: req.auth!.roles.includes(ROLES.PARENT) ? 'payments' : undefined,
        });
        if (allowedLearnerIds !== null && allowedLearnerIds.length === 0) {
          res.status(200).json({ data: [] });
          return;
        }
        const conditions = [inArray(invoices.branchId, branchIds)];
        if (allowedLearnerIds !== null) {
          conditions.push(inArray(invoices.learnerId, allowedLearnerIds));
        }
        if (query.learnerId) conditions.push(eq(invoices.learnerId, query.learnerId));

        const invRows = await db
          .select({
            id: invoices.id,
            invoiceNumber: invoices.invoiceNumber,
            learnerId: invoices.learnerId,
            learnerName: learners.fullName,
            learnerCode: learners.learnerCode,
            enrolmentId: invoices.enrolmentId,
            totalPaise: invoices.totalPaise,
            taxPaise: invoices.taxPaise,
            createdAt: invoices.createdAt,
          })
          .from(invoices)
          .innerJoin(learners, eq(invoices.learnerId, learners.id))
          .where(and(...conditions))
          .orderBy(desc(invoices.createdAt))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize);

        res.status(200).json({ data: await hydrateInvoices(db, invRows) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Create invoice (totals strictly calculated server-side in integer paise)
  router.post(
    '/invoices',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.PAYMENT_RECORD_OFFLINE),
    async (req, res, next) => {
      try {
        const input = parseBody(createInvoiceSchema, req);
        const [learner] = await db
          .select()
          .from(learners)
          .where(
            and(eq(learners.id, input.learnerId), inArray(learners.branchId, req.auth!.branchIds)),
          )
          .limit(1);
        if (!learner) throw notFoundError('Learner not found.');

        if (input.enrolmentId) {
          const [enr] = await db
            .select({ id: enrolments.id })
            .from(enrolments)
            .where(
              and(eq(enrolments.id, input.enrolmentId), eq(enrolments.learnerId, learner.id)),
            )
            .limit(1);
          if (!enr) throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid enrolment.');
        }

        const computedLines = input.lines.map((l) => {
          const taxPaise = Math.round((l.amountPaise * l.taxRateBps) / 10_000);
          return {
            ...l,
            taxPaise,
            lineTotalPaise: l.amountPaise + taxPaise,
          };
        });
        const subtotalPaise = computedLines.reduce((s, l) => s + l.amountPaise, 0);
        const taxPaise = computedLines.reduce((s, l) => s + l.taxPaise, 0);
        const totalPaise = subtotalPaise + taxPaise;

        const created = await db.transaction(async (tx) => {
          const [inv] = await tx
            .insert(invoices)
            .values({
              branchId: learner.branchId,
              invoiceNumber: generateDocNumber('FG-INV'),
              learnerId: learner.id,
              enrolmentId: input.enrolmentId ?? null,
              currency: 'INR',
              subtotalPaise,
              taxPaise,
              totalPaise,
              notes: input.notes ?? null,
              createdByUserId: req.auth!.userId,
            })
            .returning();

          await tx.insert(invoiceLineItems).values(
            computedLines.map((l) => ({
              invoiceId: inv!.id,
              lineType: l.lineType,
              description: l.description,
              amountPaise: l.amountPaise,
              taxRateBps: l.taxRateBps,
              taxPaise: l.taxPaise,
              lineTotalPaise: l.lineTotalPaise,
              createdByUserId: req.auth!.userId,
            })),
          );

          await auditService.record(
            {
              branchId: learner.branchId,
              actorUserId: req.auth!.userId,
              action: 'invoice.created',
              targetType: 'invoice',
              targetId: inv!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                invoiceNumber: inv!.invoiceNumber,
                totalPaise,
                taxPaise,
              },
            },
            tx,
          );

          return (
            await hydrateInvoices(tx, [
              {
                id: inv!.id,
                invoiceNumber: inv!.invoiceNumber,
                learnerId: learner.id,
                learnerName: learner.fullName,
                learnerCode: learner.learnerCode,
                enrolmentId: inv!.enrolmentId,
                totalPaise: inv!.totalPaise,
                taxPaise: inv!.taxPaise,
                createdAt: inv!.createdAt,
              },
            ])
          )[0]!;
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Configure custom installment plan (Admin only; MUST reconcile to invoice.totalPaise!)
  router.post(
    '/invoices/:invoiceId/installments',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.INSTALLMENT_EXTEND_DUE_DATE),
    async (req, res, next) => {
      try {
        const invoiceId = parseParam(uuidSchema, req.params.invoiceId, 'invoiceId');
        const input = parseBody(createInstallmentPlanSchema, req);

        const [inv] = await db
          .select()
          .from(invoices)
          .where(and(eq(invoices.id, invoiceId), inArray(invoices.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!inv) throw notFoundError('Invoice not found.');

        const sumInstallments = input.installments.reduce((s, i) => s + i.amountPaise, 0);
        if (sumInstallments !== inv.totalPaise) {
          throw new AppError(
            400,
            ERROR_CODES.VALIDATION_ERROR,
            `Installment amounts (${sumInstallments} paise) must equal invoice total (${inv.totalPaise} paise).`,
          );
        }

        const existingInst = await db
          .select({ id: installments.id })
          .from(installments)
          .where(eq(installments.invoiceId, invoiceId))
          .limit(1);
        if (existingInst.length > 0) {
          throw conflictError(
            ERROR_CODES.INVALID_STATE_TRANSITION,
            'An installment plan already exists for this invoice.',
          );
        }

        const created = await db.transaction(async (tx) => {
          const rows = await tx
            .insert(installments)
            .values(
              input.installments.map((inst, idx) => ({
                branchId: inv.branchId,
                invoiceId,
                sequenceNo: idx + 1,
                amountPaise: inst.amountPaise,
                originalDueDate: inst.dueDate,
                currentDueDate: inst.dueDate,
              })),
            )
            .returning();

          await auditService.record(
            {
              branchId: inv.branchId,
              actorUserId: req.auth!.userId,
              action: 'installment.plan_created',
              targetType: 'invoice',
              targetId: invoiceId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: { count: rows.length, totalPaise: sumInstallments },
            },
            tx,
          );
          return rows;
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Extend installment due date (preserves original_due_date + immutable extension history)
  router.post(
    '/installments/:installmentId/extensions',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.INSTALLMENT_EXTEND_DUE_DATE),
    async (req, res, next) => {
      try {
        const installmentId = parseParam(uuidSchema, req.params.installmentId, 'installmentId');
        const input = parseBody(extendInstallmentDueDateSchema, req);

        const [inst] = await db
          .select()
          .from(installments)
          .where(
            and(
              eq(installments.id, installmentId),
              inArray(installments.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (!inst) throw notFoundError('Installment not found.');

        const result = await db.transaction(async (tx) => {
          await tx.insert(installmentExtensions).values({
            installmentId,
            previousDueDate: inst.currentDueDate,
            newDueDate: input.newDueDate,
            reason: input.reason,
            extendedByUserId: req.auth!.userId,
          });

          const [updated] = await tx
            .update(installments)
            .set({ currentDueDate: input.newDueDate })
            .where(eq(installments.id, installmentId))
            .returning();

          await auditService.record(
            {
              branchId: inst.branchId,
              actorUserId: req.auth!.userId,
              action: 'installment.due_date_extended',
              targetType: 'installment',
              targetId: installmentId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              beforeSummary: { currentDueDate: inst.currentDueDate },
              afterSummary: { newDueDate: input.newDueDate, reason: input.reason },
            },
            tx,
          );
          return updated!;
        });

        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  // Manual late fee (never automatic — Admin only with mandatory reason!)
  router.post(
    '/invoices/:invoiceId/late-fees',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.INSTALLMENT_EXTEND_DUE_DATE),
    async (req, res, next) => {
      try {
        const invoiceId = parseParam(uuidSchema, req.params.invoiceId, 'invoiceId');
        const input = parseBody(addManualLateFeeSchema, req);

        const [inv] = await db
          .select()
          .from(invoices)
          .where(and(eq(invoices.id, invoiceId), inArray(invoices.branchId, req.auth!.branchIds)))
          .limit(1);
        if (!inv) throw notFoundError('Invoice not found.');

        const created = await db.transaction(async (tx) => {
          const [line] = await tx
            .insert(invoiceLineItems)
            .values({
              invoiceId,
              lineType: 'MANUAL_LATE_FEE',
              description: `Manual late fee: ${input.reason}`,
              amountPaise: input.amountPaise,
              taxRateBps: 0,
              taxPaise: 0,
              lineTotalPaise: input.amountPaise,
              reason: input.reason,
              createdByUserId: req.auth!.userId,
            })
            .returning();

          await tx
            .update(invoices)
            .set({
              subtotalPaise: sql`${invoices.subtotalPaise} + ${input.amountPaise}`,
              totalPaise: sql`${invoices.totalPaise} + ${input.amountPaise}`,
            })
            .where(eq(invoices.id, invoiceId));

          await auditService.record(
            {
              branchId: inv.branchId,
              actorUserId: req.auth!.userId,
              action: 'invoice.manual_late_fee_added',
              targetType: 'invoice',
              targetId: invoiceId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: { amountPaise: input.amountPaise, reason: input.reason },
            },
            tx,
          );
          return line!;
        });

        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  // Record offline payment (idempotent + immutable — FR-PAY-01..06, 11, BR-07)
  router.post(
    '/payments',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.PAYMENT_RECORD_OFFLINE),
    async (req, res, next) => {
      try {
        const input = parseBody(recordOfflinePaymentSchema, req);

        // Return existing payment if idempotencyKey already recorded (prevents duplicates!)
        const [dup] = await db
          .select()
          .from(payments)
          .where(
            and(
              eq(payments.idempotencyKey, input.idempotencyKey),
              inArray(payments.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (dup) {
          res.status(200).json({ data: dup, deduplicated: true });
          return;
        }

        const result = await db.transaction(async (tx) => {
          // Row lock on parent invoice serializes concurrent payments so sum never exceeds total (PAY-02)
          const lockedResult = await tx.execute<{
            id: string;
            branch_id: string;
            learner_id: string;
            total_paise: number;
          }>(
            sql`SELECT id, branch_id, learner_id, total_paise FROM invoices WHERE id = ${input.invoiceId} FOR UPDATE`,
          );
          const lockedInvoice = lockedResult.rows[0];
          if (!lockedInvoice || !req.auth!.branchIds.includes(lockedInvoice.branch_id)) {
            throw notFoundError('Invoice not found.');
          }

          // Re-check idempotency key under the lock so concurrent retries deduplicate instead of failing overpayment
          const [existingDup] = await tx
            .select()
            .from(payments)
            .where(
              and(
                eq(payments.idempotencyKey, input.idempotencyKey),
                inArray(payments.branchId, req.auth!.branchIds),
              ),
            )
            .limit(1);
          if (existingDup) {
            return { payment: existingDup, deduplicated: true };
          }

          const existingPayments = await tx
            .select({ id: payments.id, amountPaise: payments.amountPaise })
            .from(payments)
            .where(eq(payments.invoiceId, lockedInvoice.id));
          const existingPaymentIds = existingPayments.map((p) => p.id);
          const existingRefunds =
            existingPaymentIds.length > 0
              ? await tx
                  .select({ amountPaise: refunds.amountPaise })
                  .from(refunds)
                  .where(inArray(refunds.paymentId, existingPaymentIds))
              : [];
          const paidPaise = existingPayments.reduce((s, p) => s + p.amountPaise, 0);
          const refundedPaise = existingRefunds.reduce((s, r) => s + r.amountPaise, 0);
          const netCollectedPaise = paidPaise - refundedPaise;
          const outstandingPaise = Math.max(0, lockedInvoice.total_paise - netCollectedPaise);

          if (input.amountPaise > outstandingPaise) {
            throw conflictError(
              ERROR_CODES.CONFLICT,
              `Payment exceeds outstanding balance (${outstandingPaise} paise remaining).`,
            );
          }

          const [payment] = await tx
            .insert(payments)
            .values({
              branchId: lockedInvoice.branch_id,
              invoiceId: lockedInvoice.id,
              learnerId: lockedInvoice.learner_id,
              receiptNumber: generateDocNumber('FG-RCP'),
              amountPaise: input.amountPaise,
              currency: 'INR',
              method: input.method,
              referenceNumber: input.referenceNumber ?? null,
              idempotencyKey: input.idempotencyKey,
              notes: input.notes ?? null,
              recordedByUserId: req.auth!.userId,
            })
            .returning();

          await auditService.record(
            {
              branchId: lockedInvoice.branch_id,
              actorUserId: req.auth!.userId,
              action: 'payment.recorded_offline',
              targetType: 'payment',
              targetId: payment!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                invoiceId: lockedInvoice.id,
                receiptNumber: payment!.receiptNumber,
                amountPaise: input.amountPaise,
                method: input.method,
              },
            },
            tx,
          );
          return { payment: payment!, deduplicated: false };
        });

        res
          .status(result.deduplicated ? 200 : 201)
          .json({ data: result.payment, deduplicated: result.deduplicated });
      } catch (err) {
        next(err);
      }
    },
  );

  // Issue refund linked to original payment (Admin only, row-locked refundable cap!)
  router.post(
    '/payments/:paymentId/refunds',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.PAYMENT_REFUND),
    async (req, res, next) => {
      try {
        const paymentId = parseParam(uuidSchema, req.params.paymentId, 'paymentId');
        const input = parseBody(createRefundSchema, req);

        const [dup] = await db
          .select()
          .from(refunds)
          .where(
            and(
              eq(refunds.idempotencyKey, input.idempotencyKey),
              inArray(refunds.branchId, req.auth!.branchIds),
            ),
          )
          .limit(1);
        if (dup) {
          res.status(200).json({ data: dup, deduplicated: true });
          return;
        }

        const created = await db.transaction(async (tx) => {
          // Row lock prevents concurrent refunds from exceeding captured amount
          const lockedResult = await tx.execute<{
            id: string;
            branch_id: string;
            amount_paise: number;
          }>(
            sql`SELECT id, branch_id, amount_paise FROM payments WHERE id = ${paymentId} FOR UPDATE`,
          );
          const lockedPayment = lockedResult.rows[0];
          if (!lockedPayment || !req.auth!.branchIds.includes(lockedPayment.branch_id)) {
            throw notFoundError('Payment not found.');
          }

          const existingRefunds = await tx
            .select({ amountPaise: refunds.amountPaise })
            .from(refunds)
            .where(eq(refunds.paymentId, paymentId));
          const alreadyRefunded = existingRefunds.reduce((s, r) => s + r.amountPaise, 0);
          const refundable = lockedPayment.amount_paise - alreadyRefunded;

          if (input.amountPaise > refundable) {
            throw conflictError(
              ERROR_CODES.CONFLICT,
              `Refund exceeds refundable balance (${refundable} paise remaining).`,
            );
          }

          const [refund] = await tx
            .insert(refunds)
            .values({
              branchId: lockedPayment.branch_id,
              paymentId,
              amountPaise: input.amountPaise,
              currency: 'INR',
              reason: input.reason,
              referenceNumber: input.referenceNumber ?? null,
              idempotencyKey: input.idempotencyKey,
              approvedByUserId: req.auth!.userId,
            })
            .returning();

          await auditService.record(
            {
              branchId: lockedPayment.branch_id,
              actorUserId: req.auth!.userId,
              action: 'payment.refund_issued',
              targetType: 'refund',
              targetId: refund!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                paymentId,
                amountPaise: input.amountPaise,
                reason: input.reason,
              },
            },
            tx,
          );
          return refund!;
        });

        res.status(201).json({ data: created, deduplicated: false });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
