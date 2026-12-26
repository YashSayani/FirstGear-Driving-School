# FirstGear — Testing Strategy

## 1. Objectives
Verify business correctness, security boundaries, data integrity, usability and operational resilience. Tests must validate denied access as rigorously as permitted access.

## 2. Test layers
- Unit: domain rules, validators, calculations and state transitions.
- Integration: services, repositories, PostgreSQL transactions and external adapters.
- API: authentication, authorization, validation, status codes and response contracts.
- UI/component: rendering, forms, loading/error/empty states and accessibility.
- E2E: critical workflows across roles.
- Security: access control, injection, session, upload, webhook and abuse cases.
- Operational: migrations, backup restoration, logging and deployment smoke tests.

## 3. Critical security tests
- Unauthenticated caller cannot access protected endpoints.
- Learner cannot read or mutate another learner's records by changing an ID.
- Parent cannot access an unlinked learner.
- Instructor cannot access unassigned learners or lessons.
- Receptionist cannot assign roles or perform admin-only finance actions.
- A user cannot change their own role, branch scope or permission through mass assignment.
- Cross-branch reads, writes, searches, counts and exports are denied.
- Private documents cannot be downloaded without authorization.
- Rate limits apply to login, password reset and sensitive endpoints.
- Error responses do not leak stack traces or sensitive internals.

## 4. Financial tests
- Browser redirect alone never marks a payment successful.
- Invalid webhook signature is rejected.
- Duplicate webhook does not duplicate payment or allocation.
- Wrong amount, currency, merchant or reference is rejected/quarantined.
- Out-of-order events do not regress a final payment state.
- Refund cannot exceed refundable captured amount.
- Offline payment requires permission and produces an audit event.
- Due-date extension preserves original date, actor and reason.
- Balance is reconstructed from trusted records and adjustments.

## 5. Scheduling tests
- Same instructor cannot have overlapping active lessons.
- Same vehicle cannot have overlapping active lessons.
- Concurrent requests for the same resource/time cannot both succeed.
- Cancelled lessons release availability correctly.
- Rescheduling preserves history and sends only appropriate notifications.
- Branch, instructor, vehicle and learner eligibility are validated server-side.

## 6. Data integrity tests
- Foreign-key and unique constraints behave as intended.
- Transaction failure rolls back all related writes.
- Soft-deleted/archived records follow documented visibility rules.
- Migrations work from an empty database and from the previous supported version.
- Backup restoration is periodically tested.

## 7. Test data
Use synthetic data. Do not copy production learner, parent, staff or payment data into development/test without formal approval and safeguards. Reset test data predictably and isolate test credentials.

## 8. Release gates
Do not release if:
- Critical workflow tests fail.
- Authorization or branch-isolation tests fail.
- Financial idempotency/integrity tests fail.
- A migration is unreviewed or destructive without an approved plan.
- Secrets are present in the repository or build artifacts.
- Critical/high exploitable vulnerabilities remain unmitigated.
- Backup restoration has not been demonstrated for a production launch.

## 9. Test reporting
Report test name, environment, command, result, failures, skipped tests and known coverage gaps. Never report tests as passed unless they were executed.
