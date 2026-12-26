import {
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { branches, users } from './index.js';
import { enrolments, learners } from './phase2.js';

// ---------------------------------------------------------------------------
// Invoices & Line Items (separates SCHOOL_CHARGE vs GOVT_RTO_FEE — FR-PAY-07..09)
// ---------------------------------------------------------------------------
export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    invoiceNumber: varchar('invoice_number', { length: 40 }).notNull(),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'restrict' }),
    enrolmentId: uuid('enrolment_id').references(() => enrolments.id, { onDelete: 'restrict' }),
    currency: varchar('currency', { length: 3 }).notNull().default('INR'),
    subtotalPaise: integer('subtotal_paise').notNull(),
    taxPaise: integer('tax_paise').notNull().default(0),
    totalPaise: integer('total_paise').notNull(),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('invoices_branch_number_uidx').on(table.branchId, table.invoiceNumber),
    index('invoices_branch_learner_idx').on(table.branchId, table.learnerId),
  ],
);

export const invoiceLineItems = pgTable(
  'invoice_line_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    lineType: varchar('line_type', { length: 32 }).notNull(),
    description: varchar('description', { length: 200 }).notNull(),
    amountPaise: integer('amount_paise').notNull(),
    taxRateBps: integer('tax_rate_bps').notNull().default(0),
    taxPaise: integer('tax_paise').notNull().default(0),
    lineTotalPaise: integer('line_total_paise').notNull(),
    reason: text('reason'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('invoice_line_items_invoice_idx').on(table.invoiceId)],
);

// ---------------------------------------------------------------------------
// Custom Installment Schedules & Preserved Due-Date Extension History
// ---------------------------------------------------------------------------
export const installments = pgTable(
  'installments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    sequenceNo: integer('sequence_no').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    originalDueDate: date('original_due_date').notNull(),
    currentDueDate: date('current_due_date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('installments_invoice_seq_uidx').on(table.invoiceId, table.sequenceNo),
    index('installments_branch_due_idx').on(table.branchId, table.currentDueDate),
  ],
);

export const installmentExtensions = pgTable(
  'installment_extensions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    installmentId: uuid('installment_id')
      .notNull()
      .references(() => installments.id, { onDelete: 'restrict' }),
    previousDueDate: date('previous_due_date').notNull(),
    newDueDate: date('new_due_date').notNull(),
    reason: text('reason').notNull(),
    extendedByUserId: uuid('extended_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('installment_extensions_inst_idx').on(table.installmentId)],
);

// ---------------------------------------------------------------------------
// Immutable Payments & Linked Refunds (DB triggers block UPDATE/DELETE — BR-07)
// ---------------------------------------------------------------------------
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'restrict' }),
    receiptNumber: varchar('receipt_number', { length: 40 }).notNull(),
    amountPaise: integer('amount_paise').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('INR'),
    method: varchar('method', { length: 24 }).notNull(),
    referenceNumber: varchar('reference_number', { length: 120 }),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull(),
    notes: text('notes'),
    recordedByUserId: uuid('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    paidAt: timestamp('paid_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payments_idempotency_uidx').on(table.idempotencyKey),
    uniqueIndex('payments_branch_receipt_uidx').on(table.branchId, table.receiptNumber),
    index('payments_invoice_idx').on(table.invoiceId),
    index('payments_branch_paid_at_idx').on(table.branchId, table.paidAt),
  ],
);

export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'restrict' }),
    amountPaise: integer('amount_paise').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('INR'),
    reason: text('reason').notNull(),
    referenceNumber: varchar('reference_number', { length: 120 }),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull(),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('refunds_idempotency_uidx').on(table.idempotencyKey),
    index('refunds_payment_idx').on(table.paymentId),
  ],
);
