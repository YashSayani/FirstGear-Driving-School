# FirstGear — System Architecture

## 1. Architectural goals
- Secure handling of learner, parent, staff, vehicle and financial data.
- Maintainable modules with explicit ownership.
- Strong relational integrity for scheduling and finance.
- Responsive user experience based on `design.md`.
- Single-branch launch with a deliberate path to multi-branch operation.
- Operational simplicity and observability.

## 2. Recommended baseline
Use a **modular monolith** initially. A single deployable backend with well-separated modules is simpler to develop, test and operate than premature microservices.

Confirmed core stack (DEC-001, 2026-12-26):
- Language: **TypeScript** (strict mode, frontend & backend — improves compile-time safety; must still be paired with runtime schema validation)
- Frontend: **React** (with TypeScript)
- Backend: **Node.js with Express** (with TypeScript)
- Database: **PostgreSQL**

Remaining baseline items to confirm before Phase 1 implementation:
- API: REST, versioned (for example `/api/v1`)
- Authentication: secure server-managed session or carefully implemented token strategy
- Validation: runtime schema-based server validation (e.g., Zod/Valibot/Ajv — not yet selected)
- Testing: unit, integration and browser-based end-to-end tests

Do not assume a specific ORM, hosting provider, payment gateway, validation library, testing stack, or cloud storage provider until selected.

## 3. Logical architecture

```mermaid
flowchart TD
  U[Admin / Receptionist / Instructor / Learner / Parent] --> FE[React Web Application]
  FE --> API[HTTPS REST API]
  API --> AUTH[Authentication and Authorization]
  API --> APP[Application / Use-case Layer]
  APP --> MOD[Domain Modules]
  MOD --> DB[(PostgreSQL)]
  MOD --> PAY[Payment Gateway Adapter]
  MOD --> MSG[Notification Adapter]
  MOD --> FILE[Private File Storage]
  API --> OBS[Audit, Logs and Monitoring]
```

## 4. Module boundaries
Each module owns its business rules and data access. Cross-module operations should use explicit service interfaces or application use cases.

| Module | Responsibilities |
|---|---|
| Identity & Access | Users, credentials, sessions, roles, permissions |
| Branches | Branch configuration and data scope |
| Enquiries & Admissions | Prospects, follow-ups, admission lifecycle |
| Learners & Parents | Learner profiles and verified parent links |
| Courses | Course definitions, pricing and packages |
| Scheduling | Lessons, availability, rescheduling and conflicts |
| Instructors | Instructor profiles, leave, attendance and compensation inputs |
| Fleet | Vehicles, documents, fuel, maintenance and breakdowns |
| Attendance & Progress | Lesson attendance, skill assessments and feedback |
| Finance | Fee plans, installments, payments, discounts and refunds |
| Notifications | Templates, preferences, delivery attempts and status |
| Reporting | Authorized operational and financial reporting |
| Audit | Append-oriented record of sensitive actions |

## 5. Layering
Recommended request path:

`HTTP route → authentication → authorization/data-scope policy → request validation → application use case → domain rules → repository → PostgreSQL`

- Routes should remain thin.
- Use cases coordinate transactions and modules.
- Domain rules should be testable without HTTP.
- Repositories should not decide authorization; the application layer must pass an authorized scope.
- Responses should use explicit DTOs; never serialize database models blindly.

## 6. Multi-branch readiness
The first deployment may contain one branch, but branch ownership should be modelled from the start.

- Create a `branches` table and a configured initial branch.
- Add `branch_id` to branch-owned records where applicable.
- Resolve the user's permitted branch scope on the server.
- Never trust a branch ID supplied by the browser as proof of access.
- Enforce branch scope in reads, updates, exports and background jobs.
- Define whether selected shared data (for example course templates) is global or branch-specific.
- Consider PostgreSQL row-level security only as an additional defence, not a replacement for application authorization.

## 7. Consistency and concurrency
Use database transactions for operations spanning related records. For scheduling, enforce conflict prevention at the database/application level; checking availability only in the UI is insufficient.

For high-contention operations:
- Use appropriate unique/exclusion constraints where feasible.
- Use transactions and row locks or serializable strategies where justified.
- Retry only safe, idempotent operations.
- Test concurrent booking and payment events.

## 8. External integrations
Wrap payment, email/SMS and file storage providers behind adapters. Keep provider-specific code out of domain modules. Use timeouts, bounded retries, idempotency and observable failure states.

## 9. Background work
Use a durable job mechanism if reminders, document-expiry alerts or webhook processing require asynchronous execution. Jobs must be idempotent, retryable and observable. Do not rely on an in-memory timer for business-critical reminders.

## 10. Architecture decision records
Record significant choices (authentication model, ORM, payment provider, hosting, file storage, queue, tenancy strategy) with context, options, decision, consequences and date. Do not silently change an architectural decision.
