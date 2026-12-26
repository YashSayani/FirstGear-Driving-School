-- Custom migration: Phase 2 domain CHECK constraints and append-only entitlement_ledger trigger.
-- Rollback plan (manual, privileged DBA only):
--   DROP TRIGGER IF EXISTS entitlement_ledger_prevent_mutation ON "entitlement_ledger";
--   DROP FUNCTION IF EXISTS prevent_entitlement_ledger_mutation();
--   (Then drop named CHECK constraints below.)

ALTER TABLE "courses"
  ADD CONSTRAINT "courses_base_price_nonneg_check" CHECK ("base_price_paise" >= 0),
  ADD CONSTRAINT "courses_duration_positive_check" CHECK ("lesson_duration_minutes" > 0),
  ADD CONSTRAINT "courses_vehicle_category_check" CHECK ("vehicle_category" IN ('TWO_WHEELER', 'CAR'));
--> statement-breakpoint

ALTER TABLE "course_entitlements"
  ADD CONSTRAINT "course_entitlements_quantity_positive_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "course_entitlements_type_check" CHECK ("entitlement_type" IN ('PRACTICAL', 'THEORY', 'SIMULATOR', 'LICENCE_ASSISTANCE'));
--> statement-breakpoint

ALTER TABLE "instructors"
  ADD CONSTRAINT "instructors_employment_status_check" CHECK ("employment_status" IN ('ACTIVE', 'ON_LEAVE', 'INACTIVE')),
  ADD CONSTRAINT "instructors_shift_check" CHECK ("shift" IN ('MORNING', 'EVENING', 'BOTH'));
--> statement-breakpoint

ALTER TABLE "enquiries"
  ADD CONSTRAINT "enquiries_source_check" CHECK ("source" IN ('CALL', 'WALK_IN', 'WHATSAPP', 'WEB', 'OTHER')),
  ADD CONSTRAINT "enquiries_status_check" CHECK ("status" IN ('NEW', 'CONTACTED', 'TRIAL_REQUESTED', 'TRIAL_SCHEDULED', 'CONVERTED', 'LOST')),
  ADD CONSTRAINT "enquiries_vehicle_category_check" CHECK ("vehicle_category" IS NULL OR "vehicle_category" IN ('TWO_WHEELER', 'CAR'));
--> statement-breakpoint

ALTER TABLE "enrolments"
  ADD CONSTRAINT "enrolments_price_nonneg_check" CHECK ("agreed_price_paise" >= 0),
  ADD CONSTRAINT "enrolments_duration_positive_check" CHECK ("lesson_duration_minutes_snapshot" > 0),
  ADD CONSTRAINT "enrolments_status_check" CHECK ("status" IN ('ACTIVE', 'COMPLETED', 'CANCELLED'));
--> statement-breakpoint

ALTER TABLE "entitlement_ledger"
  ADD CONSTRAINT "entitlement_ledger_delta_nonzero_check" CHECK ("delta" <> 0),
  ADD CONSTRAINT "entitlement_ledger_type_check" CHECK ("entitlement_type" IN ('PRACTICAL', 'THEORY', 'SIMULATOR', 'LICENCE_ASSISTANCE'));
--> statement-breakpoint

ALTER TABLE "documents"
  ADD CONSTRAINT "documents_size_positive_check" CHECK ("size_bytes" > 0 AND "size_bytes" <= 5242880),
  ADD CONSTRAINT "documents_status_check" CHECK ("status" IN ('PENDING', 'VERIFIED', 'REJECTED')),
  ADD CONSTRAINT "documents_type_check" CHECK ("document_type" IN ('ID_PROOF', 'ADDRESS_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'SIGNED_ENROLMENT_FORM', 'OTHER')),
  ADD CONSTRAINT "documents_mime_check" CHECK ("mime_type" IN ('application/pdf', 'image/jpeg', 'image/png'));
--> statement-breakpoint

CREATE OR REPLACE FUNCTION prevent_entitlement_ledger_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'entitlement_ledger is append-only; UPDATE and DELETE operations are prohibited';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER entitlement_ledger_prevent_mutation
  BEFORE UPDATE OR DELETE ON "entitlement_ledger"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_entitlement_ledger_mutation();
