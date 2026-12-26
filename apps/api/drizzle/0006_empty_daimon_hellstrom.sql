CREATE TABLE "lesson_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lesson_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"attendance_status" varchar(24) NOT NULL,
	"outcome" varchar(24) NOT NULL,
	"elapsed_minutes" integer,
	"disruption_resolution" varchar(30),
	"topics_practised" text,
	"notes" text,
	"next_steps" text,
	"recorded_by_user_id" uuid,
	"override_reason" text,
	"overridden_by_user_id" uuid,
	"overridden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skill_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lesson_record_id" uuid NOT NULL,
	"skill_code" varchar(32) NOT NULL,
	"rating" integer NOT NULL,
	"comment" text
);
--> statement-breakpoint
ALTER TABLE "lesson_records" ADD CONSTRAINT "lesson_records_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_records" ADD CONSTRAINT "lesson_records_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_records" ADD CONSTRAINT "lesson_records_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_records" ADD CONSTRAINT "lesson_records_instructor_id_instructors_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."instructors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_records" ADD CONSTRAINT "lesson_records_recorded_by_user_id_users_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_records" ADD CONSTRAINT "lesson_records_overridden_by_user_id_users_id_fk" FOREIGN KEY ("overridden_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_assessments" ADD CONSTRAINT "skill_assessments_lesson_record_id_lesson_records_id_fk" FOREIGN KEY ("lesson_record_id") REFERENCES "public"."lesson_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_records_lesson_uidx" ON "lesson_records" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_records_learner_idx" ON "lesson_records" USING btree ("learner_id","created_at");--> statement-breakpoint
CREATE INDEX "lesson_records_branch_idx" ON "lesson_records" USING btree ("branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "skill_assessments_record_skill_uidx" ON "skill_assessments" USING btree ("lesson_record_id","skill_code");