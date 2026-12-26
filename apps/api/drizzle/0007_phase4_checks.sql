-- Custom migration: Phase 4 CHECK constraints for lesson_records & skill_assessments.
-- Rollback plan (manual, privileged DBA only):
--   ALTER TABLE "lesson_records" DROP CONSTRAINT IF EXISTS "lesson_records_attendance_check";
--   ALTER TABLE "lesson_records" DROP CONSTRAINT IF EXISTS "lesson_records_outcome_check";
--   ALTER TABLE "lesson_records" DROP CONSTRAINT IF EXISTS "lesson_records_elapsed_check";
--   ALTER TABLE "lesson_records" DROP CONSTRAINT IF EXISTS "lesson_records_disruption_res_check";
--   ALTER TABLE "skill_assessments" DROP CONSTRAINT IF EXISTS "skill_assessments_rating_check";
--   ALTER TABLE "skill_assessments" DROP CONSTRAINT IF EXISTS "skill_assessments_code_check";

ALTER TABLE "lesson_records"
  ADD CONSTRAINT "lesson_records_attendance_check"
    CHECK ("attendance_status" IN ('PRESENT', 'ABSENT', 'LATE')),
  ADD CONSTRAINT "lesson_records_outcome_check"
    CHECK ("outcome" IN ('COMPLETED', 'NO_SHOW', 'DISRUPTED')),
  ADD CONSTRAINT "lesson_records_elapsed_check"
    CHECK ("elapsed_minutes" IS NULL OR "elapsed_minutes" BETWEEN 0 AND 240),
  ADD CONSTRAINT "lesson_records_disruption_res_check"
    CHECK ("disruption_resolution" IS NULL OR "disruption_resolution" IN ('PENDING_REVIEW', 'RESCHEDULED', 'PARTIAL_CREDIT', 'CONSUMED'));
--> statement-breakpoint

ALTER TABLE "skill_assessments"
  ADD CONSTRAINT "skill_assessments_rating_check"
    CHECK ("rating" BETWEEN 1 AND 5),
  ADD CONSTRAINT "skill_assessments_code_check"
    CHECK ("skill_code" IN ('STEERING', 'CLUTCH_CONTROL', 'GEAR_SHIFTING', 'BRAKING', 'PARKING', 'HILL_START', 'REVERSING', 'ROAD_AWARENESS', 'ROAD_SAFETY'));
