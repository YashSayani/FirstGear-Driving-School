import { describe, expect, it } from 'vitest';
import {
  addManualLateFeeSchema,
  createInstallmentPlanSchema,
  createInvoiceSchema,
  createRefundSchema,
  extendInstallmentDueDateSchema,
  recordOfflinePaymentSchema,
} from '../src/index.js';

const LEARNER_ID = '550e8400-e29b-41d4-a716-446655440000';
const INVOICE_ID = '660e8400-e29b-41d4-a716-446655440001';

describe('Phase 6 finance validation schemas', () => {
  it('accepts separated SCHOOL_CHARGE and GOVT_RTO_FEE lines with default GST 0 bps (OD-06)', () => {
    const parsed = createInvoiceSchema.safeParse({
      learnerId: LEARNER_ID,
      lines: [
        { lineType: 'SCHOOL_CHARGE', description: 'Car licence package tuition', amountPaise: 750000 },
        { lineType: 'GOVT_RTO_FEE', description: 'RTO learner licence fee', amountPaise: 50000 },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.lines[0]?.taxRateBps).toBe(0);
      expect(parsed.data.lines[1]?.taxRateBps).toBe(0);
    }
  });

  it('rejects floating-point money, out-of-range GST bps, and unknown fields', () => {
    expect(
      createInvoiceSchema.safeParse({
        learnerId: LEARNER_ID,
        lines: [
          { lineType: 'SCHOOL_CHARGE', description: 'Tuition', amountPaise: 7500.5 },
        ],
      }).success,
    ).toBe(false);

    expect(
      createInvoiceSchema.safeParse({
        learnerId: LEARNER_ID,
        lines: [
          { lineType: 'SCHOOL_CHARGE', description: 'Tuition', amountPaise: 10000, taxRateBps: 5001 },
        ],
      }).success,
    ).toBe(false);

    expect(
      createInvoiceSchema.safeParse({
        learnerId: LEARNER_ID,
        totalPaise: 10000, // client must never supply total
        lines: [{ lineType: 'SCHOOL_CHARGE', description: 'Tuition', amountPaise: 10000 }],
      }).success,
    ).toBe(false);
  });

  it('enforces integer paise and idempotency keys on offline payments and refunds', () => {
    expect(
      recordOfflinePaymentSchema.safeParse({
        invoiceId: INVOICE_ID,
        amountPaise: 250000,
        method: 'UPI',
        idempotencyKey: 'pay-key-12345678',
      }).success,
    ).toBe(true);

    expect(
      recordOfflinePaymentSchema.safeParse({
        invoiceId: INVOICE_ID,
        amountPaise: 2500.25,
        method: 'CASH',
        idempotencyKey: 'pay-key-12345678',
      }).success,
    ).toBe(false);

    expect(
      recordOfflinePaymentSchema.safeParse({
        invoiceId: INVOICE_ID,
        amountPaise: 250000,
        method: 'CASH',
        idempotencyKey: 'short',
      }).success,
    ).toBe(false);

    expect(
      createRefundSchema.safeParse({
        amountPaise: 50000,
        reason: 'Overpayment adjustment',
        idempotencyKey: 'ref-key-12345678',
      }).success,
    ).toBe(true);

    expect(
      createRefundSchema.safeParse({
        amountPaise: 50000,
        reason: 'no',
        idempotencyKey: 'ref-key-12345678',
      }).success,
    ).toBe(false);
  });

  it('requires reasons on due-date extensions and manual late fees, and valid dates on plans', () => {
    expect(
      extendInstallmentDueDateSchema.safeParse({ newDueDate: '2027-01-15', reason: 'Medical delay' })
        .success,
    ).toBe(true);
    expect(
      extendInstallmentDueDateSchema.safeParse({ newDueDate: '2027-01-15', reason: 'x' }).success,
    ).toBe(false);

    expect(
      addManualLateFeeSchema.safeParse({ amountPaise: 20000, reason: 'Late after 7 days' }).success,
    ).toBe(true);
    expect(
      addManualLateFeeSchema.safeParse({ amountPaise: 20000, reason: '' }).success,
    ).toBe(false);

    expect(
      createInstallmentPlanSchema.safeParse({
        installments: [{ amountPaise: 500000, dueDate: '15-01-2027' }],
      }).success,
    ).toBe(false);
  });
});
