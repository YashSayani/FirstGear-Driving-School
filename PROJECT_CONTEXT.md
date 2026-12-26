# FirstGear — Project Context

> **Last updated:** 2026-12-26  
> **Document role:** Central, continuously maintained source of truth for actual project implementation status.  
> **Rule:** Documentation requirements are **not** proof of implementation. Update this file after every completed task based on verified repository state only.

---

## 1. Project Overview

**FirstGear** is a Driving School Management System for a driving school in **Pune, India** (initial planning assumptions: ~120 new learners/month, 12 dual-control cars, 6 scooters, 10 instructors, operating hours 6:00 AM–8:00 PM IST, morning & evening shifts).

It replaces scattered WhatsApp conversations, paper folders, whiteboard timetables, and disconnected financial records with one unified operational platform covering:

`Enquiry → Trial lesson (if applicable) → Enrolment → Course purchase → Lesson booking → Training → Learner progress → Licence/RTO milestones → Test result → Completion and feedback`

Supporting operations include instructor availability/leave, vehicle fleet/maintenance/fuel/breakdowns/fines, invoicing/payments/installments/refunds, notifications, reporting, and immutable audit logging.

**Primary requirement document note:** `SRS.md` is referenced across the documentation pack but is **absent** from the repository. `FirstGear_Driving_School_PRD.md` (v1.0, Status: `Development baseline`) is currently present and serves as the de facto product requirements baseline pending owner confirmation.

---

## 2. Confirmed Technology Stack

**No application code, package manifests, or infrastructure configs exist yet.** Core stack choices were confirmed by the project owner on 2026-12-26 (`DEC-001`); supporting libraries and infrastructure remain undecided.

| Layer | Status | Current Choice / Baseline |
|---|---|---|
| Language / Typing | **Confirmed (DEC-001, 2026-12-26)** | **TypeScript** (frontend & backend; compile-time safety — must still be paired with runtime validation) |
| Frontend | **Confirmed (DEC-001, 2026-12-26)** | **React** + TypeScript |
| Backend | **Confirmed (DEC-001, 2026-12-26)** | **Node.js + Express** + TypeScript |
| Database | **Confirmed (DEC-001, 2026-12-26)** | **PostgreSQL** |
| Architecture style | **Confirmed (DEC-004, 2026-12-26)** | Modular monolith in npm workspaces monorepo (`apps/api`, `apps/web`, `packages/shared`) |
| API style | **Implemented (Phase 1)** | REST, versioned (`/api/v1`), JSON |
| ORM / Query Builder / Migration tool | **Confirmed (DEC-003, 2026-12-26)** | **Drizzle ORM** (`^0.45.4`, patched for `GHSA-gpj5-g38j-94v9`) + `drizzle-kit` SQL migrations |
| Validation library | **Confirmed (DEC-003, 2026-12-26)** | **Zod** (`^3.24.1` — note open `npm audit` advisory `GHSA-mrhx-c7xc-m3w5` fixed in Zod v4.6.6+) |
| Authentication model | **Confirmed (DEC-002, 2026-12-26)** | Server-managed PostgreSQL sessions (`HttpOnly`, `SameSite=Lax`, `Secure` in staging/prod) + HMAC-derived `X-CSRF-Token` |
| Password hashing | **Implemented (Phase 1)** | Argon2id (`@node-rs/argon2`, 64 MiB, 3 iterations, 1 lane) |
| Payment gateway | **Undecided** | Adapter pattern; provider not selected (deferred to Later/Optional in PRD §6.3) |
| Notification providers | **In-app first (proposed)** | Email/SMS/WhatsApp Business behind adapters; providers not selected |
| File storage | **Undecided** | Private file storage abstraction (local dev strategy + prod provider undecided) |
| Background jobs / scheduler | **Undecided** | Durable job mechanism needed for reminders, overdue checks, expiry alerts, notification retries |
| PDF / CSV export engine | **Undecided** | Needed for receipts (`FR-PAY-07`) and report exports (`FR-REPORT-08`) |
| Hosting / CI-CD | **Undecided** | Provider and environment strategy not selected |
| Testing / linting / formatting tools | **Confirmed & Implemented (DEC-004)** | Vite 6, Vitest 2, Supertest, Testing Library, ESLint 9, Prettier 3 |

---

## 3. System Architecture

- **Implementation status:** `Not Started` (no source directories, server, client, or infrastructure files exist).
- **Target architecture (`ARCHITECTURE.md`):** Modular monolith with a single deployable backend and clearly separated domain modules.
- **Target request path:**  
  `HTTP route → authentication → authorization/data-scope policy → request validation → application use case → domain rules → repository → PostgreSQL`
- **Multi-branch strategy (confirmed direction):** Launch with one branch, but model `branches` and `branch_id` ownership from day one with server-enforced branch scoping.
- **External integrations:** Wrap payment, email/SMS/WhatsApp, and file storage providers behind adapters.
- **Reliability targets:** Database transactions for multi-record mutations; transactional/exclusion-constraint conflict prevention for scheduling; idempotency keys and unique webhook event IDs for financial operations; durable/retryable background jobs for reminders and alerts.

---

## 4. Application Modules and Their Responsibilities

All modules are currently **`Not Started`**.

| Module | Responsibilities (`ARCHITECTURE.md` + PRD) | Status |
|---|---|---|
| Identity & Access | Users, credentials, password reset, sessions, roles, permissions, staff lifecycle | Not Started |
| Branches | Branch records, initial branch seed, user-branch memberships & scope | Not Started |
| Enquiries & Admissions | Leads/enquiries (call/walk-in/WhatsApp), duplicate warnings, follow-ups, trials, conversion | Not Started |
| Learners & Parents | Learner profiles, documents & verification, emergency contacts, consent-gated parent links | Not Started |
| Courses & Enrolments | Course catalogue, price snapshots, configurable entitlements, entitlement ledger, upgrades | Not Started |
| Scheduling | Operating hours, slot generation, bookings, rescheduling, 3-hour cancellation rule, conflict prevention | Not Started |
| Instructors | Profiles, qualifications, weekly availability, shifts, leave/absence, teaching hours/compensation inputs | Not Started |
| Fleet | Vehicles, statuses, documents/expiry, servicing, repairs, fuel, breakdowns, incidents, traffic fines | Not Started |
| Attendance & Progress | Lesson lifecycle, attendance, topics, skill ratings, notes, cross-instructor continuity, theory practice | Not Started |
| RTO & Licence Tracking | Learner licence dates, 30-day eligibility reminder, expiry alerts, RTO appointments, test results | Not Started |
| Finance | Invoices/line items, GST config, school vs. govt fees, fee plans/installments, online/offline payments, receipts, extensions, late fees, refunds, adjustments, expenses | Not Started |
| Notifications | In-app notifications, templates, preferences, delivery attempts, retries, external channel adapters | Not Started |
| Reporting & Analytics | Role dashboards, revenue vs. collected vs. outstanding, vehicle costs, utilization, conversion, pass rate, CSV/PDF exports | Not Started |
| Audit & Governance | Append-oriented audit logs, file metadata, idempotency records, business settings/policies | Not Started |

---

## 5. User Roles and Permissions

Five roles defined in `FirstGear_Driving_School_PRD.md` (§4), `RBAC_MATRIX.md`, and `design.md` (§6). **Implementation status:** `Not Started`.

| Role | High-Level Scope | Key Confirmed Restrictions / Open Items |
|---|---|---|
| **Owner / Admin** | Full operational, staff, course, pricing, finance, fleet, report, settings, and audit control within authorized branch scope | Limited to assigned business/branch scope unless a separate platform role is approved. |
| **Receptionist** | Enquiries, follow-ups, learner registration, document collection/verification, enrolments, scheduling, offline payment recording, receipts, RTO tracking | Cannot manage roles/permissions, delete financial history, or approve restricted exceptions. Approval threshold for offline payments, attendance override, and installment extension need confirmation. |
| **Instructor** | Own schedule, assigned learners & prior progress, lesson attendance/completion, skill assessments, notes, issue/breakdown/leave reporting, own teaching hours | Cannot view unrelated finance records or edit course pricing. Rescheduling/cancellation execution vs. request-only needs confirmation. |
| **Learner** | Own profile, enrolment, course/session balances, slots, booking history, progress, documents, licence journey, theory tests, payment history, feedback | Strictly own records only. **Conflict to resolve:** PRD `FR-BOOK-06 (P0)` grants direct self-booking/moving/cancelling; `RBAC_MATRIX.md` marks `Request only*`. |
| **Parent / Guardian** | Optional role; explicitly linked learner only with consent/authorization | **Conflicts to resolve:** Next Release (PRD §6.2) vs. baseline nav (`design.md`); read-only (`design.md` §8) vs. `Request only*` (`RBAC_MATRIX.md`). Access must be configurable and revocable. |

*Note:* Permission identifiers in `RBAC_MATRIX.md` currently omit several PRD modules (documents, RTO, theory, traffic fines, incidents, settings, compensation, parent links, payment adjustments/reversals). See audit findings before implementation.

---

## 6. Database Implementation Status

- **Status:** `Phase 1–7 Schema, Migrations, Seed & Constraints Verified on Live PostgreSQL 18.6`
- **Local environment:** Single database `firstgear` on `localhost:5432` connected via git-ignored `.env`.
- **Tables live in PostgreSQL (46):** Phases 1–6 (38) + Phase 7 (`rto_cases`, `test_appointments`, `theory_questions`, `theory_attempts`, `notifications`, `instructor_comp_rules`, `instructor_comp_records`, `guardian_links`).
- **Migrations applied (`apps/api/drizzle/`):** `0000`–`0011` (Phases 1–6) + `0012_perfect_silhouette.sql` & `0013_phase7_checks.sql` (Phase 7 `CHECK` constraints across RTO, Theory, Notifications, Compensation).
- **Seeded permissions updated:** Added `compensation.read` (Admin + Instructor own-only) and `compensation.manage` (Admin only).
- **Live integrity proofs passed:** Phase 3 concurrency (`23P01`), Phase 6 financial immutability & CHECKs (12/12 blocked), Phase 7 checks (3/3 blocked: `theory_attempts_score_check`, `notifications_dedup_key_uidx`, `comp_records_period_check`).

---

## 7. API Implementation Status

- **Status:** `Phases 1–8 Endpoints Implemented`
- **Endpoints added across Phases 3–8 (`/api/v1`):**
  - Phase 3: `/vehicles` (`GET`, `POST`, `PATCH /:vehicleId/status`), `/instructors/:instructorId/availability`, `/instructors/:instructorId/leaves`, `/lessons` (`GET`, `POST`, `POST /:id/reschedule`, `POST /:id/cancel`, `POST /:id/complete`).
  - Phase 4: `GET/PUT /lessons/:lessonId/record`, `GET /learners/:learnerId/progress`.
  - Phase 5: `GET /fleet/alerts`, `GET /vehicles/:vehicleId/fleet`, `POST /vehicles/:vehicleId/{documents,maintenance,fuel,incidents,fines}`, `PATCH /traffic-fines/:fineId`.
  - Phase 6: `GET /finance/summary`, `GET/POST /invoices`, `POST /invoices/:invoiceId/installments`, `POST /installments/:installmentId/extensions`, `POST /invoices/:invoiceId/late-fees`, `POST /payments`, `POST /payments/:paymentId/refunds`.
  - Phase 7: `/rto/cases`, `/rto/cases/:caseId/appointments`, `/rto/appointments/:appointmentId`, `/theory/questions`, `/theory/attempts` (server-side scoring), `/notifications`, `/notifications/outbox`, `/notifications/:id/{read,retry}`, `/compensation/{summary,rules/:instructorId,periods}`, `/learners/:learnerId/guardians`, `/guardian-links/:linkId/revoke`, and fail-closed `POST /webhooks/payments/:provider`.
  - Phase 8: `GET /reports/overview` (`REPORT_VIEW`, live branch-scoped KPIs distinguishing billed vs. collected vs. refunded vs. outstanding) and `GET /reports/export?type=...` (`REPORT_EXPORT`, audited, CWE-1236 formula-injection-safe CSV).

---

## 8. UI/UX Implementation Status

- **Status:** `Figma Make Design System Verified & Ported to apps/web (Phases 1–7)`
- **Verified source:** `FirstGear_figma/src/index.css` and `FirstGear_figma/src/App.tsx` (exact `--color-rail: #102c2e`, amber geometric `FG` SVG mark, `RoadArt` SVG, Inter `400–800`, split-screen auth, collapsible dark rail sidebar with grouped `OPERATIONS` / `MANAGEMENT` sections, amber active icons, sticky breadcrumb topbar & avatar dropdown, pill badges with icon+text, soft table headers `#f5f8f6`, `favicon.png`).
- **Phase 6 UI added:** `PaymentsPage.tsx` (summary KPI cards, invoice list separating school charges vs. govt/RTO fees, GST `POLICY_PENDING` badge per `OD-06`, modals for invoices, idempotent offline payments, installments, extensions, manual late fees, row-locked refunds, and printable receipt).
- **Phase 7 UI added:** `RtoPage.tsx`, `TheoryPage.tsx`, `NotificationsPage.tsx`, `CompensationPage.tsx` wired into `AppShell`, `App`, and `DashboardPage`.
- **Phase 8 UI added:** Live KPI summary strip on `DashboardPage.tsx` (for roles with `REPORT_VIEW`) and `ReportsPage.tsx` (financial reconciliation, operational/fleet/RTO metrics, printable PDF report, and Admin-only formula-safe CSV downloads).
- **Real data only:** Figma prototype's synthetic demo buttons and mock datasets were intentionally **not** copied into production screens; all UI views remain wired to live PostgreSQL/Express APIs with real auth/CSRF/RBAC.

---

## 9. Authentication and Security Implementation Status

- **Status:** `Phase 1 Baseline Implemented`
- **Implemented controls:**
  - Argon2id password hashing (`@node-rs/argon2`, 64 MiB, `t=3`, `p=1`).
  - Server-managed PostgreSQL sessions storing SHA-256 hashes of opaque tokens & CSRF tokens; `HttpOnly`, `SameSite=Lax`, `Secure` (enforced true in staging/production).
  - Constant-time CSRF validation (`X-CSRF-Token`) on state-changing cookie-authenticated routes.
  - Immediate session revocation on logout, password reset/change, staff deactivation, or user lookup failure.
  - Centralized `requireAuth`, `requireCsrf`, `requirePermission`, and `assertBranchScope` (deny-by-default).
  - Strict Zod validation rejecting unknown fields (mass-assignment protection), bounded pagination (`max 100`).
  - Helmet security headers + restrictive API CSP, CORS allowlist (never `*` with credentials), 100 KB JSON limit, auth & API rate limiters, Pino log redaction, generic `500`/login/forgot-password errors, append-only `audit_logs` DB trigger + sensitive-key summary redaction.
- **Remaining / Open:** Admin MFA, email adapter for password-reset delivery, DPDP Act/minor learner consent & PII masking policies, upload controls (Phase 2), payment webhook controls (Phase 6/7), and **upgrading `zod` from `3.24.x` to `4.6.6+`** (to close `GHSA-mrhx-c7xc-m3w5`).

---

## 10. Completed Features

- **Phase 0 documentation & governance:** All 14 docs analyzed, consistency audit completed, `PROJECT_CONTEXT.md` & `TASK_LOG.md` created, `AGENTS.md` updated, `DEC-001`–`DEC-005` recorded.
- **Phase 1 Technical Foundation (`TASK-003`):**
  - npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), strict TypeScript, ESLint 9, Prettier 3, `.gitignore`, `.env.example`.
  - PostgreSQL + Drizzle schema (11 tables), initial + custom audit-immutability SQL migrations, idempotent seed script.
  - Auth API (login, session `/me`, logout, forgot/reset/change password) + Staff Management API + Branches API + Audit Log API + Health API.
  - React + Vite web shell with `design.md` tokens, auth pages, Dashboard, Staff & Roles vertical slice, and Audit Log viewer.
  - Automated checks passing: `typecheck` (0 errors), `lint` (0 errors, 0 warnings), `test` (28/28 passed), `build` (all 3 workspaces).

---

## 11. Features Currently Under Development

- `None`

---

## 12. Pending Features

### MVP (`P0` in PRD §6.1 / §7) — Not Started
1. Technical foundation: stack setup, env validation, DB migrations, auth, RBAC middleware, error handling, structured logging.
2. Staff account management (Admin create/update/deactivate/reactivate).
3. Enquiry/lead management with duplicate phone detection & follow-ups (`FR-LEAD-01`–`05`).
4. Learner profile, emergency contact, optional parent link, document checklist & secure upload, enrolment acceptance/signature (`FR-LEARNER-01`–`07`).
5. Course catalogue, price/entitlement snapshots, entitlement balance & enforcement (`FR-COURSE-01`–`04`).
6. Instructor records, qualifications, weekly availability, leave/absence reporting (`FR-INST-01`–`06`).
7. Vehicle records, statuses, conflict prevention, blocking unavailable vehicles (`FR-VEH-01`–`05`).
8. Scheduling & booking engine: operating hours, durations, slot lookup, validation, atomic double-booking prevention, 3-hour cancellation rule, booking history, next-day reminders, disruption reassignment (`FR-BOOK-01`–`12`).
9. Lesson delivery, lifecycle, attendance, progress/skill assessments, cross-instructor history, single-use idempotent session consumption & auditable reversals (`FR-LESSON-01`–`06`, `08`–`09`).
10. Finance: payments (Cash/Card/UPI/Other), partial/multiple payments, ledger-derived balances, receipts separating school vs. govt/RTO fees, GST configuration, immutable invoice history, refunds/adjustments, idempotency (`FR-PAY-01`–`11`). *(Confirm installment schedules/extensions/manual late fees from `DECISIONS_AND_OPEN_QUESTIONS.md`.)*
11. Notifications: in-app notifications, status/read tracking, learner/staff alerts, failure retention & retry, deduplication (`FR-NOTIFY-01`–`04`, `07`–`08`). *(Note: `FR-NOTIFY-04` P0 references document expiry, which is `FR-VEH-06` P1.)*
12. Dashboard & core reports: today's lessons, absences, unavailable vehicles, pending enquiries, outstanding balances, daily/weekly/monthly summaries separating collected vs. billed vs. outstanding (`FR-REPORT-01`, `02`, `07`).
13. Audit log for sensitive actions (`FR-AUDIT-01`–`03`).

### Next Release (`P1` in PRD §6.2 / §7) — Not Started
- Enquiry-to-enrolment zero-rekey conversion (`FR-LEAD-06`), trial lessons (`FR-LEAD-07`).
- Profile correction requests (`FR-LEARNER-08`).
- Course upgrades/extra lessons (`FR-COURSE-05`).
- Instructor workload & teaching hours (`FR-INST-07`) and compensation (`FR-COMP-01`–`04`).
- Vehicle document expiry & reminders (`FR-VEH-06`), servicing/fuel/expenses (`FR-VEH-07`), incidents/accidents (`FR-VEH-08`), traffic fines (`FR-VEH-09`), operating cost analytics (`FR-VEH-10`).
- Pickup address/instructions (`FR-BOOK-13`), woman instructor preference (`FR-BOOK-14`), role schedule views (`FR-BOOK-15`).
- Theory/simulator lesson types (`FR-LESSON-10`), parent progress view (`FR-LESSON-07`).
- RTO & learner-licence workflow (`FR-RTO-01`–`09`).
- Theory practice tests (`FR-THEORY-01`–`04`).
- Payment gateway integration with backend verification (`FR-PAY-12`), overdue balances view (`FR-PAY-13`).
- Email/SMS providers (`FR-NOTIFY-05`).
- Extended reports & CSV/PDF exports (`FR-REPORT-03`–`06`, `08`).
- Login/security event recording (`FR-AUTH-07`).

### Later / Optional (`P2` / PRD §6.3) — Not Started
- WhatsApp Business API integration (`FR-NOTIFY-06`).
- Automated scheduling suggestions.
- Multiple live branches (data model prepared from day one).
- Digital signature provider integration.
- Official RTO/government API integration (only if authorized).
- Mobile app / PWA enhancements.

---

## 13. Known Bugs and Technical Debt

- **Application bugs:** None (no application code exists).
- **Documentation debt / blockers:**
  1. `SRS.md` referenced by engineering docs is absent (`FirstGear_Driving_School_PRD.md` exists instead).
  2. Prototype files referenced in `design.md` §11 (`index.css`, `Admin.tsx`, `FrontDesk.tsx`, `Instructor.tsx`, `Portal.tsx`) are absent.
  3. No Git repository initialized (`.git` not present).
  4. Multiple cross-document conflicts (installment scope, learner self-booking RBAC, parent read-only vs. request-only, vehicle breakdown auto-hold, session reservation vs. consumption, `FR-NOTIFY-04` P0 vs. `FR-VEH-06` P1, online payment timing) require owner sign-off.
  5. `DATABASE_DESIGN.md` §10 deliverables (ER diagram, data dictionary, constraints, branch-scope matrix, retention policy) are not yet created.
  6. `RBAC_MATRIX.md` is missing permissions for several PRD modules.
  7. `API_SPECIFICATION.md` lacks full endpoint contracts, error-code catalog, pagination/idempotency/CSRF/upload details.

---

## 14. Important Architectural Decisions

### Confirmed Direction (from `DECISIONS_AND_OPEN_QUESTIONS.md`)
- Core tech stack (`DEC-001`, 2026-12-26): **PostgreSQL**, **React**, **Express**, **Node.js**, and **TypeScript** (frontend & backend; strict type safety paired with runtime validation).
- Single-branch launch with multi-branch-ready data model (`branches`, `branch_id` scoping from day one).
- Admin configures custom installment schedules. *(Pending reconciliation into PRD.)*
- Unpaid installments become overdue automatically after due date; notify learner and linked parent. *(Pending reconciliation into PRD.)*
- No automatic late fee; manual late fee allowed for admin with recorded reason. *(Pending reconciliation into PRD.)*
- Admin can extend an installment due date with reason, notify relevant parties, and preserve original due date. *(Pending reconciliation into PRD.)*

### Proposed Baselines (Awaiting Formal Confirmation)
- Modular monolith (`ARCHITECTURE.md`).
- Versioned REST API `/api/v1`.
- Argon2id (or configured bcrypt) password hashing.
- Adapter pattern for payment gateway, notifications, and private file storage.
- In-app notifications first; online + offline payments recommended; admin-controlled full/partial refunds recommended.

### Not Yet Decided (Must Be Confirmed Before Coding Relevant Layers)
- ORM/query builder & migration tool; runtime validation library; test/lint/format toolchain.
- Auth strategy (cookie sessions vs. bearer + refresh rotation) and Admin MFA.
- Background job runner / scheduler mechanism and transactional outbox pattern.
- PDF/CSV generation approach.
- File storage provider and malware-scanning strategy.
- Hosting, secrets manager, CI/CD, monitoring, backup RPO/RTO.
- Payment gateway provider (and whether MVP or deferred).

---

## 15. Unresolved Questions and Assumptions

### Product Owner Decisions from PRD §17 (`OD-01`–`OD-15`)
- `OD-01`: Trial lesson pricing (free, paid, or charged only on conversion).
- `OD-02`: No-show session consumption policy.
- `OD-03`: Mid-session disruption resolution policy (resume, reschedule, partial credit, consume).
- `OD-04`: Extra-lesson price (₹450 example; also per-vehicle-category vs. flat?).
- `OD-05`: Course withdrawal / refund calculation policy.
- `OD-06`: GST rates, inclusive/exclusive pricing, CGST/SGST/IGST rounding, invoice fields.
- `OD-07`: Instructor compensation model (hourly, per lesson, salary + incentives).
- `OD-08`: Launch notification channels (in-app vs. email/SMS/WhatsApp).
- `OD-09`: Parent/guardian consent & visibility policy (including **minor learners age 16–17**).
- `OD-10`: Exact instructor shifts and break rules.
- `OD-11`: Pickup zones, distance limits, pickup fees.
- `OD-12`: Document retention, deletion, and anonymization policy (incl. DPDP Act 2023 India applicability).
- `OD-13`: Booking allowed when payment balance is outstanding?
- `OD-14`: Official RTO integration scope (manual until authorized API confirmed).
- `OD-15`: Approved skill-rating scale.

### Additional Questions from `design.md` §10 & `DECISIONS_AND_OPEN_QUESTIONS.md`
- Do upcoming bookings **reserve** sessions (`available = purchased - consumed - reserved`)?
- Does late rescheduling (< 3h) count like late cancellation?
- Do school-initiated changes consume zero sessions?
- Does a reported breakdown immediately hold the vehicle, or wait for Admin confirmation?
- Can a learner hold multiple active enrolments?
- Are partial installment payments and cross-installment payment allocations permitted?
- Receptionist offline-payment recording authority and approval thresholds?
- Can learners directly book/reschedule/cancel (PRD P0) or only request changes (`RBAC_MATRIX.md`)?
- Are parents strictly read-only (`design.md` §8) or permitted to submit requests (`RBAC_MATRIX.md`)?
- Does a replacement instructor/vehicle require learner consent?
- Branch scope for multi-branch staff; multi-role permission combination rules.
- Official confirmation that `FirstGear_Driving_School_PRD.md` replaces/acts as `SRS.md`.
- Confirmation on `FR-NOTIFY-04` (P0) vs. `FR-VEH-06` (P1) priority dependency.
- Exact course definitions, durations, lesson counts, and completion criteria.
- Should certificates be generated on completion?
- Timezone standardization (`Asia/Kolkata` IST) for cutoff checks (3h cancellation, midnight overdue).

---

## 16. Latest Completed Task

- **Task ID:** `TASK-024` (2026-12-26)
- **Summary:** Completed **missing features and QA verification** strictly on isolated `firstgear_test` and throwaway `firstgear_restore_check` (`firstgear` untouched). Added migration `0014_qa_missing_features.sql` (applied to `firstgear_test` only), `PROG-01` private vs. learner-visible notes (stripped server-side for Learner/Parent), `LEAD-06` trial booking without enrolment (`trialFeeStatus: 'POLICY_PENDING'`), `BOOK-14` woman-instructor preference field, `REP-03` IST date-range filter on overview & CSV export, `NFR-04` opening-balance import (`dryRun`, validation, atomic rollback), `AUTH-01` safe non-prod `seed-test-accounts.ts`, `PAR-01` live Parent read-only home, `INS-01`/`INS-02` availability & leave drawer, `LES-07` `localStorage` draft autosave, and `LES-08` gearless scooter skill filter. `NFR-03` restore drill (**46/46 tables matched, 0 mismatches**) and `NFR-02` load benchmark (**1,440 learners/enrolments, 1.33 ms list, 8.41 ms agg, 10 concurrent → 1 win / 9 `23P01`**) passed. Full suite: `typecheck`, `lint` (0 warnings), `test` (**78/78**), `build` PASS. Final QA matrix: **117 rows — 74 `PASS`, 0 `FAIL`, 17 `PARTIAL`, 26 `NOT RUN`**.

---

## 17. Current Development Status

**`All QA Remediation Phases Complete — 74 PASS / 0 FAIL / 17 PARTIAL / 26 NOT RUN (firstgear_test)`**

---

## 18. Recommended Next Task

1. Complete owner policy decisions (`OD-01`–`OD-15`, `VEH-03`, `ENR-08`, `BOOK-09`, `CAN-06`, `CAN-07`, `PAY-09`, email provider for `AUTH-05`) before production launch.
2. Run signed-in interactive browser QA across all 5 roles (`390`, `834`, `1440px`, keyboard-only, axe/Lighthouse, slow-network throttling) to close the remaining `26` `NOT RUN` / `17` `PARTIAL` checks.
3. Approve applying migration `0014_qa_missing_features.sql` to `firstgear` (`npm run db:migrate`), decide on committing/pushing pending local UI/UX edits (keeping `FirstGear_figma/` untracked), and schedule the `zod` v4 major upgrade (`GHSA-mrhx-c7xc-m3w5`).
