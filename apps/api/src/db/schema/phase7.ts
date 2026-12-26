import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { branches, users } from './index.js';
import { enrolments, instructors, learners } from './phase2.js';
import { vehicles } from './phase3.js';

// ---------------------------------------------------------------------------
// RTO & Learner Licence Cases (FR-RTO-01..09, BR-08)
// ---------------------------------------------------------------------------
export const rtoCases = pgTable(
  'rto_cases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'restrict' }),
    enrolmentId: uuid('enrolment_id').references(() => enrolments.id, { onDelete: 'set null' }),
    licenceStatus: varchar('licence_status', { length: 24 }).notNull().default('NOT_APPLIED'),
    llNumber: varchar('ll_number', { length: 60 }),
    applicationDate: date('application_date'),
    issueDate: date('issue_date'),
    // Official document expiry date is the source of truth (BR-08)
    expiryDate: date('expiry_date'),
    formAssistanceStatus: varchar('form_assistance_status', { length: 24 })
      .notNull()
      .default('NOT_STARTED'),
    docsCollected: boolean('docs_collected').notNull().default(false),
    notes: text('notes'),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('rto_cases_branch_learner_uidx').on(table.branchId, table.learnerId),
    index('rto_cases_expiry_idx').on(table.expiryDate),
  ],
);

export const testAppointments = pgTable(
  'test_appointments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    rtoCaseId: uuid('rto_case_id')
      .notNull()
      .references(() => rtoCases.id, { onDelete: 'cascade' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'restrict' }),
    appointmentDate: date('appointment_date').notNull(),
    appointmentTime: varchar('appointment_time', { length: 8 }),
    vehicleId: uuid('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
    result: varchar('result', { length: 24 }).notNull().default('SCHEDULED'),
    attemptNumber: integer('attempt_number').notNull().default(1),
    feedbackRequested: boolean('feedback_requested').notNull().default(false),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('test_appointments_case_idx').on(table.rtoCaseId),
    index('test_appointments_date_idx').on(table.appointmentDate),
  ],
);

// ---------------------------------------------------------------------------
// Theory Practice Tests (FR-THEORY-01..04)
// ---------------------------------------------------------------------------
export const theoryQuestions = pgTable(
  'theory_questions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    category: varchar('category', { length: 32 }).notNull(),
    prompt: text('prompt').notNull(),
    options: jsonb('options').$type<string[]>().notNull(),
    correctOptionIndex: integer('correct_option_index').notNull(),
    explanation: text('explanation'),
    isActive: boolean('is_active').notNull().default(true),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('theory_questions_branch_cat_idx').on(table.branchId, table.category)],
);

export const theoryAttempts = pgTable(
  'theory_attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id').references(() => learners.id, { onDelete: 'set null' }),
    submittedByUserId: uuid('submitted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    totalQuestions: integer('total_questions').notNull(),
    correctAnswers: integer('correct_answers').notNull(),
    scorePercent: integer('score_percent').notNull(),
    categoryBreakdown: jsonb('category_breakdown')
      .$type<Record<string, { total: number; correct: number }>>()
      .notNull(),
    answersJson: jsonb('answers_json')
      .$type<Array<{ questionId: string; selectedOptionIndex: number; isCorrect: boolean }>>()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('theory_attempts_branch_idx').on(table.branchId, table.createdAt),
    index('theory_attempts_learner_idx').on(table.learnerId),
  ],
);

// ---------------------------------------------------------------------------
// Notifications & Deduplicated Outbox (FR-NOTIFY-01..04, 07, 08)
// ---------------------------------------------------------------------------
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    channel: varchar('channel', { length: 20 }).notNull().default('IN_APP'),
    title: varchar('title', { length: 160 }).notNull(),
    message: text('message').notNull(),
    dedupKey: varchar('dedup_key', { length: 140 }).notNull(),
    deliveryStatus: varchar('delivery_status', { length: 20 }).notNull().default('PENDING'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    lastError: text('last_error'),
    readAt: timestamp('read_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notifications_dedup_key_uidx').on(table.dedupKey),
    index('notifications_recipient_created_idx').on(table.recipientUserId, table.createdAt),
    index('notifications_status_idx').on(table.deliveryStatus),
  ],
);

// ---------------------------------------------------------------------------
// Instructor Compensation (FR-COMP-01..04, OD-07)
// ---------------------------------------------------------------------------
export const instructorCompRules = pgTable(
  'instructor_comp_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => instructors.id, { onDelete: 'restrict' }),
    model: varchar('model', { length: 30 }).notNull().default('PER_LESSON'),
    ratePaise: integer('rate_paise').notNull().default(0),
    policyStatus: varchar('policy_status', { length: 24 }).notNull().default('POLICY_PENDING'),
    notes: text('notes'),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('instructor_comp_rules_instructor_uidx').on(table.instructorId)],
);

export const instructorCompRecords = pgTable(
  'instructor_comp_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => instructors.id, { onDelete: 'restrict' }),
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end').notNull(),
    approvedLessonsCount: integer('approved_lessons_count').notNull().default(0),
    approvedMinutes: integer('approved_minutes').notNull().default(0),
    computedAmountPaise: integer('computed_amount_paise').notNull().default(0),
    adjustmentPaise: integer('adjustment_paise').notNull().default(0),
    adjustmentReason: text('adjustment_reason'),
    status: varchar('status', { length: 20 }).notNull().default('DRAFT'),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('instructor_comp_records_instructor_idx').on(table.instructorId, table.periodStart),
  ],
);

// ---------------------------------------------------------------------------
// Parent / Guardian Consent Links (FR-LEARNER-02, BR-09, OD-09)
// ---------------------------------------------------------------------------
export const guardianLinks = pgTable(
  'guardian_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'restrict' }),
    guardianUserId: uuid('guardian_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    relationship: varchar('relationship', { length: 40 }).notNull(),
    canViewSchedule: boolean('can_view_schedule').notNull().default(true),
    canViewProgress: boolean('can_view_progress').notNull().default(true),
    canViewPayments: boolean('can_view_payments').notNull().default(false),
    consentRecordedAt: timestamp('consent_recorded_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    consentNotes: text('consent_notes').notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('guardian_links_learner_idx').on(table.learnerId),
    index('guardian_links_guardian_idx').on(table.guardianUserId),
  ],
);
