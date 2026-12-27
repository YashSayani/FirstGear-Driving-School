import { z } from 'zod';
import { paginationQuerySchema, uuidSchema } from './schemas.js';

export const INVOICE_LINE_TYPES = [
  'SCHOOL_CHARGE',
  'GOVT_RTO_FEE',
  'OTHER_CHARGE',
  'MANUAL_LATE_FEE',
  'DISCOUNT',
] as const;
export type InvoiceLineType = (typeof INVOICE_LINE_TYPES)[number];

export const PAYMENT_METHODS = ['CASH', 'CARD', 'UPI', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = [
  'PENDING',
  'PAID',
  'FAILED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
  'REVERSED',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const INSTALLMENT_COMPUTED_STATES = ['PAID', 'PARTIAL', 'UPCOMING', 'OVERDUE'] as const;
export type InstallmentComputedState = (typeof INSTALLMENT_COMPUTED_STATES)[number];

export interface InvoiceLineItemDTO {
  id: string;
  lineType: InvoiceLineType;
  description: string;
  amountPaise: number; // positive integer; DISCOUNT stored as negative or subtracted
  taxRateBps: number; // basis points (e.g. 1800 = 18%); 0 when GST pending/exempt
  taxPaise: number;
  lineTotalPaise: number;
}

export interface InstallmentExtensionDTO {
  id: string;
  previousDueDate: string;
  newDueDate: string;
  reason: string;
  createdAt: string;
}

export interface InstallmentDTO {
  id: string;
  sequenceNo: number;
  amountPaise: number;
  originalDueDate: string;
  currentDueDate: string;
  computedState: InstallmentComputedState;
  extensions: InstallmentExtensionDTO[];
}

export interface RefundDTO {
  id: string;
  paymentId: string;
  amountPaise: number;
  reason: string;
  referenceNumber: string | null;
  createdAt: string;
}

export interface PaymentDTO {
  id: string;
  invoiceId: string;
  learnerId: string;
  learnerName: string;
  amountPaise: number;
  method: PaymentMethod;
  referenceNumber: string | null;
  receiptNumber: string;
  refundedPaise: number;
  refundablePaise: number;
  computedStatus: PaymentStatus;
  notes: string | null;
  paidAt: string;
  refunds: RefundDTO[];
}

export interface InvoiceSummaryDTO {
  id: string;
  invoiceNumber: string;
  learnerId: string;
  learnerName: string;
  learnerCode: string;
  enrolmentId: string | null;
  schoolSubtotalPaise: number;
  govtFeesPaise: number;
  otherChargesPaise: number;
  lateFeesPaise: number;
  taxPaise: number;
  totalPaise: number;
  paidPaise: number;
  refundedPaise: number;
  netCollectedPaise: number;
  outstandingPaise: number;
  overdueInstallmentsCount: number;
  gstPolicyStatus: 'POLICY_PENDING' | 'CONFIGURED';
  lines: InvoiceLineItemDTO[];
  installments: InstallmentDTO[];
  payments: PaymentDTO[];
  createdAt: string;
}

export interface FinanceSummaryDTO {
  billedPaise: number;
  grossCollectedPaise: number;
  refundedPaise: number;
  netCollectedPaise: number;
  outstandingPaise: number;
  overdueInstallmentsCount: number;
  overdueAmountPaise: number;
  invoiceCount: number;
  paymentCount: number;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.');

export const createInvoiceSchema = z
  .object({
    learnerId: uuidSchema,
    enrolmentId: uuidSchema.optional().nullable(),
    lines: z
      .array(
        z
          .object({
            lineType: z.enum(['SCHOOL_CHARGE', 'GOVT_RTO_FEE', 'OTHER_CHARGE']),
            description: z.string().trim().min(2, 'Enter a line description.').max(200),
            amountPaise: z.number().int('Amount must be integer paise.').min(1).max(100_000_000),
            // OD-06: default 0 (GST rate must be confirmed by owner/accountant)
            taxRateBps: z.number().int().min(0).max(5000).default(0),
          })
          .strict(),
      )
      .min(1, 'Add at least one invoice line item.')
      .max(20),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

export const createInstallmentPlanSchema = z
  .object({
    installments: z
      .array(
        z
          .object({
            amountPaise: z.number().int().min(1).max(100_000_000),
            dueDate: isoDate,
          })
          .strict(),
      )
      .min(1, 'Add at least one installment.')
      .max(24),
  })
  .strict();

export const extendInstallmentDueDateSchema = z
  .object({
    newDueDate: isoDate,
    reason: z.string().trim().min(3, 'Provide a reason for extending the due date.').max(400),
  })
  .strict();

export const addManualLateFeeSchema = z
  .object({
    amountPaise: z.number().int().min(1).max(10_000_000),
    reason: z.string().trim().min(3, 'Provide a reason for applying a manual late fee.').max(400),
  })
  .strict();

export const recordOfflinePaymentSchema = z
  .object({
    invoiceId: uuidSchema,
    amountPaise: z.number().int('Amount must be integer paise.').min(1).max(100_000_000),
    method: z.enum(PAYMENT_METHODS),
    referenceNumber: z.string().trim().max(120).optional().nullable(),
    idempotencyKey: z.string().trim().min(8).max(120),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const createRefundSchema = z
  .object({
    amountPaise: z.number().int('Refund must be integer paise.').min(1).max(100_000_000),
    reason: z.string().trim().min(3, 'Provide a reason for the refund.').max(400),
    referenceNumber: z.string().trim().max(120).optional().nullable(),
    idempotencyKey: z.string().trim().min(8).max(120),
  })
  .strict();

export const listInvoicesQuerySchema = paginationQuerySchema.extend({
  learnerId: uuidSchema.optional(),
});
