CREATE TABLE "guardian_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"guardian_user_id" uuid NOT NULL,
	"relationship" varchar(40) NOT NULL,
	"can_view_schedule" boolean DEFAULT true NOT NULL,
	"can_view_progress" boolean DEFAULT true NOT NULL,
	"can_view_payments" boolean DEFAULT false NOT NULL,
	"consent_recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"consent_notes" text NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instructor_comp_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"approved_lessons_count" integer DEFAULT 0 NOT NULL,
	"approved_minutes" integer DEFAULT 0 NOT NULL,
	"computed_amount_paise" integer DEFAULT 0 NOT NULL,
	"adjustment_paise" integer DEFAULT 0 NOT NULL,
	"adjustment_reason" text,
	"status" varchar(20) DEFAULT 'DRAFT' NOT NULL,
	"approved_by_user_id" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instructor_comp_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"model" varchar(30) DEFAULT 'PER_LESSON' NOT NULL,
	"rate_paise" integer DEFAULT 0 NOT NULL,
	"policy_status" varchar(24) DEFAULT 'POLICY_PENDING' NOT NULL,
	"notes" text,
	"updated_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"recipient_user_id" uuid NOT NULL,
	"event_type" varchar(80) NOT NULL,
	"channel" varchar(20) DEFAULT 'IN_APP' NOT NULL,
	"title" varchar(160) NOT NULL,
	"message" text NOT NULL,
	"dedup_key" varchar(140) NOT NULL,
	"delivery_status" varchar(20) DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"last_error" text,
	"read_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rto_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"enrolment_id" uuid,
	"licence_status" varchar(24) DEFAULT 'NOT_APPLIED' NOT NULL,
	"ll_number" varchar(60),
	"application_date" date,
	"issue_date" date,
	"expiry_date" date,
	"form_assistance_status" varchar(24) DEFAULT 'NOT_STARTED' NOT NULL,
	"docs_collected" boolean DEFAULT false NOT NULL,
	"notes" text,
	"updated_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"rto_case_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"appointment_date" date NOT NULL,
	"appointment_time" varchar(8),
	"vehicle_id" uuid,
	"result" varchar(24) DEFAULT 'SCHEDULED' NOT NULL,
	"attempt_number" integer DEFAULT 1 NOT NULL,
	"feedback_requested" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "theory_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"learner_id" uuid,
	"submitted_by_user_id" uuid NOT NULL,
	"total_questions" integer NOT NULL,
	"correct_answers" integer NOT NULL,
	"score_percent" integer NOT NULL,
	"category_breakdown" jsonb NOT NULL,
	"answers_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "theory_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"category" varchar(32) NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb NOT NULL,
	"correct_option_index" integer NOT NULL,
	"explanation" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_guardian_user_id_users_id_fk" FOREIGN KEY ("guardian_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_comp_records" ADD CONSTRAINT "instructor_comp_records_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_comp_records" ADD CONSTRAINT "instructor_comp_records_instructor_id_instructors_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."instructors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_comp_records" ADD CONSTRAINT "instructor_comp_records_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_comp_rules" ADD CONSTRAINT "instructor_comp_rules_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_comp_rules" ADD CONSTRAINT "instructor_comp_rules_instructor_id_instructors_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."instructors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_comp_rules" ADD CONSTRAINT "instructor_comp_rules_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rto_cases" ADD CONSTRAINT "rto_cases_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rto_cases" ADD CONSTRAINT "rto_cases_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rto_cases" ADD CONSTRAINT "rto_cases_enrolment_id_enrolments_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."enrolments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rto_cases" ADD CONSTRAINT "rto_cases_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_appointments" ADD CONSTRAINT "test_appointments_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_appointments" ADD CONSTRAINT "test_appointments_rto_case_id_rto_cases_id_fk" FOREIGN KEY ("rto_case_id") REFERENCES "public"."rto_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_appointments" ADD CONSTRAINT "test_appointments_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_appointments" ADD CONSTRAINT "test_appointments_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_appointments" ADD CONSTRAINT "test_appointments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theory_attempts" ADD CONSTRAINT "theory_attempts_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theory_attempts" ADD CONSTRAINT "theory_attempts_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theory_attempts" ADD CONSTRAINT "theory_attempts_submitted_by_user_id_users_id_fk" FOREIGN KEY ("submitted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theory_questions" ADD CONSTRAINT "theory_questions_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theory_questions" ADD CONSTRAINT "theory_questions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "guardian_links_learner_idx" ON "guardian_links" USING btree ("learner_id");--> statement-breakpoint
CREATE INDEX "guardian_links_guardian_idx" ON "guardian_links" USING btree ("guardian_user_id");--> statement-breakpoint
CREATE INDEX "instructor_comp_records_instructor_idx" ON "instructor_comp_records" USING btree ("instructor_id","period_start");--> statement-breakpoint
CREATE UNIQUE INDEX "instructor_comp_rules_instructor_uidx" ON "instructor_comp_rules" USING btree ("instructor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_dedup_key_uidx" ON "notifications" USING btree ("dedup_key");--> statement-breakpoint
CREATE INDEX "notifications_recipient_created_idx" ON "notifications" USING btree ("recipient_user_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_status_idx" ON "notifications" USING btree ("delivery_status");--> statement-breakpoint
CREATE UNIQUE INDEX "rto_cases_branch_learner_uidx" ON "rto_cases" USING btree ("branch_id","learner_id");--> statement-breakpoint
CREATE INDEX "rto_cases_expiry_idx" ON "rto_cases" USING btree ("expiry_date");--> statement-breakpoint
CREATE INDEX "test_appointments_case_idx" ON "test_appointments" USING btree ("rto_case_id");--> statement-breakpoint
CREATE INDEX "test_appointments_date_idx" ON "test_appointments" USING btree ("appointment_date");--> statement-breakpoint
CREATE INDEX "theory_attempts_branch_idx" ON "theory_attempts" USING btree ("branch_id","created_at");--> statement-breakpoint
CREATE INDEX "theory_attempts_learner_idx" ON "theory_attempts" USING btree ("learner_id");--> statement-breakpoint
CREATE INDEX "theory_questions_branch_cat_idx" ON "theory_questions" USING btree ("branch_id","category");