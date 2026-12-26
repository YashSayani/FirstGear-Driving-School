# FirstGear — Database Design Baseline

## 1. Principles
Use PostgreSQL as the relational source of truth (subject to SRS confirmation). Model business relationships explicitly, enforce invariants in the database where possible, and use migrations for all schema changes.

This is a conceptual baseline, not a final executable schema. Confirm exact fields, cardinalities and retention rules against the SRS before migration generation.

## 2. Core entities

| Area | Candidate tables |
|---|---|
| Identity | `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `sessions` |
| Branch | `branches`, `user_branch_memberships` |
| Admissions | `enquiries`, `enquiry_followups`, `admissions` |
| People | `learners`, `parents`, `learner_parent_links`, `instructors` |
| Courses | `courses`, `course_packages`, `learner_enrollments` |
| Scheduling | `lessons`, `lesson_assignments`, `instructor_availability`, `instructor_leaves` |
| Fleet | `vehicles`, `vehicle_documents`, `maintenance_records`, `fuel_records`, `breakdown_reports` |
| Learning | `lesson_attendance`, `skill_assessments`, `learner_feedback` |
| Finance | `fee_plans`, `installments`, `payments`, `refunds`, `discounts`, `expenses` |
| Communication | `notifications`, `notification_attempts`, `notification_preferences` |
| Governance | `audit_logs`, `file_metadata`, `idempotency_records` |

## 3. Relationships (conceptual)
- A branch owns many branch-scoped learners, staff, vehicles and lessons.
- A learner may have one or more verified parent/guardian links, subject to business policy.
- A learner may have one or more enrolments over time.
- An enrolment references a course/package and may have a fee plan.
- A fee plan has one or more installments.
- An installment may be settled by one or more payment allocations if partial payments are supported.
- A payment may have zero or more refund records, with cumulative refunds bounded by captured amount.
- A lesson has a learner, instructor and vehicle assignment according to the approved lesson model.
- A lesson may have attendance and progress assessment records.
- Audit records reference the actor and target where possible, while preserving history if a target is later archived.

## 4. Data integrity
Use:
- Primary keys (UUIDs are a reasonable default; confirm conventions).
- Foreign keys for relationships.
- `NOT NULL` for mandatory values.
- Unique constraints for natural/business identifiers where appropriate.
- Check constraints for non-negative amounts and valid ranges.
- Explicit currency and integer minor units (for example paise) or a carefully chosen fixed-precision numeric type; never use floating point for money.
- Timestamps stored consistently (typically UTC) and displayed in the user's local timezone.
- Indexes for common joins, filters, status/date queries and foreign keys.

Do not rely solely on application validation for critical invariants.

## 5. Scheduling integrity
Define the exact meaning of lesson time intervals and overlap. Use half-open intervals (`start < other_end AND end > other_start`) consistently. Prevent overlapping active assignments for the same instructor or vehicle using transaction-safe logic and, where suitable, PostgreSQL exclusion constraints. Test concurrent booking attempts.

## 6. Finance integrity
- Preserve immutable payment events/records.
- Separate payment intent/order, gateway event, captured payment, allocation and refund concepts where required by the provider and business workflow.
- Store gateway transaction IDs with unique constraints.
- Store amount and currency explicitly.
- Use transactions for payment allocation and balance updates.
- Make webhook processing idempotent.
- Never calculate a financial balance from client-provided values.
- Maintain a ledger or auditable transaction history sufficient to reconstruct balances.
- Record installment due-date extensions as history (old date, new date, actor, reason, timestamp).
- Record manual late fees/discounts as explicit adjustments with actor and reason.

## 7. Multi-branch readiness
- Create and seed the initial branch.
- Add `branch_id` to branch-owned records.
- Use composite uniqueness where uniqueness is branch-scoped (for example `(branch_id, code)`).
- Ensure every repository query includes the authorized branch scope.
- Define global versus branch-specific reference data.
- Test that changing a client-supplied branch ID cannot reveal or mutate another branch's data.

## 8. Deletion and retention
Prefer archival/soft deletion for operational records where history matters. Financial and audit records should not be hard-deleted through normal application workflows. Define retention and anonymization policies before production. Foreign-key cascade deletion must be deliberate and reviewed.

## 9. Migrations
- Use versioned migrations.
- Review generated SQL.
- Include indexes and constraints.
- Plan safe rollout for large tables.
- Back up before risky production migrations.
- Define rollback or forward-fix strategy.
- Never modify production schema manually without a tracked migration.

## 10. Required design outputs before coding
1. ER diagram with cardinalities.
2. Data dictionary for each table and field.
3. Constraints and indexes list.
4. State/status definitions.
5. Branch-scope classification for every table.
6. Retention/deletion policy.
7. Migration and seed-data plan.
