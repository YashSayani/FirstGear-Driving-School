-- Custom migration: audit log immutability and domain check constraints.
-- Rollback plan (manual, privileged DBA only):
--   DROP TRIGGER IF EXISTS audit_logs_prevent_mutation ON "audit_logs";
--   DROP FUNCTION IF EXISTS prevent_audit_log_mutation();
--   ALTER TABLE "audit_logs" DROP CONSTRAINT IF EXISTS "audit_logs_outcome_check";
--   ALTER TABLE "school_settings" DROP CONSTRAINT IF EXISTS "school_settings_status_check";

ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_outcome_check"
  CHECK ("outcome" IN ('SUCCESS', 'FAILURE', 'DENIED'));
--> statement-breakpoint

ALTER TABLE "school_settings"
  ADD CONSTRAINT "school_settings_status_check"
  CHECK ("status" IN ('PENDING_POLICY', 'CONFIRMED'));
--> statement-breakpoint

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE operations are prohibited';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER audit_logs_prevent_mutation
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();
