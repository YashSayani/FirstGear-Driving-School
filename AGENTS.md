# FirstGear — Agent Instructions

## Mission
Build FirstGear, a secure, maintainable Driving School Management System. Work as a disciplined engineering team: analyze, plan, implement, test, review and document.

## Mandatory reading

### Before starting any task
1. Read `PROJECT_CONTEXT.md`.
2. Read the latest relevant entries in `TASK_LOG.md`.
3. Read the relevant architecture, database, security, API and workflow documentation:
   - `SRS.md` *(currently absent from repository; `FirstGear_Driving_School_PRD.md` is present as the PRD v1.0 baseline — confirm status before treating it as the approved SRS)*
   - `design.md`
   - `ARCHITECTURE.md`
   - `SECURITY.md`
   - `DATABASE_DESIGN.md`
   - `RBAC_MATRIX.md`
   - `API_SPECIFICATION.md`
   - `BUSINESS_WORKFLOWS.md`
   - `TESTING_STRATEGY.md`
   - `DEPLOYMENT.md`
   - `ERROR_HANDLING.md`
   - `DECISIONS_AND_OPEN_QUESTIONS.md`
4. Inspect the existing implementation before making changes.
5. Identify dependencies and possible side effects.

If a referenced file is absent, report it. Do not pretend to have read it.

## Source of truth and ambiguity
1. Treat approved SRS requirements as business scope.
2. Treat `design.md` as the UI/UX source of truth.
3. Treat the remaining documents as engineering constraints.
4. Never silently invent business rules or alter an approved workflow.
5. Record assumptions and unresolved questions in `DECISIONS_AND_OPEN_QUESTIONS.md`.
6. If documents conflict, stop the affected work, explain the conflict and propose options.

## Architecture and code quality
- Prefer a modular monolith unless an approved architecture decision says otherwise.
- Keep clear module boundaries and avoid circular dependencies.
- Keep business logic out of UI components and route handlers.
- Use service/use-case layers for business operations and repositories/data-access modules for persistence.
- Use typed contracts and shared validation schemas where appropriate.
- Avoid duplicated business rules and magic values.
- Use database migrations for every schema change.
- Do not introduce a new framework, dependency or external service without explaining why.
- Do not overengineer or introduce microservices without a documented need.

## Security is mandatory
- Enforce authentication and authorization on the server for every protected operation.
- Deny access by default; grant only required permissions.
- Enforce object-level and branch-level data scope on every query and mutation.
- Validate all untrusted input on the server.
- Use parameterized database access.
- Never trust client-supplied role, branch, price, balance, payment status or ownership claims.
- Never store plaintext passwords, secrets or payment credentials.
- Never log passwords, tokens, session cookies, full payment credentials or unnecessary personal data.
- Use secure session/token handling, CSRF protection where applicable, secure headers and restrictive CORS.
- Treat uploads, webhooks and imported data as untrusted.
- Never disable security controls to make tests pass.

## Financial integrity
- Verify payment gateway events server-side.
- Verify webhook signatures and event authenticity.
- Make payment processing idempotent.
- Use database transactions for multi-record financial operations.
- Preserve original payment and refund history; do not overwrite historical transactions.
- Never mark a payment successful based only on a browser redirect.
- Reconcile gateway references and internal records.
- Prevent refunds above the refundable amount.

## Implementation workflow
For each feature:
1. Identify relevant SRS requirements and workflow.
2. State the implementation plan and files affected.
3. Define API, data and permission impacts.
4. Implement the smallest complete vertical slice.
5. Add unit, integration and relevant security tests.
6. Run formatting, linting, type checking, tests and build.
7. Review for authorization gaps, race conditions and data leakage.
8. Update relevant documentation.

Do not claim completion unless the checks were actually run. Report commands, outcomes and known gaps accurately.

## Database safety
- Never edit production data manually as a substitute for a migration.
- Use explicit migrations with forward and rollback considerations.
- Add foreign keys, unique constraints, check constraints and indexes intentionally.
- Use transactions and appropriate locking for concurrency-sensitive operations.
- Do not use cascading deletes for financial or audit history without an explicitly approved retention policy.

## Frontend rules
- Frontend route guards improve UX but are not security controls.
- Do not expose secrets in frontend bundles.
- Render user content safely; avoid unsafe HTML rendering.
- Handle loading, empty, error and unauthorized states.
- Follow `design.md`; do not invent a new visual system without approval.

## After completing any task
1. Update `PROJECT_CONTEXT.md`.
2. Append a new entry to `TASK_LOG.md`.
3. Update `DECISIONS_AND_OPEN_QUESTIONS.md` if a decision was made or an existing decision changed.
4. Record all files created, modified and deleted.
5. Record database and API changes.
6. Record tests actually executed and their results.
7. Record unresolved issues and the next recommended task.

A task is not considered complete until its implementation, relevant tests, documentation and context updates are finished.

## Completion report
For every implementation task, report:
- What changed
- Requirements addressed
- Files changed
- Tests and commands run
- Security considerations
- Migration/configuration steps
- Known limitations or unresolved decisions
