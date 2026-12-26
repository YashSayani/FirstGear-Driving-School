-- Custom migration: Phase 6 financial immutability triggers (BR-07) and CHECK constraints.
-- Rollback plan (manual, privileged DBA only): drop triggers/functions and CHECK constraints below.

ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_subtotal_nonneg_check" CHECK ("subtotal_paise" >= 0),
  ADD CONSTRAINT "invoices_tax_nonneg_check" CHECK ("tax_paise" >= 0),
  ADD CONSTRAINT "invoices_total_nonneg_check" CHECK ("total_paise" >= 0),
  ADD CONSTRAINT "invoices_total_reconcile_check" CHECK ("total_paise" = "subtotal_paise" + "tax_paise");
--> statement-breakpoint

ALTER TABLE "invoice_line_items"
  ADD CONSTRAINT "invoice_lines_type_check" CHECK ("line_type" IN ('SCHOOL_CHARGE', 'GOVT_RTO_FEE', 'MANUAL_LATE_FEE', 'DISCOUNT')),
  ADD CONSTRAINT "invoice_lines_amount_positive_check" CHECK ("amount_paise" > 0),
  ADD CONSTRAINT "invoice_lines_tax_bps_check" CHECK ("tax_rate_bps" BETWEEN 0 AND 5000),
  ADD CONSTRAINT "invoice_lines_tax_nonneg_check" CHECK ("tax_paise" >= 0);
--> statement-breakpoint

ALTER TABLE "installments"
  ADD CONSTRAINT "installments_seq_positive_check" CHECK ("sequence_no" > 0),
  ADD CONSTRAINT "installments_amount_positive_check" CHECK ("amount_paise" > 0);
--> statement-breakpoint

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount_positive_check" CHECK ("amount_paise" > 0),
  ADD CONSTRAINT "payments_method_check" CHECK ("method" IN ('CASH', 'CARD', 'UPI', 'OTHER'));
--> statement-breakpoint

ALTER TABLE "refunds"
  ADD CONSTRAINT "refunds_amount_positive_check" CHECK ("amount_paise" > 0);
--> statement-breakpoint

CREATE OR REPLACE FUNCTION prevent_financial_record_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is immutable financial history; UPDATE and DELETE are prohibited (use reversal/refund records)', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER payments_prevent_mutation
  BEFORE UPDATE OR DELETE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_mutation();
--> statement-breakpoint

CREATE TRIGGER refunds_prevent_mutation
  BEFORE UPDATE OR DELETE ON "refunds"
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_mutation();
--> statement-breakpoint

CREATE TRIGGER installment_extensions_prevent_mutation
  BEFORE UPDATE OR DELETE ON "installment_extensions"
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_mutation();
