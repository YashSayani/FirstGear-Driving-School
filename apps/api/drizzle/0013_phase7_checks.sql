-- Custom migration: Phase 7 domain CHECK constraints (RTO, Theory, Notifications, Compensation, Guardian Links).
-- Rollback plan (manual, privileged DBA only): drop CHECK constraints below.

ALTER TABLE "rto_cases"
  ADD CONSTRAINT "rto_cases_licence_status_check" CHECK ("licence_status" IN ('NOT_APPLIED', 'APPLIED', 'ISSUED', 'EXPIRED')),
  ADD CONSTRAINT "rto_cases_form_assistance_check" CHECK ("form_assistance_status" IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'));
--> statement-breakpoint

ALTER TABLE "test_appointments"
  ADD CONSTRAINT "test_appointments_result_check" CHECK ("result" IN ('NOT_SCHEDULED', 'SCHEDULED', 'PASSED', 'FAILED', 'RESCHEDULED', 'UNKNOWN')),
  ADD CONSTRAINT "test_appointments_attempt_positive_check" CHECK ("attempt_number" > 0);
--> statement-breakpoint

ALTER TABLE "theory_questions"
  ADD CONSTRAINT "theory_questions_category_check" CHECK ("category" IN ('ROAD_SIGNS', 'TRAFFIC_RULES', 'SAFETY', 'SIGNALS')),
  ADD CONSTRAINT "theory_questions_correct_idx_check" CHECK ("correct_option_index" BETWEEN 0 AND 3);
--> statement-breakpoint

ALTER TABLE "theory_attempts"
  ADD CONSTRAINT "theory_attempts_counts_check" CHECK ("total_questions" > 0 AND "correct_answers" >= 0 AND "correct_answers" <= "total_questions"),
  ADD CONSTRAINT "theory_attempts_score_check" CHECK ("score_percent" BETWEEN 0 AND 100);
--> statement-breakpoint

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_channel_check" CHECK ("channel" IN ('IN_APP', 'EMAIL', 'SMS', 'WHATSAPP')),
  ADD CONSTRAINT "notifications_status_check" CHECK ("delivery_status" IN ('PENDING', 'SENT', 'FAILED', 'READ')),
  ADD CONSTRAINT "notifications_attempts_check" CHECK ("attempts" >= 0 AND "max_attempts" >= 1);
--> statement-breakpoint

ALTER TABLE "instructor_comp_rules"
  ADD CONSTRAINT "comp_rules_model_check" CHECK ("model" IN ('PER_LESSON', 'HOURLY', 'FIXED_SALARY_PENDING')),
  ADD CONSTRAINT "comp_rules_rate_nonneg_check" CHECK ("rate_paise" >= 0),
  ADD CONSTRAINT "comp_rules_policy_status_check" CHECK ("policy_status" IN ('POLICY_PENDING', 'CONFIGURED'));
--> statement-breakpoint

ALTER TABLE "instructor_comp_records"
  ADD CONSTRAINT "comp_records_period_check" CHECK ("period_end" >= "period_start"),
  ADD CONSTRAINT "comp_records_counts_nonneg_check" CHECK ("approved_lessons_count" >= 0 AND "approved_minutes" >= 0 AND "computed_amount_paise" >= 0),
  ADD CONSTRAINT "comp_records_status_check" CHECK ("status" IN ('DRAFT', 'APPROVED', 'PAID'));
