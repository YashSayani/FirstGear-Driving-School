import {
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
import { instructors, learners } from './phase2.js';
import { lessons } from './phase3.js';

// ---------------------------------------------------------------------------
// Lesson Records (Attendance, Outcome & Progress Notes — FR-LESSON-01..09)
// ---------------------------------------------------------------------------
export const lessonRecords = pgTable(
  'lesson_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'restrict' }),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => instructors.id, { onDelete: 'restrict' }),
    attendanceStatus: varchar('attendance_status', { length: 24 }).notNull(),
    outcome: varchar('outcome', { length: 24 }).notNull(),
    elapsedMinutes: integer('elapsed_minutes'),
    disruptionResolution: varchar('disruption_resolution', { length: 30 }),
    topicsPractised: text('topics_practised'),
    notes: text('notes'),
    privateNotes: text('private_notes'),
    nextSteps: text('next_steps'),
    recordedByUserId: uuid('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    overrideReason: text('override_reason'),
    overriddenByUserId: uuid('overridden_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    overriddenAt: timestamp('overridden_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('lesson_records_lesson_uidx').on(table.lessonId),
    index('lesson_records_learner_idx').on(table.learnerId, table.createdAt),
    index('lesson_records_branch_idx').on(table.branchId),
  ],
);

// ---------------------------------------------------------------------------
// Skill Assessments (per lesson record, consistent PRD skill list)
// ---------------------------------------------------------------------------
export const skillAssessments = pgTable(
  'skill_assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonRecordId: uuid('lesson_record_id')
      .notNull()
      .references(() => lessonRecords.id, { onDelete: 'cascade' }),
    skillCode: varchar('skill_code', { length: 32 }).notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment'),
  },
  (table) => [
    uniqueIndex('skill_assessments_record_skill_uidx').on(table.lessonRecordId, table.skillCode),
  ],
);
