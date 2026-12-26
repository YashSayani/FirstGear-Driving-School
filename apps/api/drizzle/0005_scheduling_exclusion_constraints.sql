-- Custom migration: Phase 3 PostgreSQL exclusion constraints preventing overlapping active bookings (BR-02).
-- Uses half-open tstzrange [starts_at, ends_at) so adjacent back-to-back lessons are allowed.
-- Rollback plan (manual, privileged DBA only):
--   ALTER TABLE "lessons" DROP CONSTRAINT IF EXISTS "lessons_no_instructor_overlap";
--   ALTER TABLE "lessons" DROP CONSTRAINT IF EXISTS "lessons_no_vehicle_overlap";
--   ALTER TABLE "lessons" DROP CONSTRAINT IF EXISTS "lessons_no_learner_overlap";
--   DROP TRIGGER IF EXISTS lesson_events_prevent_mutation ON "lesson_events";
--   DROP FUNCTION IF EXISTS prevent_lesson_events_mutation();

CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint

ALTER TABLE "vehicles"
  ADD CONSTRAINT "vehicles_category_check" CHECK ("vehicle_category" IN ('TWO_WHEELER', 'CAR')),
  ADD CONSTRAINT "vehicles_status_check" CHECK ("status" IN ('AVAILABLE', 'ASSIGNED', 'MAINTENANCE', 'BREAKDOWN', 'INACTIVE'));
--> statement-breakpoint

ALTER TABLE "instructor_availability"
  ADD CONSTRAINT "instructor_availability_day_check" CHECK ("day_of_week" BETWEEN 0 AND 6),
  ADD CONSTRAINT "instructor_availability_range_check" CHECK ("start_time" < "end_time");
--> statement-breakpoint

ALTER TABLE "instructor_leaves"
  ADD CONSTRAINT "instructor_leaves_range_check" CHECK ("ends_at" > "starts_at");
--> statement-breakpoint

ALTER TABLE "lessons"
  ADD CONSTRAINT "lessons_range_check" CHECK ("ends_at" > "starts_at"),
  ADD CONSTRAINT "lessons_status_check" CHECK ("status" IN ('SCHEDULED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'DISRUPTED')),
  ADD CONSTRAINT "lessons_entitlement_type_check" CHECK ("entitlement_type" IN ('PRACTICAL', 'THEORY', 'SIMULATOR', 'LICENCE_ASSISTANCE'));
--> statement-breakpoint

ALTER TABLE "lessons"
  ADD CONSTRAINT "lessons_no_instructor_overlap"
  EXCLUDE USING gist (
    "instructor_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" IN ('SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'));
--> statement-breakpoint

ALTER TABLE "lessons"
  ADD CONSTRAINT "lessons_no_vehicle_overlap"
  EXCLUDE USING gist (
    "vehicle_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" IN ('SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'));
--> statement-breakpoint

ALTER TABLE "lessons"
  ADD CONSTRAINT "lessons_no_learner_overlap"
  EXCLUDE USING gist (
    "learner_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" IN ('SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'));
--> statement-breakpoint

CREATE OR REPLACE FUNCTION prevent_lesson_events_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'lesson_events is append-only; UPDATE and DELETE operations are prohibited';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER lesson_events_prevent_mutation
  BEFORE UPDATE OR DELETE ON "lesson_events"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_lesson_events_mutation();
