-- Custom migration: allow OTHER_CHARGE line items on invoices (e.g., extra/miscellaneous charges).
-- Rollback plan (manual, privileged DBA only, once no OTHER_CHARGE rows exist):
--   ALTER TABLE "invoice_line_items" DROP CONSTRAINT IF EXISTS "invoice_lines_type_check";
--   ALTER TABLE "invoice_line_items"
--     ADD CONSTRAINT "invoice_lines_type_check"
--     CHECK ("line_type" IN ('SCHOOL_CHARGE', 'GOVT_RTO_FEE', 'MANUAL_LATE_FEE', 'DISCOUNT'));

ALTER TABLE "invoice_line_items"
  DROP CONSTRAINT IF EXISTS "invoice_lines_type_check";
--> statement-breakpoint

ALTER TABLE "invoice_line_items"
  ADD CONSTRAINT "invoice_lines_type_check"
  CHECK ("line_type" IN ('SCHOOL_CHARGE', 'GOVT_RTO_FEE', 'OTHER_CHARGE', 'MANUAL_LATE_FEE', 'DISCOUNT'));
