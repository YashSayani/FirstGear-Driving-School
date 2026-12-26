-- Custom migration: private progress notes (PROG-01), trial lesson support without enrolment (LEAD-06),
-- optional woman-instructor preference note (BOOK-14), and gearless scooter indicator (LES-08).
-- Rollback plan (manual, privileged DBA only — verify no trial rows exist before re-adding NOT NULL):
--   ALTER TABLE "lessons" DROP CONSTRAINT IF EXISTS "lessons_subject_check";
--   ALTER TABLE "lessons" DROP COLUMN IF EXISTS "preferred_instructor_note";
--   ALTER TABLE "lessons" DROP COLUMN IF EXISTS "is_trial";
--   ALTER TABLE "lessons" DROP COLUMN IF EXISTS "enquiry_id";
--   ALTER TABLE "lesson_records" DROP COLUMN IF EXISTS "private_notes";
--   ALTER TABLE "vehicles" DROP COLUMN IF EXISTS "is_gearless";

ALTER TABLE "lesson_records"
  ADD COLUMN IF NOT EXISTS "private_notes" text;
--> statement-breakpoint

ALTER TABLE "lessons"
  ADD COLUMN IF NOT EXISTS "preferred_instructor_note" varchar(120);
--> statement-breakpoint

ALTER TABLE "lessons"
  ADD COLUMN IF NOT EXISTS "is_trial" boolean NOT NULL DEFAULT false;
--> statement-breakpoint

ALTER TABLE "lessons"
  ADD COLUMN IF NOT EXISTS "enquiry_id" uuid REFERENCES "enquiries"("id") ON DELETE set null;
--> statement-breakpoint

ALTER TABLE "lessons"
  ALTER COLUMN "enrolment_id" DROP NOT NULL;
--> statement-breakpoint

ALTER TABLE "lessons"
  ALTER COLUMN "learner_id" DROP NOT NULL;
--> statement-breakpoint

ALTER TABLE "lessons"
  ADD CONSTRAINT "lessons_subject_check"
  CHECK ("enrolment_id" IS NOT NULL OR ("is_trial" = true AND "enquiry_id" IS NOT NULL));
--> statement-breakpoint

ALTER TABLE "vehicles"
  ADD COLUMN IF NOT EXISTS "is_gearless" boolean NOT NULL DEFAULT false;
