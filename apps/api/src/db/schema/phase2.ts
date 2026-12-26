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

// ---------------------------------------------------------------------------
// Courses & Configurable Entitlements (PRD §5)
// ---------------------------------------------------------------------------
export const courses = pgTable(
  'courses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 40 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    vehicleCategory: varchar('vehicle_category', { length: 24 }).notNull(),
    basePricePaise: integer('base_price_paise').notNull(),
    lessonDurationMinutes: integer('lesson_duration_minutes').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('courses_branch_code_uidx').on(table.branchId, table.code),
    index('courses_branch_active_idx').on(table.branchId, table.isActive),
  ],
);

export const courseEntitlements = pgTable(
  'course_entitlements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    entitlementType: varchar('entitlement_type', { length: 30 }).notNull(),
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    uniqueIndex('course_entitlements_course_type_uidx').on(table.courseId, table.entitlementType),
  ],
);

// ---------------------------------------------------------------------------
// Instructors (linked to staff users; qualifications & shift)
// ---------------------------------------------------------------------------
export const instructors = pgTable(
  'instructors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    employmentStatus: varchar('employment_status', { length: 24 }).notNull().default('ACTIVE'),
    shift: varchar('shift', { length: 24 }).notNull(),
    vehicleCategories: jsonb('vehicle_categories').$type<string[]>().notNull(),
    qualifications: text('qualifications'),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('instructors_user_uidx').on(table.userId),
    index('instructors_branch_active_idx').on(table.branchId, table.isActive),
  ],
);

// ---------------------------------------------------------------------------
// Learners
// ---------------------------------------------------------------------------
export const learners = pgTable(
  'learners',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    learnerCode: varchar('learner_code', { length: 32 }).notNull(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 24 }).notNull(),
    email: varchar('email', { length: 254 }),
    dateOfBirth: date('date_of_birth'),
    address: text('address'),
    emergencyContactName: varchar('emergency_contact_name', { length: 120 }),
    emergencyContactPhone: varchar('emergency_contact_phone', { length: 24 }),
    pickupRequired: boolean('pickup_required').notNull().default(false),
    pickupAddress: text('pickup_address'),
    pickupNotes: text('pickup_notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('learners_branch_code_uidx').on(table.branchId, table.learnerCode),
    index('learners_branch_phone_idx').on(table.branchId, table.phone),
    index('learners_branch_active_idx').on(table.branchId, table.isActive),
  ],
);

// ---------------------------------------------------------------------------
// Enquiries / Leads & Follow-ups (FR-LEAD-01..06)
// ---------------------------------------------------------------------------
export const enquiries = pgTable(
  'enquiries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 24 }).notNull(),
    preferredContactMethod: varchar('preferred_contact_method', { length: 40 }),
    source: varchar('source', { length: 24 }).notNull(),
    interestedCourseId: uuid('interested_course_id').references(() => courses.id, {
      onDelete: 'set null',
    }),
    vehicleCategory: varchar('vehicle_category', { length: 24 }),
    preferredSchedule: varchar('preferred_schedule', { length: 160 }),
    pickupRequired: boolean('pickup_required').notNull().default(false),
    notes: text('notes'),
    status: varchar('status', { length: 24 }).notNull().default('NEW'),
    assignedStaffUserId: uuid('assigned_staff_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    followUpDate: date('follow_up_date'),
    convertedLearnerId: uuid('converted_learner_id').references(() => learners.id, {
      onDelete: 'set null',
    }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('enquiries_branch_status_idx').on(table.branchId, table.status),
    index('enquiries_branch_phone_idx').on(table.branchId, table.phone),
    index('enquiries_converted_learner_idx').on(table.convertedLearnerId),
  ],
);

export const enquiryFollowups = pgTable(
  'enquiry_followups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    enquiryId: uuid('enquiry_id')
      .notNull()
      .references(() => enquiries.id, { onDelete: 'cascade' }),
    staffUserId: uuid('staff_user_id').references(() => users.id, { onDelete: 'set null' }),
    outcome: varchar('outcome', { length: 200 }).notNull(),
    notes: text('notes'),
    nextFollowUpDate: date('next_follow_up_date'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('enquiry_followups_enquiry_idx').on(table.enquiryId)],
);

// ---------------------------------------------------------------------------
// Enrolments (immutable course price & entitlement snapshot — BR-06)
// ---------------------------------------------------------------------------
export const enrolments = pgTable(
  'enrolments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'restrict' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    sourceEnquiryId: uuid('source_enquiry_id').references(() => enquiries.id, {
      onDelete: 'set null',
    }),
    courseCodeSnapshot: varchar('course_code_snapshot', { length: 40 }).notNull(),
    courseNameSnapshot: varchar('course_name_snapshot', { length: 120 }).notNull(),
    vehicleCategorySnapshot: varchar('vehicle_category_snapshot', { length: 24 }).notNull(),
    agreedPricePaise: integer('agreed_price_paise').notNull(),
    lessonDurationMinutesSnapshot: integer('lesson_duration_minutes_snapshot').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('ACTIVE'),
    enrolmentFormAcceptedAt: timestamp('enrolment_form_accepted_at', { withTimezone: true }),
    enrolmentFormAcceptedByUserId: uuid('enrolment_form_accepted_by_user_id').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('enrolments_branch_learner_idx').on(table.branchId, table.learnerId),
    index('enrolments_status_idx').on(table.status),
  ],
);

// ---------------------------------------------------------------------------
// Append-only Entitlement Ledger (DB trigger blocks UPDATE/DELETE — BR-04)
// ---------------------------------------------------------------------------
export const entitlementLedger = pgTable(
  'entitlement_ledger',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    enrolmentId: uuid('enrolment_id')
      .notNull()
      .references(() => enrolments.id, { onDelete: 'restrict' }),
    entitlementType: varchar('entitlement_type', { length: 30 }).notNull(),
    delta: integer('delta').notNull(),
    reason: varchar('reason', { length: 80 }).notNull(),
    referenceType: varchar('reference_type', { length: 40 }),
    referenceId: varchar('reference_id', { length: 120 }),
    idempotencyKey: varchar('idempotency_key', { length: 120 }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('entitlement_ledger_idempotency_uidx').on(table.idempotencyKey),
    index('entitlement_ledger_enrolment_type_idx').on(table.enrolmentId, table.entitlementType),
  ],
);

// ---------------------------------------------------------------------------
// Learner Documents (private storage metadata + verification workflow)
// ---------------------------------------------------------------------------
export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'restrict' }),
    documentType: varchar('document_type', { length: 40 }).notNull(),
    originalFilename: varchar('original_filename', { length: 255 }).notNull(),
    storageKey: varchar('storage_key', { length: 120 }).notNull(),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('PENDING'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('documents_storage_key_uidx').on(table.storageKey),
    index('documents_branch_learner_idx').on(table.branchId, table.learnerId),
    index('documents_status_idx').on(table.status),
  ],
);
