import {
  boolean,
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
import { enquiries, enrolments, instructors, learners } from './phase2.js';

// ---------------------------------------------------------------------------
// Vehicles (FR-VEH-01..05)
// ---------------------------------------------------------------------------
export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    registrationNumber: varchar('registration_number', { length: 24 }).notNull(),
    vehicleCategory: varchar('vehicle_category', { length: 24 }).notNull(),
    makeModel: varchar('make_model', { length: 120 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('AVAILABLE'),
    isGearless: boolean('is_gearless').notNull().default(false),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('vehicles_branch_reg_uidx').on(table.branchId, table.registrationNumber),
    index('vehicles_branch_status_idx').on(table.branchId, table.status),
  ],
);

// ---------------------------------------------------------------------------
// Instructor Weekly Availability & Leaves (FR-INST-03, FR-INST-06)
// ---------------------------------------------------------------------------
export const instructorAvailability = pgTable(
  'instructor_availability',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => instructors.id, { onDelete: 'cascade' }),
    dayOfWeek: integer('day_of_week').notNull(), // 0 = Sun .. 6 = Sat
    startTime: varchar('start_time', { length: 5 }).notNull(), // HH:MM
    endTime: varchar('end_time', { length: 5 }).notNull(), // HH:MM
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('instructor_availability_inst_day_idx').on(table.instructorId, table.dayOfWeek)],
);

export const instructorLeaves = pgTable(
  'instructor_leaves',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => instructors.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    reason: text('reason'),
    status: varchar('status', { length: 24 }).notNull().default('ACTIVE'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('instructor_leaves_inst_time_idx').on(table.instructorId, table.startsAt, table.endsAt)],
);

// ---------------------------------------------------------------------------
// Lessons (PostgreSQL EXCLUDE USING gist constraints added in custom migration 0005)
// ---------------------------------------------------------------------------
export const lessons = pgTable(
  'lessons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    enrolmentId: uuid('enrolment_id').references(() => enrolments.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id').references(() => learners.id, { onDelete: 'restrict' }),
    enquiryId: uuid('enquiry_id').references(() => enquiries.id, { onDelete: 'set null' }),
    isTrial: boolean('is_trial').notNull().default(false),
    preferredInstructorNote: varchar('preferred_instructor_note', { length: 120 }),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => instructors.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    entitlementType: varchar('entitlement_type', { length: 30 }).notNull().default('PRACTICAL'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('SCHEDULED'),
    pickupAddress: text('pickup_address'),
    notes: text('notes'),
    cancellationReason: text('cancellation_reason'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByUserId: uuid('cancelled_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    lateCancellationExceptionBy: uuid('late_cancellation_exception_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    lateCancellationExceptionReason: text('late_cancellation_exception_reason'),
    sessionConsumed: boolean('session_consumed').notNull().default(false),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('lessons_branch_starts_idx').on(table.branchId, table.startsAt),
    index('lessons_instructor_starts_idx').on(table.instructorId, table.startsAt),
    index('lessons_vehicle_starts_idx').on(table.vehicleId, table.startsAt),
    index('lessons_learner_starts_idx').on(table.learnerId, table.startsAt),
    index('lessons_status_idx').on(table.status),
  ],
);

// ---------------------------------------------------------------------------
// Lesson Events History (immutable audit of bookings/reschedules/cancels — FR-BOOK-08)
// ---------------------------------------------------------------------------
export const lessonEvents = pgTable(
  'lesson_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'restrict' }),
    action: varchar('action', { length: 40 }).notNull(),
    previousStartsAt: timestamp('previous_starts_at', { withTimezone: true }),
    previousEndsAt: timestamp('previous_ends_at', { withTimezone: true }),
    previousInstructorId: uuid('previous_instructor_id'),
    previousVehicleId: uuid('previous_vehicle_id'),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('lesson_events_lesson_idx').on(table.lessonId)],
);
