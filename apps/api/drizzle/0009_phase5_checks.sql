-- Custom migration: Phase 5 domain CHECK constraints (incl. BR-10 traffic fine evidence check).
-- Rollback plan (manual, privileged DBA only): drop named CHECK constraints below.

ALTER TABLE "vehicle_documents"
  ADD CONSTRAINT "vehicle_documents_type_check"
    CHECK ("document_type" IN ('INSURANCE', 'PUC', 'REGISTRATION', 'FITNESS', 'PERMIT', 'OTHER'));
--> statement-breakpoint

ALTER TABLE "maintenance_records"
  ADD CONSTRAINT "maintenance_records_type_check"
    CHECK ("maintenance_type" IN ('SERVICE', 'REPAIR', 'BREAKDOWN', 'INSPECTION', 'OTHER')),
  ADD CONSTRAINT "maintenance_records_cost_nonneg_check"
    CHECK ("cost_paise" >= 0),
  ADD CONSTRAINT "maintenance_records_downtime_nonneg_check"
    CHECK ("downtime_hours" IS NULL OR "downtime_hours" >= 0);
--> statement-breakpoint

ALTER TABLE "fuel_records"
  ADD CONSTRAINT "fuel_records_liters_positive_check"
    CHECK ("liters_ml" > 0),
  ADD CONSTRAINT "fuel_records_cost_nonneg_check"
    CHECK ("cost_paise" >= 0);
--> statement-breakpoint

ALTER TABLE "vehicle_incidents"
  ADD CONSTRAINT "vehicle_incidents_type_check"
    CHECK ("incident_type" IN ('BREAKDOWN_REPORT', 'ACCIDENT', 'DAMAGE', 'SAFETY_CONCERN', 'OTHER')),
  ADD CONSTRAINT "vehicle_incidents_severity_check"
    CHECK ("severity" IN ('LOW', 'MEDIUM', 'HIGH')),
  ADD CONSTRAINT "vehicle_incidents_status_check"
    CHECK ("status" IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED'));
--> statement-breakpoint

ALTER TABLE "traffic_fines"
  ADD CONSTRAINT "traffic_fines_amount_positive_check"
    CHECK ("amount_paise" > 0),
  ADD CONSTRAINT "traffic_fines_attribution_check"
    CHECK ("attribution_status" IN ('UNASSIGNED_UNDER_REVIEW', 'ATTRIBUTED', 'DISPUTED')),
  ADD CONSTRAINT "traffic_fines_payment_status_check"
    CHECK ("payment_status" IN ('UNPAID', 'PAID', 'DISPUTED', 'WAIVED')),
  ADD CONSTRAINT "traffic_fines_br10_evidence_check"
    CHECK (
      "attribution_status" <> 'ATTRIBUTED'
      OR ("attributed_instructor_id" IS NOT NULL AND "evidence_notes" IS NOT NULL AND length(trim("evidence_notes")) > 0)
    );
