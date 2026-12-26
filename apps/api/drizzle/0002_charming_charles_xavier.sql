CREATE TABLE "course_entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"entitlement_type" varchar(30) NOT NULL,
	"quantity" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"code" varchar(40) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"vehicle_category" varchar(24) NOT NULL,
	"base_price_paise" integer NOT NULL,
	"lesson_duration_minutes" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"document_type" varchar(40) NOT NULL,
	"original_filename" varchar(255) NOT NULL,
	"storage_key" varchar(120) NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"size_bytes" integer NOT NULL,
	"status" varchar(24) DEFAULT 'PENDING' NOT NULL,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"uploaded_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"full_name" varchar(120) NOT NULL,
	"phone" varchar(24) NOT NULL,
	"preferred_contact_method" varchar(40),
	"source" varchar(24) NOT NULL,
	"interested_course_id" uuid,
	"vehicle_category" varchar(24),
	"preferred_schedule" varchar(160),
	"pickup_required" boolean DEFAULT false NOT NULL,
	"notes" text,
	"status" varchar(24) DEFAULT 'NEW' NOT NULL,
	"assigned_staff_user_id" uuid,
	"follow_up_date" date,
	"converted_learner_id" uuid,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enquiry_followups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enquiry_id" uuid NOT NULL,
	"staff_user_id" uuid,
	"outcome" varchar(200) NOT NULL,
	"notes" text,
	"next_follow_up_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrolments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"source_enquiry_id" uuid,
	"course_code_snapshot" varchar(40) NOT NULL,
	"course_name_snapshot" varchar(120) NOT NULL,
	"vehicle_category_snapshot" varchar(24) NOT NULL,
	"agreed_price_paise" integer NOT NULL,
	"lesson_duration_minutes_snapshot" integer NOT NULL,
	"status" varchar(24) DEFAULT 'ACTIVE' NOT NULL,
	"enrolment_form_accepted_at" timestamp with time zone,
	"enrolment_form_accepted_by_user_id" uuid,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entitlement_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"enrolment_id" uuid NOT NULL,
	"entitlement_type" varchar(30) NOT NULL,
	"delta" integer NOT NULL,
	"reason" varchar(80) NOT NULL,
	"reference_type" varchar(40),
	"reference_id" varchar(120),
	"idempotency_key" varchar(120),
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instructors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"employment_status" varchar(24) DEFAULT 'ACTIVE' NOT NULL,
	"shift" varchar(24) NOT NULL,
	"vehicle_categories" jsonb NOT NULL,
	"qualifications" text,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"user_id" uuid,
	"learner_code" varchar(32) NOT NULL,
	"full_name" varchar(120) NOT NULL,
	"phone" varchar(24) NOT NULL,
	"email" varchar(254),
	"date_of_birth" date,
	"address" text,
	"emergency_contact_name" varchar(120),
	"emergency_contact_phone" varchar(24),
	"pickup_required" boolean DEFAULT false NOT NULL,
	"pickup_address" text,
	"pickup_notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course_entitlements" ADD CONSTRAINT "course_entitlements_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_interested_course_id_courses_id_fk" FOREIGN KEY ("interested_course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_assigned_staff_user_id_users_id_fk" FOREIGN KEY ("assigned_staff_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_converted_learner_id_learners_id_fk" FOREIGN KEY ("converted_learner_id") REFERENCES "public"."learners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiry_followups" ADD CONSTRAINT "enquiry_followups_enquiry_id_enquiries_id_fk" FOREIGN KEY ("enquiry_id") REFERENCES "public"."enquiries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiry_followups" ADD CONSTRAINT "enquiry_followups_staff_user_id_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_source_enquiry_id_enquiries_id_fk" FOREIGN KEY ("source_enquiry_id") REFERENCES "public"."enquiries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_enrolment_form_accepted_by_user_id_users_id_fk" FOREIGN KEY ("enrolment_form_accepted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_ledger" ADD CONSTRAINT "entitlement_ledger_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_ledger" ADD CONSTRAINT "entitlement_ledger_enrolment_id_enrolments_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."enrolments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_ledger" ADD CONSTRAINT "entitlement_ledger_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructors" ADD CONSTRAINT "instructors_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructors" ADD CONSTRAINT "instructors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "learners_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "learners_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "course_entitlements_course_type_uidx" ON "course_entitlements" USING btree ("course_id","entitlement_type");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_branch_code_uidx" ON "courses" USING btree ("branch_id","code");--> statement-breakpoint
CREATE INDEX "courses_branch_active_idx" ON "courses" USING btree ("branch_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "documents_storage_key_uidx" ON "documents" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "documents_branch_learner_idx" ON "documents" USING btree ("branch_id","learner_id");--> statement-breakpoint
CREATE INDEX "documents_status_idx" ON "documents" USING btree ("status");--> statement-breakpoint
CREATE INDEX "enquiries_branch_status_idx" ON "enquiries" USING btree ("branch_id","status");--> statement-breakpoint
CREATE INDEX "enquiries_branch_phone_idx" ON "enquiries" USING btree ("branch_id","phone");--> statement-breakpoint
CREATE INDEX "enquiries_converted_learner_idx" ON "enquiries" USING btree ("converted_learner_id");--> statement-breakpoint
CREATE INDEX "enquiry_followups_enquiry_idx" ON "enquiry_followups" USING btree ("enquiry_id");--> statement-breakpoint
CREATE INDEX "enrolments_branch_learner_idx" ON "enrolments" USING btree ("branch_id","learner_id");--> statement-breakpoint
CREATE INDEX "enrolments_status_idx" ON "enrolments" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "entitlement_ledger_idempotency_uidx" ON "entitlement_ledger" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "entitlement_ledger_enrolment_type_idx" ON "entitlement_ledger" USING btree ("enrolment_id","entitlement_type");--> statement-breakpoint
CREATE UNIQUE INDEX "instructors_user_uidx" ON "instructors" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "instructors_branch_active_idx" ON "instructors" USING btree ("branch_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "learners_branch_code_uidx" ON "learners" USING btree ("branch_id","learner_code");--> statement-breakpoint
CREATE INDEX "learners_branch_phone_idx" ON "learners" USING btree ("branch_id","phone");--> statement-breakpoint
CREATE INDEX "learners_branch_active_idx" ON "learners" USING btree ("branch_id","is_active");