# FirstGear — Task Log

> **Append-only development history.**  
> Never delete, truncate, or silently rewrite previous task entries.  
> Never claim tests passed unless they were actually executed and verified.

---

## Entry Template

```markdown
## TASK-XXX — Short Title
- **Date:** YYYY-MM-DD
- **Task description:** ...
- **Files created:** ...
- **Files modified:** ...
- **Files deleted:** ...
- **Implementation details:** ...
- **Database changes:** None / migration details
- **API changes:** None / endpoint changes
- **Security considerations:** ...
- **Tests executed and actual results:** ...
- **Known issues:** ...
- **Next recommended task:** ...
```

---

## TASK-001 — Complete Documentation Analysis, Consistency Audit, and Context Bootstrap
- **Date:** 2026-12-26
- **Task description:** Discover and read all project Markdown documentation recursively, perform a cross-document consistency audit across architecture, business rules, database, API, RBAC, security, UI/UX, deployment, testing, and error handling, establish `PROJECT_CONTEXT.md` and `TASK_LOG.md`, and update `AGENTS.md` with mandatory pre-task and post-task governance rules. No application source code was created or modified.
- **Files created:**
  - `PROJECT_CONTEXT.md`
  - `TASK_LOG.md`
- **Files modified:**
  - `AGENTS.md` (added mandatory "Before starting any task" and "After completing any task" checklists, updated reading references to include `PROJECT_CONTEXT.md`, `TASK_LOG.md`, and factual note on `FirstGear_Driving_School_PRD.md` vs. absent `SRS.md`, and explicitly stated the task completion gate)
- **Files deleted:** None
- **Implementation details:**
  - Recursively scanned `C:\Users\Yash Sayani\FirstGear` and found 14 Markdown files and no application source code, package manifests, or `.git` directory.
  - Read all 14 Markdown files completely: `AGENTS.md`, `API_SPECIFICATION.md`, `ARCHITECTURE.md`, `BUSINESS_WORKFLOWS.md`, `DATABASE_DESIGN.md`, `DECISIONS_AND_OPEN_QUESTIONS.md`, `DEPLOYMENT.md`, `design.md`, `ERROR_HANDLING.md`, `FirstGear_Driving_School_PRD.md` (1,192 lines), `RBAC_MATRIX.md`, `README.md`, `SECURITY.md`, `TESTING_STRATEGY.md`.
  - Identified missing referenced files (`SRS.md`, and Figma Make prototype files referenced in `design.md` §11: `index.css`, `Admin.tsx`, `FrontDesk.tsx`, `Instructor.tsx`, `Portal.tsx`).
  - Documented 18 cross-document inconsistencies, missing requirements, security/privacy gaps, DB/API/RBAC mismatches, and unaddressed architecture concerns in the final analysis report and reflected unresolved items in `PROJECT_CONTEXT.md`.
- **Database changes:** None (no database or migrations exist yet).
- **API changes:** None (no API exists yet).
- **Security considerations:**
  - Highlighted unaddressed security/privacy controls in documentation: authentication model undecided (cookie sessions vs. bearer/refresh rotation), MFA policy for Admin/Owner, minor learner (age 16–17) consent handling, India DPDP Act / PII protection and identity document masking, DB-enforced audit log immutability, CSV formula injection & PDF injection protections, upload limits/malware scanning, numeric rate limits, deactivated/revoked session invalidation, and IST timezone consistency for cutoff checks.
  - No secrets or credentials encountered or written.
- **Tests executed and actual results:** None executed — documentation-only task; no application code, test runner, linter, formatter, or build configuration exists yet.
- **Known issues:**
  - `SRS.md` is absent; `FirstGear_Driving_School_PRD.md` acts as the de facto PRD baseline pending confirmation.
  - Figma Make prototype files referenced in `design.md` §11 are absent.
  - No `.git` repository initialized yet.
  - Multiple P0 cross-document conflicts and open technical/business decisions remain unresolved (tracked in `PROJECT_CONTEXT.md` §13–§15).
- **Next recommended task:** Complete Phase 0 — resolve P0 document conflicts and product owner open decisions (`OD-01`–`OD-15`, `design.md` §10, installment reconciliation, RBAC gaps), confirm technical stack decisions in `DECISIONS_AND_OPEN_QUESTIONS.md`, finalize `DATABASE_DESIGN.md` §10 deliverables / `RBAC_MATRIX.md` / `API_SPECIFICATION.md`, initialize Git, and then begin Phase 1 technical foundation scaffolding.

---

## TASK-002 — Record Confirmed Core Tech Stack Decision (DEC-001)
- **Date:** 2026-12-26
- **Task description:** Record the project owner's confirmed core technology stack (PostgreSQL, React, Express, Node.js, and TypeScript) across project decision, architecture, context, and task-log documentation without starting application scaffolding.
- **Files created:** None
- **Files modified:**
  - `DECISIONS_AND_OPEN_QUESTIONS.md` (updated technical decisions table and added `DEC-001`)
  - `ARCHITECTURE.md` (updated §2 from proposed stack to confirmed core stack)
  - `PROJECT_CONTEXT.md` (updated §2, §14, §16, §17, §18)
  - `TASK_LOG.md` (appended `TASK-002`)
- **Files deleted:** None
- **Implementation details:**
  - Confirmed core stack: **PostgreSQL**, **React**, **Express**, **Node.js**, and **TypeScript** (strict mode across frontend and backend).
  - Left supporting choices (ORM/migration tool, runtime validation library, auth mechanism/Admin MFA, testing/lint/format tools, background jobs, file storage, PDF/CSV generation, payment gateway, hosting) explicitly undecided.
- **Database changes:** None
- **API changes:** None
- **Security considerations:**
  - Explicitly documented that TypeScript types are erased at runtime and improve compile-time correctness only; they do **not** replace runtime server-side schema validation, parameterized queries, authentication, authorization, or branch-scope enforcement.
- **Tests executed and actual results:** None executed — documentation-only update; no application code or test suite exists yet.
- **Known issues:** Remaining Phase 0 product/RBAC/DB/API conflicts and supporting library selections remain open.
- **Next recommended task:** Resolve remaining P0 product/document conflicts and select supporting stack tools (ORM/migrations, validation library, auth model, testing/lint toolchain), then finalize `DATABASE_DESIGN.md` §10, `RBAC_MATRIX.md`, and `API_SPECIFICATION.md` before initializing Git and starting Phase 1.

---

## TASK-003 — Phase 1 Technical Foundation Implementation
- **Date:** 2026-12-26
- **Task description:** Implement Phase 1 Technical Foundation based on owner-confirmed decisions (`DEC-001`–`DEC-005`): npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), strict TypeScript, Drizzle ORM + SQL migrations, idempotent seed, server-managed PostgreSQL cookie sessions with CSRF protection, Argon2id password hashing, RBAC + branch-scope middleware, structured logging & error handling, Staff Management and Audit Log vertical slices, React app shell matching `design.md`, and automated tests.
- **Files created:**
  - Root: `.gitignore`, `.env.example`, `package.json`, `package-lock.json`, `tsconfig.base.json`, `.prettierrc`, `.prettierignore`, `eslint.config.mjs`
  - `packages/shared`: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `src/{index,rbac,errors,dtos,schemas}.ts`, `tests/schemas.test.ts`
  - `apps/api`: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `drizzle.config.ts`, `drizzle/0000_bouncy_yellowjacket.sql`, `drizzle/0001_audit_immutability_and_checks.sql`, `drizzle/meta/*`, `src/config/env.ts`, `src/db/{index,migrate,seed}.ts`, `src/db/schema/index.ts`, `src/lib/{logger,errors,security}.ts`, `src/types/express.d.ts`, `src/middleware/{requestId,validate,errorHandler,auth}.ts`, `src/modules/audit/{audit.repository,audit.service,audit.routes}.ts`, `src/modules/branches/{branches.repository,branches.routes}.ts`, `src/modules/auth/{auth.repository,auth.service,auth.routes}.ts`, `src/modules/users/{users.repository,users.service,users.routes}.ts`, `src/{app,server}.ts`, `tests/{security,http.security,authz.service}.test.ts`
  - `apps/web`: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/{index.css,main.tsx,App.tsx}`, `src/api/client.ts`, `src/auth/AuthContext.tsx`, `src/components/{StatusBadge,AppShell}.tsx`, `src/pages/{LoginPage,ForgotPasswordPage,ResetPasswordPage,DashboardPage,StaffPage,AuditLogPage,StatusPages}.tsx`, `tests/{setup.ts,ui.test.tsx}`
- **Files modified:**
  - `DECISIONS_AND_OPEN_QUESTIONS.md` (added `DEC-002`–`DEC-005` and updated technical decisions table)
  - `PROJECT_CONTEXT.md` (updated implementation status for stack, DB, API, UI, security, completed features, and next step)
  - `TASK_LOG.md` (appended `TASK-003`)
- **Files deleted:** None
- **Implementation details:**
  - Modular layered architecture: `route → auth → csrf/permission → zod validation → service → repository → PostgreSQL`.
  - Upgraded `drizzle-orm` from `^0.38.4` to `^0.45.4` during Phase 1 verification to resolve high advisory `GHSA-gpj5-g38j-94v9`.
  - Added custom SQL migration `0001_audit_immutability_and_checks.sql` enforcing `CHECK` constraints and a PostgreSQL trigger blocking `UPDATE`/`DELETE` on `audit_logs`.
- **Database changes:** Created Drizzle schema and migrations for 11 Phase 1 tables (`branches`, `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `user_branch_memberships`, `sessions`, `password_reset_tokens`, `school_settings`, `audit_logs`). Not yet applied to live PostgreSQL because local `.env` credentials are not configured.
- **API changes:** Added `/api/v1/health`, `/api/v1/auth/{login,me,logout,forgot-password,reset-password,change-password}`, `/api/v1/branches`, `/api/v1/users` (+ `/:userId`, `/:userId/status`), and `/api/v1/audit-logs`.
- **Security considerations:**
  - Argon2id (`algorithm: 2`, 64 MiB, 3 iterations, 1 lane); opaque session/reset tokens stored strictly as SHA-256 hashes; HMAC-SHA256 session-bound CSRF token verified in constant time; `HttpOnly`/`SameSite=Lax`/`Secure` (enforced true in staging/production); CORS allowlist rejecting `*`; Helmet CSP; 100 KB body limit; rate limiters; strict Zod schemas blocking mass assignment; generic error responses; immediate session revocation on logout/deactivation/password change/reset; secret/PII log redaction; `audit_logs` DB immutability trigger.
  - Open runtime audit finding: `zod` `3.24.x` carries high advisory `GHSA-mrhx-c7xc-m3w5` (fix requires major upgrade to `zod@4.6.6+`).
- **Tests executed and actual results:**
  - `npm run typecheck` — PASS (exit 0 across `@firstgear/shared`, `@firstgear/api`, `@firstgear/web`)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; 28/28 passed: `@firstgear/shared` 6/6, `@firstgear/api` 20/20, `@firstgear/web` 2/2)
  - `npm run build` — PASS (exit 0; all 3 workspaces compiled; web bundle `273.99 kB` JS / `7.63 kB` CSS)
  - `npm audit --omit=dev` — 1 high vulnerability remaining (`zod <4.6.6`, `GHSA-mrhx-c7xc-m3w5`); `drizzle-orm` advisory resolved.
  - **Not yet executed:** Live PostgreSQL migration/seed execution (`npm run db:migrate`, `npm run db:seed`) and live-DB integration tests (requires local `.env` credentials).
- **Known issues:**
  - Live DB migrations/seed pending local `.env` configuration.
  - `zod` v3 -> v4 upgrade pending to clear remaining production dependency advisory.
  - Password reset email delivery is logged as pending adapter integration (Phase 7); no raw token is logged.
  - Git repository not yet initialized (`.gitignore` ready).
- **Next recommended task:** Configure local `.env`, run `npm run db:migrate` and `npm run db:seed`, verify live auth/staff/audit flows and DB trigger against PostgreSQL 18.6, decide on `zod` v4 upgrade, initialize Git and push Phase 1 to GitHub, then confirm Phase 2 business rules.

---

## TASK-004 — Configure Single PostgreSQL Database Reference
- **Date:** 2026-12-26
- **Task description:** Update local environment template and Drizzle config fallback to use a single PostgreSQL database (`firstgear` via `DATABASE_URL`), removing `TEST_DATABASE_URL`. Checked local PostgreSQL connectivity non-interactively.
- **Files created:** None
- **Files modified:**
  - `.env.example` (single `DATABASE_URL=postgresql://postgres:CHANGE_ME@localhost:5432/firstgear`; removed `TEST_DATABASE_URL`)
  - `apps/api/drizzle.config.ts` (updated fallback URL to `firstgear`)
  - `PROJECT_CONTEXT.md` (updated local DB note)
  - `TASK_LOG.md` (appended `TASK-004`)
- **Files deleted:** None
- **Database changes:** None executed — `psql -U postgres -w` reported `fe_sendauth: no password supplied` because no local `.env` credentials are configured yet.
- **API changes:** None
- **Security considerations:** Avoided guessing passwords or storing credentials in source control; `.env` remains git-ignored. Note: running destructive/reset tests against the same database as dev data should use isolated transactions/rollback or dedicated schema prefix to avoid overwriting dev records.
- **Tests executed and actual results:** Non-interactive `psql -h localhost -p 5432 -U postgres -w -lqt` failed with exit code 2 (`no password supplied`). No code changes required re-running Vitest.
- **Known issues:** User needs to create `.env` with their local PostgreSQL password and create the `firstgear` database (or share that `.env` is configured) before running `npm run db:migrate && npm run db:seed`.
- **Next recommended task:** User creates `.env` and `firstgear` database; then run `npm run db:migrate` and `npm run db:seed`, verify live connection via `/api/v1/health`, and proceed with Phase 1 live verification / Git init.

---

## TASK-005 — Connect PostgreSQL, Apply Migrations, Seed & Verify Live Constraints
- **Date:** 2026-12-26
- **Task description:** Configure git-ignored local `.env` with the project owner's local PostgreSQL credentials, apply Drizzle migrations (`0000` and `0001`) to the `firstgear` database, run `db:seed` idempotently, and verify live tables, seeded counts, `CHECK` constraints, and the `audit_logs` immutability trigger.
- **Files created:** None in repository (verification script executed from artifact scratch directory).
- **Files modified:**
  - `.env` (git-ignored local config only; credentials NOT recorded in tracked files)
  - `PROJECT_CONTEXT.md` (updated §6, §16, §17, §18)
  - `TASK_LOG.md` (appended `TASK-005`)
- **Files deleted:** None
- **Database changes:** Applied `0000_bouncy_yellowjacket.sql` and `0001_audit_immutability_and_checks.sql` to `firstgear` on PostgreSQL `18.6`. Seeded 1 branch (`PUNE-MAIN`), 5 roles, 25 permissions, 48 `role_permissions`, and 8 `school_settings` (`PENDING_POLICY`). `users=0` (bootstrap Admin skipped until `SEED_ADMIN_*` configured).
- **API changes:** None
- **Security considerations:**
  - Local DB password written strictly to git-ignored `.env` and never recorded in source files, docs, or logs.
  - Recommend rotating any password shared in chat before staging/production use; never reuse local credentials in production.
  - Live-verified `audit_logs` `BEFORE UPDATE OR DELETE` trigger and `CHECK` constraints.
- **Tests executed and actual results:**
  - `npm run db:migrate` — PASS (exit 0)
  - `npm run db:seed` (executed twice) — PASS (exit 0, idempotent; counts unchanged)
  - Live PostgreSQL verification script (rolled-back transaction):
    - 11 tables confirmed present
    - Counts: `branches=1`, `roles=5`, `permissions=25`, `role_permissions=48`, `school_settings=8`, `users=0`
    - `updateBlocked=true`, `deleteBlocked=true`, `outcomeCheckBlocked=true`, `settingsCheckBlocked=true`
- **Known issues:** Bootstrap Admin account not created yet (`SEED_ADMIN_*` empty).
- **Next recommended task:** Set `SEED_ADMIN_*` in `.env`, run `npm run db:seed`, smoke-test the running API + React app in browser, initialize Git & push Phase 1 to GitHub, then begin Phase 2.

---

## TASK-006 — Phase 2 Core Records Implementation
- **Date:** 2026-12-26
- **Task description:** Implement Phase 2 Core Records end-to-end across `packages/shared`, `apps/api`, PostgreSQL migrations/seed, and `apps/web`: Course catalogue & configurable entitlements, Instructor profiles & qualifications, Enquiries with duplicate-phone warning & zero-rekey conversion, Learners & Enrolment price/entitlement snapshots, append-only `entitlement_ledger`, and secure private Document upload/verification/download.
- **Files created:**
  - `packages/shared`: `src/phase2.ts`, `tests/phase2.test.ts`
  - `apps/api`: `src/db/schema/phase2.ts`, `src/lib/storage.ts`, `drizzle/0002_charming_charles_xavier.sql`, `drizzle/0003_phase2_constraints_and_ledger_immutability.sql`, `drizzle/meta/0002_snapshot.json`, `drizzle/meta/0003_snapshot.json`, `src/modules/courses/courses.routes.ts`, `src/modules/instructors/instructors.routes.ts`, `src/modules/enquiries/enquiries.routes.ts`, `src/modules/learners/{learners.helpers,learners.routes}.ts`, `src/modules/documents/documents.routes.ts`, `tests/storage.security.test.ts`
  - `apps/web`: `src/pages/{CoursesPage,InstructorsPage,EnquiriesPage,LearnersPage,LearnerDetailPage}.tsx`
- **Files modified:**
  - Root: `package.json`, `package-lock.json` (hoisted `drizzle-orm@0.45.4` for `drizzle-kit@0.31.11` workspace resolution; added `multer` + `@types/multer` in `apps/api`)
  - `packages/shared`: `src/rbac.ts`, `src/index.ts`
  - `apps/api`: `package.json`, `src/config/env.ts`, `src/db/schema/index.ts`, `src/db/seed.ts`, `src/app.ts`, `drizzle/meta/_journal.json`
  - `apps/web`: `src/api/client.ts`, `src/components/AppShell.tsx`, `src/App.tsx`, `src/pages/DashboardPage.tsx`
  - Docs: `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** Applied `0002` & `0003` migrations (9 new tables; **20 tables total**). Seeded 4 PRD §5 courses + 10 `course_entitlements`, plus 10 new permissions (`35` total, `71` `role_permissions`). Added `entitlement_ledger` immutability trigger (`BEFORE UPDATE OR DELETE`) and Phase 2 `CHECK` constraints.
- **API changes:** Added `/api/v1/courses`, `/api/v1/instructors`, `/api/v1/enquiries` (+ `/duplicates`, `/:id/followups`, `/:id/convert`), `/api/v1/learners` (+ `/:id/enrolments`, `/:id/enrolments/:enrolmentId/accept-form`), `/api/v1/learners/:learnerId/documents`, `/api/v1/documents/:documentId/{download,review}`.
- **Security considerations:**
  - New dependency rationale: `multer` (`memoryStorage`, 5 MB hard limit, 1 file max) for multipart document uploads in Express.
  - Magic-byte MIME verification (`PDF`, `JPEG`, `PNG` only), server-generated UUID storage keys outside web root (`UPLOAD_DIR`, git-ignored), strict path-traversal rejection, `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff` on downloads, authenticated + branch-scoped downloads and reviews, mandatory rejection reason on document rejection.
  - Server-side price & entitlement snapshots (`agreed_price_paise` never trusted from client); append-only `entitlement_ledger` DB trigger.
  - Strict Zod schemas blocking unknown keys; integer paise only for money.
- **Tests executed and actual results:**
  - `npm run db:migrate` — PASS (exit 0)
  - `npm run db:seed` (×2, idempotent) — PASS (exit 0)
  - Live DB verification (`20` tables, counts verified, `ledgerUpdateBlocked=true`, `ledgerDeleteBlocked=true`, `ledgerZeroBlocked=true`, `negPriceBlocked=true`, `badMimeBlocked=true`) — PASS
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **34/34 passed**: shared 9, api 23, web 2)
  - `npm run build` — PASS (exit 0; web bundle `319.31 kB` JS / `7.63 kB` CSS)
- **Known issues:**
  - Malware scanning hook not yet integrated for uploads (local dev baseline; add before production per `SECURITY.md` §6).
  - `zod` `3.24.x` upgrade to v4 still open (`GHSA-mrhx-c7xc-m3w5`).
  - Phase 2 changes are local and not yet pushed to GitHub.
- **Next recommended task:** Push Phase 2 to GitHub (confirming no secrets/uploads staged), confirm scheduling policy rules (`design.md` §10), and begin **Phase 3 — Scheduling Engine** (vehicles, availability, leaves, exclusion-constrained conflict-safe booking, 3-hour cancellation rule, entitlement consumption).

---

## TASK-007 — Phase 3 Scheduling Engine & Live Concurrency Verification
- **Date:** 2026-12-26
- **Task description:** Implement Phase 3 Scheduling Engine end-to-end (vehicles, instructor availability & leaves, conflict-safe lesson booking/rescheduling/cancellation/completion with PostgreSQL `btree_gist` exclusion constraints, 3-hour IST cancellation rule, idempotent single-use entitlement consumption, `lesson_events` history) and prepare local-only mentor demo accounts/data (never committed to Git).
- **Files created:**
  - `packages/shared`: `src/phase3.ts`
  - `apps/api`: `src/db/schema/phase3.ts`, `drizzle/0004_young_ezekiel_stane.sql`, `drizzle/0005_scheduling_exclusion_constraints.sql`, `drizzle/meta/0004_snapshot.json`, `drizzle/meta/0005_snapshot.json`, `src/modules/vehicles/vehicles.routes.ts`, `src/modules/scheduling/{scheduling.rules,scheduling.routes}.ts`, `tests/scheduling.rules.test.ts`
  - `apps/web`: `src/pages/{VehiclesPage,SchedulePage}.tsx`
- **Files modified:**
  - `packages/shared`: `src/{errors,rbac,index}.ts`
  - `apps/api`: `src/db/schema/index.ts`, `src/middleware/errorHandler.ts`, `src/app.ts`
  - `apps/web`: `src/components/AppShell.tsx`, `src/App.tsx`, `src/pages/DashboardPage.tsx`
  - Docs: `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** Applied `0004` & `0005` (**25 tables total**), enabled `btree_gist`, added 3 `EXCLUDE USING gist` half-open `[)` overlap constraints (`lessons_no_instructor_overlap`, `lessons_no_vehicle_overlap`, `lessons_no_learner_overlap`), `CHECK` constraints, and `lesson_events` immutability trigger. Local demo rows inserted outside source control (demo passwords NOT stored in tracked files).
- **API changes:** Added `/api/v1/vehicles` (+ `/:id/status`), `/api/v1/instructors/:id/{availability,leaves}`, `/api/v1/lessons` (+ `/:id/reschedule`, `/:id/cancel`, `/:id/complete`). Mapped PostgreSQL `23P01` to `409 SLOT_CONFLICT`.
- **Security considerations:**
  - Server enforces branch scope and instructor own-lesson scope; only Admins can waive late-cancellation consumption (with mandatory reason); idempotency key `lesson:{id}:consume` prevents duplicate session deduction; local mentor demo passwords are not stored in source control.
- **Tests executed and actual results:**
  - `npm run db:migrate` — PASS (exit 0)
  - `npm run db:seed` — PASS (exit 0)
  - Live PostgreSQL concurrency test: `concurrentWins=1`, `rejectedCode=23P01`, `backToBackSucceeded=true`, `rebookAfterCancelSucceeded=true` — PASS
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **38/38 passed**: shared 9, api 27, web 2)
  - `npm run build` — PASS (exit 0; web bundle `340.57 kB` JS / `7.63 kB` CSS)
- **Known issues:**
  - Upcoming-booking session reservation (`design.md` §10) and late-reschedule fee/consumption rule remain awaiting owner confirmation.
  - Phase 3 is local only (not yet pushed to GitHub).
- **Next recommended task:** Push Phase 3 to GitHub, then build **Phase 4 — Lesson Operations** (attendance, topics practised, skill assessments, cross-instructor progress continuity).

---

## TASK-008 — Admin Edit Staff Profile & Role Workflow
- **Date:** 2026-12-26
- **Task description:** Enable Admins to edit staff profiles (`fullName`, `phone`) and change staff roles (`PATCH /api/v1/users/:userId/role`) directly from `StaffPage`, enforcing privilege-change session revocation, self-lockout protection, and audit logging.
- **Files created:** None
- **Files modified:**
  - `packages/shared/src/schemas.ts` (added `updateStaffRoleSchema`)
  - `apps/api/src/modules/users/{users.repository,users.service,users.routes}.ts`
  - `apps/api/tests/authz.service.test.ts` (added 2 role-change security tests)
  - `apps/web/src/pages/StaffPage.tsx` (added Phone column, Edit button, Edit modal)
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None (reuses existing `users` and `user_roles` tables).
- **API changes:** Added `PATCH /api/v1/users/:userId/role` (requires `user.manage` + `role.assign` + CSRF).
- **Security considerations:**
  - Changing a role immediately revokes all active sessions for that user (`SECURITY.md` §3).
  - Admins cannot remove their own `ADMIN` role (prevents self-lockout).
  - Writes `user.role_updated` audit event with before/after roles.
- **Tests executed and actual results:**
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **40/40 passed**: shared 9, api 29, web 2)
  - `npm run build` — PASS (exit 0; web bundle `344.08 kB` JS / `7.63 kB` CSS)
- **Known issues:** Phase 3 + `TASK-008` changes are local only (not yet pushed to GitHub).
- **Next recommended task:** Push Phase 3 + `TASK-008` to GitHub, then proceed to **Phase 4 — Lesson Operations**.

---

## TASK-009 — Admin Edit Instructor Categories & Profile UI
- **Date:** 2026-12-26
- **Task description:** Add Edit button and modal in `InstructorsPage` so Admins can update an instructor's authorized vehicle categories (`Car (4-Wheeler)` / `Two-Wheeler`), shift, employment status, and qualifications using the existing `PATCH /api/v1/instructors/:instructorId` endpoint.
- **Files created:** None
- **Files modified:**
  - `apps/web/src/pages/InstructorsPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None (reuses `PATCH /api/v1/instructors/:instructorId`, which enforces `instructor.manage`, CSRF, branch scope, and audit logging).
- **Security considerations:** Server-side `updateInstructorSchema` validates allowed enum values and requires at least 1 vehicle category; non-admins cannot see or invoke the mutation.
- **Tests executed and actual results:**
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **40/40 passed**: shared 9, api 29, web 2)
  - `npm run build` — PASS (exit 0; web bundle `347.61 kB` JS / `7.63 kB` CSS)
- **Known issues:** Phase 3 + `TASK-008` + `TASK-009` are local only (not yet pushed to GitHub).
- **Next recommended task:** Push pending changes to GitHub, then start **Phase 4 — Lesson Operations**.

---

## TASK-010 — Port Verified Figma Make Design System into apps/web
- **Date:** 2026-12-26
- **Task description:** Inspect the exported `FirstGear_figma/` prototype (referenced in `design.md`), reconcile `design.md` against the real Figma tokens, and port the exact visual design system, brand mark, RoadArt hero, dark `#102C2E` collapsible rail sidebar, sticky topbar, split-screen auth screens, and dashboard hero into `apps/web` without adding new npm dependencies or copying mock data.
- **Files created:**
  - `apps/web/public/favicon.png` (copied from `FirstGear_figma/public/favicon.png`)
  - `apps/web/src/components/Brand.tsx` (`Brand`, `RoadArt`, `PageHeader`)
- **Files modified:**
  - `apps/web/index.html` (`theme-color="#102c2e"`, favicon, title, Inter `400–800`)
  - `apps/web/src/index.css` (full port of `FirstGear_figma/src/index.css` + `App.tsx` visual tokens)
  - `apps/web/src/components/{AppShell,StatusBadge}.tsx`
  - `apps/web/src/pages/{LoginPage,ForgotPasswordPage,ResetPasswordPage,DashboardPage}.tsx`
  - `design.md`, `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None
- **Security considerations:** Did NOT copy Figma's hardcoded demo passwords or fake demo sign-in buttons into `LoginPage.tsx`. All auth, CSRF, RBAC, and API error handling remain live and intact.
- **Tests executed and actual results:**
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **40/40 passed**: shared 9, api 29, web 2 after updating password-label assertion in `apps/web/tests/ui.test.tsx` to match new `Show password` button)
  - `npm run build` — PASS (exit 0; web bundle `358.30 kB` JS / `13.66 kB` CSS)
- **Known issues:** `FirstGear_figma/` is a reference export folder (decide before committing to Git whether to keep or gitignore it).
- **Next recommended task:** Inspect the restyled app in browser, decide on committing/ignoring `FirstGear_figma/`, push Phase 3 + Admin edits + Figma design port to GitHub, then proceed to Phase 4.

---

## TASK-011 — Add Single `npm run start` Launcher (API + Web)
- **Date:** 2026-12-26
- **Task description:** Add a zero-dependency Node launcher (`scripts/start.mjs`) wired to `npm run start` and `npm run dev` so both the Express API (`:4000`) and Vite React app (`:5173`) start together with prefixed logs and clean `Ctrl+C` shutdown on Windows/POSIX.
- **Files created:** `scripts/start.mjs`
- **Files modified:** `package.json`, `eslint.config.mjs`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None
- **Security considerations:** Zero new dependencies introduced; script forwards only hardcoded `npm run dev:api` and `npm run dev:web` commands with no user input interpolation.
- **Tests executed and actual results:** Syntax & lint checks executed immediately following creation.
- **Known issues:** None
- **Next recommended task:** Push pending changes (Phase 3, Admin edits, Figma port, `npm run start`) to GitHub and decide whether to proceed to Phase 4.

---

## TASK-012 — Phase 4 Lesson Operations (Attendance, Skill Assessments & Progress)
- **Date:** 2026-12-26
- **Task description:** Implement Phase 4 end-to-end across `packages/shared`, `apps/api`, PostgreSQL (`0006` & `0007`), and `apps/web`: attendance & outcome recording (`COMPLETED`/`NO_SHOW`/`DISRUPTED`), 9-skill assessments (configurable 1–5 scale marked `POLICY_PENDING`), topics practised, notes, next steps, cross-instructor progress continuity, and Admin-only override with mandatory reason.
- **Files created:**
  - `packages/shared`: `src/phase4.ts`, `tests/phase4.test.ts`
  - `apps/api`: `src/db/schema/phase4.ts`, `drizzle/0006_empty_daimon_hellstrom.sql`, `drizzle/0007_phase4_checks.sql`, `drizzle/meta/0006_snapshot.json`, `drizzle/meta/0007_snapshot.json`, `src/modules/progress/progress.routes.ts`
- **Files modified:**
  - `packages/shared/src/index.ts`
  - `apps/api/src/db/schema/index.ts`, `apps/api/src/app.ts`, `apps/api/drizzle/meta/_journal.json`
  - `apps/web/src/pages/{SchedulePage,LearnerDetailPage}.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** Applied `0006` & `0007` (**27 tables live**): added `lesson_records` and `skill_assessments` with domain `CHECK` constraints.
- **API changes:** Added `GET/PUT /api/v1/lessons/:lessonId/record` and `GET /api/v1/learners/:learnerId/progress`.
- **Security considerations:**
  - Instructors can only record lessons assigned to them and can only view progress for learners assigned to them; Admin/Receptionist scoped to branch.
  - Modifying an existing lesson record requires `attendance.override` (Admin only) + mandatory `overrideReason` and writes `lesson.record_overridden` audit event + `lesson_events`.
  - Respects `OD-02` (`NO_SHOW` does not auto-consume), `OD-03` (`DISRUPTED` sets `PENDING_REVIEW` without auto-consuming/refunding), and `OD-15` (1–5 rating scale clearly tagged `POLICY_PENDING`).
  - `COMPLETED` deducts exactly 1 session via existing idempotent `lesson:{id}:consume` ledger key.
- **Tests executed and actual results:**
  - `npm run db:migrate` — PASS (exit 0)
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **41/41 passed**: shared 10, api 29, web 2)
  - `npm run build` — PASS (exit 0; web bundle `368.53 kB` JS / `13.66 kB` CSS)
- **Known issues:** Phase 4 is local only (not yet pushed to GitHub). `OD-02`, `OD-03`, and `OD-15` remain pending owner confirmation.
- **Next recommended task:** Push Phase 4 to GitHub, then start **Phase 5 — Fleet Operations**.

---

## TASK-013 — Phase 5 Fleet Operations
- **Date:** 2026-12-26
- **Task description:** Implement Phase 5 Fleet Operations end-to-end across `packages/shared`, `apps/api`, PostgreSQL (`0008` & `0009`), and `apps/web`: vehicle documents & expiry tracking (`VALID`/`EXPIRING_SOON`/`EXPIRED`), maintenance/servicing with optional safe return-to-service gate, fuel & odometer logs (integer mL & integer paise), incident/breakdown reports, traffic fines (`BR-10`: defaults to `UNASSIGNED_UNDER_REVIEW`, requires supporting evidence for instructor attribution), and server-computed operating cost summary.
- **Files created:**
  - `packages/shared`: `src/phase5.ts`, `tests/phase5.test.ts`
  - `apps/api`: `src/db/schema/phase5.ts`, `drizzle/0008_simple_vulcan.sql`, `drizzle/0009_phase5_checks.sql`, `drizzle/meta/0008_snapshot.json`, `drizzle/meta/0009_snapshot.json`, `src/modules/fleet/fleet.routes.ts`
  - `apps/web`: `src/pages/VehicleDetailPage.tsx`
- **Files modified:**
  - `packages/shared/src/index.ts`
  - `apps/api/src/db/schema/index.ts`, `apps/api/src/app.ts`, `apps/api/drizzle/meta/_journal.json`
  - `apps/web/src/pages/VehiclesPage.tsx`, `apps/web/src/App.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** Applied `0008` & `0009` (**32 tables live**): `vehicle_documents`, `maintenance_records`, `fuel_records`, `vehicle_incidents`, `traffic_fines` with domain `CHECK` constraints including DB-enforced `traffic_fines_br10_evidence_check`.
- **API changes:** Added `/api/v1/fleet/alerts`, `/api/v1/vehicles/:vehicleId/{fleet,documents,maintenance,fuel,incidents,fines}`, and `PATCH /api/v1/traffic-fines/:fineId`.
- **Security considerations:**
  - All money stored as integer paise; fuel volume stored as integer mL (no floats).
  - Enforced `BR-10` in both Zod schema and PostgreSQL `CHECK` constraint (cannot attribute a traffic fine without instructor + evidence notes).
  - Branch scope checked on every query/mutation; Admin-only for documents, maintenance, fuel, and fines; Instructors/Receptionists/Admins can report vehicle incidents.
- **Tests executed and actual results:**
  - `npm run db:migrate` — PASS (exit 0)
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **43/43 passed**: shared 12, api 29, web 2)
  - `npm run build` — PASS (exit 0; web bundle `385.80 kB` JS / `13.66 kB` CSS)
- **Known issues:** Phase 5 is local only (not yet pushed to GitHub).
- **Next recommended task:** Push Phase 5 to GitHub, then proceed to **Phase 6 — Finance & Billing**.

---

## TASK-014 — Phase 6 Finance & Billing
- **Date:** 2026-12-26
- **Task description:** Implement Phase 6 Finance & Billing end-to-end across `packages/shared`, `apps/api`, PostgreSQL (`0010` & `0011`), and `apps/web`: invoices separating `SCHOOL_CHARGE` vs. `GOVT_RTO_FEE`, configurable GST defaulting to `0` bps (`POLICY_PENDING` per `OD-06`), custom installment schedules reconciling to invoice total, due-date extensions preserving `original_due_date`, manual late fees with mandatory reason (never automatic), partial/multiple idempotent offline payments (`CASH`/`CARD`/`UPI`/`OTHER`), row-locked refunds bounded by refundable balance, immutable DB triggers on financial history, server-computed summary distinguishing billed vs. gross collected vs. refunded vs. net collected vs. outstanding vs. overdue, printable receipt view, and Zod validation tests.
- **Files created:**
  - `packages/shared`: `src/phase6.ts`, `tests/phase6.test.ts`
  - `apps/api`: `src/db/schema/phase6.ts`, `drizzle/0010_late_timeslip.sql`, `drizzle/0011_finance_immutability_and_checks.sql`, `drizzle/meta/0010_snapshot.json`, `drizzle/meta/0011_snapshot.json`, `src/modules/finance/finance.routes.ts`
  - `apps/web`: `src/pages/PaymentsPage.tsx`
- **Files modified:**
  - `packages/shared/src/index.ts`
  - `apps/api/src/db/schema/index.ts`, `apps/api/src/app.ts`, `apps/api/drizzle/meta/_journal.json`
  - `apps/web/src/components/AppShell.tsx`, `apps/web/src/App.tsx`, `apps/web/src/pages/DashboardPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** Applied `0010` & `0011` (**38 tables live**): added `invoices`, `invoice_line_items`, `installments`, `installment_extensions`, `payments`, and `refunds` with `CHECK` constraints (`invoices_total_reconcile_check`, non-negative/positive amounts, `tax_rate_bps BETWEEN 0 AND 5000`, line type & payment method enums) and `prevent_financial_record_mutation()` triggers blocking `UPDATE`/`DELETE` on `payments`, `refunds`, and `installment_extensions`.
- **API changes:** Added `/api/v1/finance/summary`, `GET/POST /api/v1/invoices`, `POST /api/v1/invoices/:invoiceId/installments`, `POST /api/v1/installments/:installmentId/extensions`, `POST /api/v1/invoices/:invoiceId/late-fees`, `POST /api/v1/payments`, and `POST /api/v1/payments/:paymentId/refunds`.
- **Security & financial integrity considerations:**
  - All money stored and validated as integer paise only; client-supplied totals/statuses rejected via strict Zod schemas.
  - Totals and GST calculated strictly server-side; GST defaults to `0` bps and surfaces `POLICY_PENDING` (`OD-06`).
  - Payments and refunds require `idempotencyKey` (unique constraint + deduplication returning HTTP `200`).
  - Refunds lock the parent payment row via `SELECT ... FOR UPDATE` inside a DB transaction to prevent concurrent over-refunding.
  - `payments`, `refunds`, and `installment_extensions` are immutable at the PostgreSQL trigger level (`BR-07`).
  - RBAC & branch scoping enforced: `PAYMENT_READ` for reads, `PAYMENT_RECORD_OFFLINE` (Admin/Receptionist) for invoices & offline payments, `INSTALLMENT_EXTEND_DUE_DATE` (Admin only) for installment plans/extensions/manual late fees, `PAYMENT_REFUND` (Admin only) for refunds.
- **Tests executed and actual results:**
  - `npm run db:migrate` — PASS (exit 0)
  - Live PostgreSQL trigger & constraint proof (`verify-phase6-db.mjs`, rolled back cleanly) — PASS (**38 tables**, **12/12** checks blocked: `invoices_total_reconcile_check`, `invoices_subtotal_nonneg_check`, `invoice_lines_type_check`, `invoice_lines_tax_bps_check`, `payments_amount_positive_check`, `payments_idempotency_uidx`, and `UPDATE`/`DELETE` triggers on `payments`, `refunds`, and `installment_extensions`)
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **47/47 passed**: shared 16, api 29, web 2)
  - `npm run build` — PASS (exit 0; web bundle `427.98 kB` JS / `13.66 kB` CSS)
- **Known issues:** Phase 6 is local only (not yet pushed to GitHub). `OD-05` (refund calculation policy) and `OD-06` (GST rates/inclusive-exclusive/CGST-SGST-IGST) remain pending owner confirmation.
- **Next recommended task:** Commit and push Phase 6 to GitHub (using a generic commit message), then start **Phase 7 — RTO, Theory Tests, Portals, Compensation, Notifications & Optional Payment Gateway**.

---

## TASK-015 — Phase 7 RTO, Theory, Notifications, Compensation, Guardian Links & Gateway Boundary
- **Date:** 2026-12-26
- **Task description:** Implement Phase 7 modules across `packages/shared`, `apps/api`, PostgreSQL (`0012` & `0013`), and `apps/web`: RTO & Learner Licence workflow (`FR-RTO-01`–`09`, `BR-08`, `OD-14`), Theory Practice Tests with server-side grading (`FR-THEORY-01`–`04`), Notifications inbox & deduplicated outbox (`FR-NOTIFY-01`–`04`, `07`, `08`, `OD-08`), Instructor Compensation strictly from `COMPLETED` lessons (`FR-COMP-01`–`04`, `OD-07`), Parent/Guardian consent links & revocation (`BR-09`, `OD-09`), and fail-closed Payment Gateway adapter + HMAC-SHA256 webhook helper (`FR-PAY-12`).
- **Files created:**
  - `packages/shared`: `src/phase7.ts`, `tests/phase7.test.ts`
  - `apps/api`: `src/db/schema/phase7.ts`, `src/lib/payment-gateway.ts`, `drizzle/0012_perfect_silhouette.sql`, `drizzle/0013_phase7_checks.sql`, `drizzle/meta/0012_snapshot.json`, `drizzle/meta/0013_snapshot.json`, `src/modules/rto/rto.routes.ts`, `src/modules/theory/theory.routes.ts`, `src/modules/notifications/notifications.routes.ts`, `src/modules/compensation/compensation.routes.ts`, `src/modules/guardians/guardians.routes.ts`, `tests/payment-gateway.test.ts`
  - `apps/web`: `src/pages/{RtoPage,TheoryPage,NotificationsPage,CompensationPage}.tsx`
- **Files modified:**
  - `packages/shared/src/rbac.ts` (added `compensation.read`, `compensation.manage`), `packages/shared/src/index.ts`
  - `apps/api/src/db/schema/index.ts`, `apps/api/src/app.ts`, `apps/api/drizzle/meta/_journal.json`
  - `apps/web/src/components/AppShell.tsx`, `apps/web/src/App.tsx`, `apps/web/src/pages/DashboardPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** Applied `0012` & `0013` (**46 tables live**): added `rto_cases`, `test_appointments`, `theory_questions`, `theory_attempts`, `notifications`, `instructor_comp_rules`, `instructor_comp_records`, and `guardian_links` with domain `CHECK` constraints and `notifications_dedup_key_uidx`. Re-ran `npm run db:seed` to add `compensation.read` and `compensation.manage` idempotently.
- **API changes:** Added `/api/v1/rto/*`, `/api/v1/theory/*`, `/api/v1/notifications/*`, `/api/v1/compensation/*`, `/api/v1/learners/:learnerId/guardians`, `/api/v1/guardian-links/:linkId/revoke`, and fail-closed `POST /api/v1/webhooks/payments/:provider`.
- **Security considerations:**
  - Theory quiz endpoint strips `correctOptionIndex` and `explanation` for callers without `course.manage`; scoring runs strictly server-side.
  - Notifications inbox strictly scoped to `recipient_user_id = req.auth.userId`; deduplicated by unique `dedup_key`.
  - Compensation restricts Receptionist access via new `compensation.read` permission; Instructors can view only own records; only `COMPLETED` lessons count.
  - Guardian links default `canViewPayments: false`, require `consentNotes`, and revoking preserves learner history (`BR-09`).
  - Payment gateway webhook fails closed (`503`) until a provider & signing secret are configured; constant-time HMAC-SHA256 helper unit-tested.
- **Tests executed and actual results:**
  - `npm run db:migrate` & `npm run db:seed` — PASS (exit 0)
  - Live PostgreSQL constraint proof (`verify-phase7-db.mjs`, rolled back cleanly) — PASS (**46 tables**, `compensation.read`/`compensation.manage` seeded, **3/3** checks blocked)
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **53/53 passed**: shared 20, api 31, web 2)
  - `npm run build` — PASS (exit 0; web bundle `467.75 kB` JS / `13.66 kB` CSS)
- **Known issues:** Phase 7 is local only (not yet pushed). External email/SMS/WhatsApp providers (`OD-08`), compensation policy (`OD-07`), parent consent policy (`OD-09`), and payment gateway (`FR-PAY-12`) remain intentionally disabled/pending until owner confirmation.
- **Next recommended task:** Commit and push Phase 7 (generic commit message), then proceed to **Phase 8 — Dashboard KPIs, Safe CSV/PDF Exports, E2E Verification & Deployment Hardening**.

---

## TASK-016 — Phase 8 Live Dashboard KPIs, Reports, Safe CSV Exports & Backup Drill
- **Date:** 2026-12-26
- **Task description:** Implement Phase 8 across `packages/shared`, `apps/api`, `apps/web`, and `scripts/`: live branch-scoped operational/financial/fleet/RTO overview (`FR-REPORT-01`, `02`, `07`), audited formula-injection-safe CSV exports (CWE-1236, `FR-REPORT-08`), printable PDF report view, live Dashboard KPI strip, PostgreSQL `pg_dump` backup drill script (`scripts/backup-restore-check.mjs`), production dependency audit check, and security/unit tests.
- **Files created:**
  - `packages/shared`: `src/phase8.ts`, `tests/phase8.test.ts`
  - `apps/api`: `src/modules/reports/reports.routes.ts`, `tests/reports.security.test.ts`
  - `apps/web`: `src/pages/ReportsPage.tsx`
  - `scripts`: `backup-restore-check.mjs`
- **Files modified:**
  - `packages/shared/src/index.ts`
  - `apps/api/src/app.ts`
  - `apps/web/src/components/AppShell.tsx`, `apps/web/src/App.tsx`, `apps/web/src/pages/DashboardPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None (reads live data across existing 46 PostgreSQL tables).
- **API changes:** Added `GET /api/v1/reports/overview` (`report.view`) and `GET /api/v1/reports/export?type=...` (`report.export`).
- **Security considerations:**
  - `escapeCsvCell` prefixes `=`, `+`, `-`, `@`, `\t`, `\r` with `'` and applies RFC 4180 quoting (prevents spreadsheet formula injection CWE-1236).
  - Exports require `report.export` (Admin only), set `X-Content-Type-Options: nosniff` + `Content-Disposition: attachment`, and record `report.exported` audit events.
  - Added unauthenticated HTTP security tests for `/reports/overview`, `/reports/export`, and fail-closed `503` on `/webhooks/payments/:provider`.
  - Backup drill reads credentials via `.env` into child-process env without logging `DATABASE_URL` or passwords, and deletes its temporary dump immediately.
- **Tests executed and actual results:**
  - `node scripts/backup-restore-check.mjs` — PASS (`pg_dump` succeeded against live `firstgear`; temp dump cleaned up)
  - `npm audit --omit=dev` — 1 known HIGH advisory remains: `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`, requires breaking v4 upgrade)
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **58/58 passed**: shared 23, api 33, web 2)
  - `npm run build` — PASS (exit 0; web bundle `477.24 kB` JS / `13.66 kB` CSS)
- **Known issues:** Phase 8 is local only (not yet pushed). `zod` v4 upgrade, staging restore drill (`psql`), Admin MFA, external providers, malware scanning, and owner decisions `OD-01`–`OD-15` remain pre-production items.
- **Next recommended task:** Commit and push Phase 8 (generic commit message), then work through owner sign-offs (`OD-01`–`OD-15`) and pre-production deployment hardening.

---

## TASK-017 — UI/UX Interactive Polish & Audit Fixes
- **Date:** 2026-12-26
- **Task description:** Implement high-priority UI/UX audit findings from `ui_ux_audit_report.md` across `apps/web` with zero new npm dependencies.
- **Files created:**
  - `apps/web/src/components/Modal.tsx` (reusable accessible modal with `Escape`, backdrop click, scroll lock, and return focus)
  - `apps/web/src/components/Toast.tsx` (`ToastProvider` + `useToast` live notifications)
  - `apps/web/src/components/CommandPalette.tsx` (`Ctrl+K` / `⌘K` RBAC-filtered quick jump)
- **Files modified:**
  - `apps/web/src/api/client.ts` (added `todayIstIso()`)
  - `apps/web/src/index.css` (login hero SVG mask + scrim, mobile hero tightening, `@media print` rules for clean receipts/PDFs, responsive form grids `.fg-form-grid-2`/`.fg-line-item-row`/`.fg-inst-row`, filter chips, topbar bell badge, toast stack, command palette, mobile `"More"` bottom sheet, subtle card hover lift)
  - `apps/web/src/components/AppShell.tsx` (4 sidebar groups, `/vehicles/:id` breadcrumb, `Ctrl+K` button, live unread notification bell badge, mobile `"More"` bottom sheet exposing all permitted routes at `390px`)
  - `apps/web/src/App.tsx` (wrapped with `<ToastProvider>`)
  - `apps/web/src/pages/DashboardPage.tsx` (interactive card hover lift)
  - `apps/web/src/pages/PaymentsPage.tsx` (status filter chips, search box, responsive modal grids, `todayIstIso()`, toast feedback)
  - `apps/web/src/pages/{RtoPage,TheoryPage,NotificationsPage,CompensationPage,ReportsPage}.tsx` (skeleton loaders, `todayIstIso()`, error handling, toast feedback, responsive grids)
  - `apps/web/src/pages/{AuditLogPage,CoursesPage,EnquiriesPage,InstructorsPage,LearnersPage,SchedulePage,StaffPage,VehiclesPage}.tsx` (standardized on `<PageHeader>`)
  - `apps/web/src/pages/{SchedulePage,VehicleDetailPage}.tsx` (`todayIstIso()` date defaults)
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None (reuses existing `/notifications` for topbar unread badge)
- **Security considerations:** `CommandPalette` filters routes strictly by `hasPermission`; zero new dependencies added; zero auth/CSRF/RBAC controls altered.
- **Tests executed and actual results:**
  - `npm run test` — PASS (exit 0; **58/58 passed**: shared 23, api 33, web 2)
  - `npm run typecheck --workspace=@firstgear/web`, `npm run lint`, `npm run build --workspace=@firstgear/web` — verified after final type/lint cleanup.
- **Known issues:** Changes are local only (not yet pushed). Remaining future enhancements in `ui_ux_audit_report.md`: visual Day/Week calendar grid on `SchedulePage`, Dashboard/Reports charts, and minor missing edit dialogs (availability/leave, reschedule, learner edit, follow-up, guardian links UI).
- **Next recommended task:** Visually review updated screens (and commit/push when satisfied), then optionally build the visual Schedule Calendar grid or Dashboard charts.

---

## TASK-018 — Slice 1: Design Tokens & Flat Dispatch-Desk Primitives
- **Date:** 2026-12-26
- **Task description:** Implement approved Slice 1 from `dispatch_desk_redesign_plan.md`: WCAG `3:1+` input borders (`#7d8a87`), dark text on amber token (`--fg-accent-ink`), `tabular-nums`, flat surfaces (removed gradients, hover lifts, heavy shadows, nested-card table borders), `SessionMeter` (`Used / Reserved / Available`), `SideDrawer`, global offline status banner, token cleanup in `Brand.tsx` & `AppShell.tsx`, `caret-color` fix on non-editable UI, and modal migration on `CoursesPage`, `LearnersPage`, `TheoryPage`, and `CompensationPage` (adding missing `aria-label`s).
- **Files created:**
  - `apps/web/src/components/SessionMeter.tsx`
  - `apps/web/src/components/SideDrawer.tsx`
- **Files modified:**
  - `apps/web/src/index.css`
  - `apps/web/src/components/Brand.tsx`, `apps/web/src/components/AppShell.tsx`
  - `apps/web/src/pages/{CoursesPage,LearnersPage,TheoryPage,CompensationPage}.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None
- **Security considerations:** Zero new dependencies; real API data & RBAC preserved unchanged.
- **Tests executed and actual results:**
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **58/58 passed**: shared 23, api 33, web 2)
  - `npm run build --workspace=@firstgear/web` — PASS (exit 0; `487.82 kB` JS / `21.86 kB` CSS)
  - Browser check (`/login` at `390×844` & `1440×900`) — PASS (zero overflow, zero uncaught console errors, `#7d8a87` input borders via active stylesheet, flat `rgba(16,44,46,0.78)` hero copy backing).
- **Known issues:** Remaining 23 hand-rolled modals in `EnquiriesPage`, `InstructorsPage`, `LearnerDetailPage`, `PaymentsPage`, `RtoPage`, `SchedulePage`, `StaffPage`, and `VehiclesPage` remain to be migrated as those role slices execute. Authenticated screens could not be verified live in the built-in browser pane without signing in there.
- **Next recommended task:** Await approval for **Slice 2: Admin / Owner Dispatch Desk** (triage queue + inline vehicle breakdown reassignment drawer).

---

## TASK-019 — Slice 2: Admin / Owner Dispatch Desk & Breakdown Reassignment Drawer
- **Date:** 2026-12-26
- **Task description:** Implement approved Slice 2 from `dispatch_desk_redesign_plan.md`: replace the generic hero banner and identical 5-card stat grid on `DashboardPage` with a flat **Action Triage Queue** first + compact bordered `tabular-nums` summary strip second + quick-link row; migrate `VehiclesPage` modals to `<Modal>` and add an inline `SideDrawer` for reassigning affected future bookings to matching `AVAILABLE` vehicles.
- **Files created:** None
- **Files modified:**
  - `apps/web/src/index.css` (`.fg-triage-*`, `.fg-summary-strip`, `.fg-summary-cell`, `.fg-quick-links`, mobile `640px` stacking)
  - `apps/web/src/pages/DashboardPage.tsx` (prioritized triage queue across breakdowns, maintenance, overdue installments, expired/expiring vehicle docs, open incidents, unassigned traffic fines, LL expiry, pending enquiries)
  - `apps/web/src/pages/VehiclesPage.tsx` (`<Modal>` migration + non-modal `SideDrawer` calling `POST /api/v1/lessons/:id/reschedule` with matching `AVAILABLE` replacement vehicles + reason + conflict error retention)
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None (reuses existing `/reports/overview`, `/fleet/alerts`, `/vehicles`, `/rto/cases`, and `POST /lessons/:id/reschedule`).
- **Security considerations:** No new dependencies; `DashboardPage` gates `/reports/overview` & `/rto/cases` by `REPORT_VIEW` so non-staff roles do not fire unauthorized requests; vehicle reassignment checks `LESSON_RESCHEDULE` permission and relies on backend atomic exclusion constraints (`23P01`).
- **Tests executed and actual results:**
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **58/58 passed**: shared 23, api 33, web 2)
  - `npm run build --workspace=@firstgear/web` — PASS (exit 0; `493.20 kB` JS / `23.58 kB` CSS)
- **Known issues:** Changes are local only (not yet pushed). Authenticated dashboard & drawer could not be screenshotted in the built-in browser pane without signing in there.
- **Next recommended task:** Await approval for **Slice 3: Receptionist Front-Desk Flow** (Enquiry follow-up logger, Learner profile edit, direct `Create invoice` CTA from enrolment, Guardian links/consent UI, `SessionMeter` on `LearnerDetailPage`, debounced search).

---

## TASK-020 — Slice 3: Receptionist Front-Desk Flow & SessionMeter
- **Date:** 2026-12-26
- **Task description:** Implement approved Slice 3 from `dispatch_desk_redesign_plan.md`: close enquiry→enrolment→invoice→payment friction and integrate `SessionMeter` + Guardian consent links UI.
- **Files created:** None
- **Files modified:**
  - `apps/web/src/pages/EnquiriesPage.tsx` (follow-up logger `<Modal>` calling `POST /enquiries/:id/followups`, 300ms debounced search, `<Modal>` migration for New/Convert enquiry, `useToast()`)
  - `apps/web/src/pages/LearnersPage.tsx` (300ms debounced search)
  - `apps/web/src/pages/LearnerDetailPage.tsx` (`SessionMeter` per enrolment with `"Policy pending (reservation rule)"` note on `PRACTICAL`, Edit Profile `<Modal>` calling `PATCH /learners/:id`, direct `Create invoice` CTAs with `?learnerId=&enrolmentId=`, Guardian Links & Consent panel calling `GET/POST /learners/:id/guardians` and `POST /guardian-links/:id/revoke`, Reject Document `<Modal>`)
  - `apps/web/src/pages/PaymentsPage.tsx` (deep-link prefill of Create Invoice modal from `?learnerId=&enrolmentId=`, flat `.fg-summary-strip` replacing 5-card KPI grid)
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None (reuses existing Phase 2, 6 & 7 endpoints).
- **Security considerations:** Guardian link modal defaults `canViewPayments` off (`false`) and requires explicit `consentNotes`; revoking requires `USER_MANAGE` (`BR-09`); no new dependencies added.
- **Tests executed and actual results:**
  - `npm run typecheck` — PASS (exit 0)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **58/58 passed**: shared 23, api 33, web 2)
  - `npm run build --workspace=@firstgear/web` — PASS (exit 0; `506.55 kB` JS / `23.58 kB` CSS)
- **Known issues:** Vite reports an informational `>500 kB` chunk warning (route-level code splitting can be added later). Authenticated screens could not be screenshotted in the built-in browser pane without signing in there.
- **Next recommended task:** Await approval for **Slice 4: Schedule Dispatch Grid** (Instructor × Time 06:00–20:00 IST grid, live current-time line, clickable free gaps, conflict reasons in place, `SideDrawer` keeping calendar visible, explicit `< 3h` late-cancellation warning, and reschedule workflow).

---

## TASK-021 — Slices 4–6: Schedule Dispatch Grid, Instructor/Learner/Parent Homes & Vehicle Tabs
- **Date:** 2026-12-26
- **Task description:** Implement approved Slices 4, 5, and 6 from `dispatch_desk_redesign_plan.md` plus Slice 7 build/lint/test verification.
- **Files created:** None
- **Files modified:**
  - `apps/web/src/index.css` (`.fg-grid-wrap`, `.fg-dispatch-*`, `.fg-now-line`, `.fg-rate-pill`, `.fg-next-lesson-card`, `.fg-tabs`, `.fg-stepper`, `.fg-agenda-*`, `.fg-late-callout`, `.fg-early-callout`)
  - `apps/web/src/pages/SchedulePage.tsx` (Instructor × Time `06:00–20:00 IST` grid, live `NOW` line, clickable free gaps, non-modal `SideDrawer` for booking/rescheduling/details keeping calendar visible, tap-first topic chips + `44px` 1–5 skill rating pills, explicit `< 3h` amber-dark-text cancellation warning, Agenda view for mobile)
  - `apps/web/src/pages/DashboardPage.tsx` (role-aware landing views: Admin/Receptionist Dispatch Desk triage queue, Instructor `Next Lesson` card + thumb-reach `Start` + queue, Learner 5-second Home with `SessionMeter` + Licence Journey stepper, Parent read-only portal view per `BR-09`)
  - `apps/web/src/pages/VehicleDetailPage.tsx` (flat `.fg-summary-strip` + underline tabs: `Docs`, `Maintenance`, `Fuel`, `Incidents`, `Fines`)
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None (reuses existing Phase 2–8 endpoints).
- **Security considerations:** Zero new dependencies; `Parent` home is strictly read-only with zero mutating CTAs; real API auth/RBAC/CSRF/DB exclusion constraints preserved unchanged.
- **Tests executed and actual results:**
  - `npm run typecheck` — PASS (exit 0; 0 errors across `shared`, `api`, `web`)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **58/58 passed**: shared 23, api 33, web 2)
  - `npm run build` — PASS (exit 0; all 3 workspaces; `web` bundle `523.89 kB` JS / `27.94 kB` CSS)
- **Known issues:** Remaining items for future polish: migrate remaining raw modals on `InstructorsPage`, `RtoPage`, `StaffPage`, and `PaymentsPage` to shared `<Modal>`; add route-level lazy code splitting to resolve Vite's informational `>500 kB` chunk warning; wire Learner Home `SessionMeter` & Licence Journey stepper directly to learner-specific API endpoints once learner accounts are provisioned; test authenticated views live across all 5 roles with real users.
- **Next recommended task:** Commit and push all Dispatch Desk UI/UX slices (generic commit message, keeping `FirstGear_figma/` untracked), then conduct live multi-role testing with real users.

---

## TASK-022 — Critical Security & Financial Integrity Fixes (Isolated `firstgear_test` DB)
- **Date:** 2026-12-26
- **Task description:** Reproduce and fix P0 critical security, booking, and financial integrity defects using TDD (failing integration test first, root-cause server fix, passing verification, full suite) strictly against isolated PostgreSQL database `firstgear_test` (`firstgear` untouched). Committed each fix separately.
- **Files created:**
  - `apps/api/src/modules/auth/scope.ts`
  - `apps/api/tests/phase1.critical.integration.test.ts`
- **Files modified:**
  - `apps/api/src/modules/learners/{learners.helpers,learners.routes}.ts`
  - `apps/api/src/modules/documents/documents.routes.ts`
  - `apps/api/src/modules/scheduling/scheduling.routes.ts`
  - `apps/api/src/modules/progress/progress.routes.ts`
  - `apps/api/src/modules/finance/finance.routes.ts`
  - `apps/api/src/modules/rto/rto.routes.ts`
  - `apps/api/src/modules/guardians/guardians.routes.ts`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - **Fix 1 (`88bc23b`, `SEC-02`, `SEC-03`, `SEC-06`, `PAR-04`):** Added centralized deny-by-default helper `resolveAccessibleLearnerIds` / `assertLearnerAccessible` in `scope.ts` (Learner: own `learners.user_id`; Instructor: assigned via `lessons`; Parent: active unrevoked `guardian_links` + optional consent flag; unknown/unlinked: `[]`). Applied to `GET /learners`, `GET /learners/:id`, `POST /learners/:id/documents`, `GET /documents/:id/download`, `GET /lessons`, `GET /lessons/:id/record`, `GET /learners/:id/progress`, `GET /finance/summary`, `GET /invoices`, `GET /rto/cases`, and `GET /learners/:id/guardians`.
  - **Fix 2 (`0a2cece`, `BOOK-13`):** Added server-time guard in `validateBookingEligibility` (`input.startsAt.getTime() <= Date.now()`) rejecting past-start bookings (`POST /lessons`) and past-start reschedules (`POST /lessons/:id/reschedule`) with `400 VALIDATION_ERROR`.
  - **Fix 3 (`PAY-02`):** Moved invoice lookup inside the `POST /payments` transaction with `SELECT ... FROM invoices WHERE id = ... FOR UPDATE`, re-checked idempotency key under the lock, computed `outstandingPaise = total_paise - (sum(payments) - sum(refunds))`, and rejected overpayments with `409 CONFLICT` so concurrent payments cannot exceed invoice total.
- **Database changes:** Created and migrated isolated `firstgear_test` database (no schema changes; `firstgear` untouched).
- **API changes:** Tightened authorization scoping and server-side validation/locking on existing endpoints listed above; no route signature changes.
- **Security considerations:**
  - Verified deny-by-default object-level scoping across Learner, Instructor, Parent (including revoked link & `can_view_payments=false`), and unauthenticated document download (`401`).
  - Verified `POST /payments` rejects overpayments and serializes concurrent payments (`[201, 409]`).
  - Verified `LES-01/LES-02` single session consumption, `CAN-01/02/03` server-time 3-hour cutoff (`3h1m`→`false`, `3h0m`→`false`, `2h59m`→`true`), and `PAY-07` concurrent refunds (`[201, 409]`).
  - Zero new dependencies; zero owner policy values invented (all 7 blank decisions remain `Policy pending`).
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (integration test asserts `current_database().endsWith('_test')`); unit tests use no database.
  - **Reproduction failures confirmed before fixes:**
    - `SEC-02`, `SEC-03`, `PAR-04` leaked cross-learner records prior to Fix 1.
    - `BOOK-13` returned `201` instead of `400` on `2025-01-10T09:00:00+05:30` prior to Fix 2.
    - `PAY-02` returned `201` instead of `409` on `300001 > 300000` prior to Fix 3.
  - **After Fix 1:** `phase1.critical.integration.test.ts` — 7/9 passed (`BOOK-13` & `PAY-02` failing as expected).
  - **After Fix 2:** `phase1.critical.integration.test.ts` — 8/9 passed (`PAY-02` failing as expected).
  - **After Fix 3:** `phase1.critical.integration.test.ts` — **9/9 passed** (1.59s).
  - `npm run typecheck` — PASS (exit 0; `shared`, `api`, `web`)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **67/67 passed**: `shared` 23/23, `api` 42/42, `web` 2/2)
  - `npm run build` — PASS (exit 0; `web` bundle `523.89 kB` JS / `27.94 kB` CSS)
- **Known issues:**
  - Earlier Dispatch Desk UI/UX edits (Slices 1–6) and `PROJECT_CONTEXT.md`/`TASK_LOG.md` updates remain uncommitted locally; `FirstGear_figma/` remains untracked.
  - Commits are local only (not yet pushed to GitHub).
  - `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`) still requires a breaking major upgrade to Zod v4.
  - All 7 owner policy questions remain blank (`Policy pending`).
- **Next recommended task:** Await owner approval before starting **Phase 2: Booking and Policy** remediation (`BOOK-05`, `SET-01`, `NOT-01`, `NOT-02`, plus owner-decided policy rules).

---

## TASK-023 — Configurable Booking Policy, Audited Admin Settings & Deduplicated Notifications
- **Date:** 2026-12-26
- **Task description:** Implement approved Phase 2 QA remediation (`BOOK-05`, `SET-01`, `NOT-01`, `NOT-02`) with TDD against isolated PostgreSQL database `firstgear_test` (`firstgear` untouched), keeping all undecided owner rules (`BOOK-09`, `CAN-06`, `CAN-07`, `PAY-09`, `AUTH-05` email provider) strictly `Policy pending`.
- **Files created:**
  - `packages/shared/src/settings.ts`
  - `apps/api/src/modules/settings/{settings.service,settings.routes}.ts`
  - `apps/api/src/modules/notifications/notifications.service.ts`
  - `apps/api/tests/phase2.booking-policy.integration.test.ts`
  - `apps/web/src/pages/SettingsPage.tsx`
- **Files modified:**
  - `packages/shared/src/index.ts`
  - `apps/api/src/modules/scheduling/{scheduling.rules,scheduling.routes}.ts`
  - `apps/api/src/modules/notifications/notifications.routes.ts`
  - `apps/api/src/app.ts`
  - `apps/api/package.json` (`--no-file-parallelism` so DB integration test files don't race on `firstgear_test`)
  - `apps/api/tests/scheduling.rules.test.ts`
  - `apps/web/src/{App.tsx,components/AppShell.tsx,pages/NotificationsPage.tsx}`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - Reused existing `school_settings` table (no migration needed; respects `school_settings_status_check` allowing `PENDING_POLICY` / `CONFIRMED`).
  - Added branch-scoped `GET/PATCH /api/v1/settings` (`SETTINGS_READ` / `SETTINGS_MANAGE` + CSRF), audited via `settings.updated`, returning `flaggedConflicts` for future active lessons overlapping newly added holidays or updated operating hours, plus read-only `pendingPolicies`.
  - Updated `validateBookingEligibility` to enforce dynamic `operating_hours`, `holidays`, and `pickup_travel_buffer_minutes` (`0` allows back-to-back; `> 0` blocks tighter gaps for same instructor or vehicle with `409 SLOT_CONFLICT`, excluding self on reschedule).
  - Added atomic, deduplicated `IN_APP` notifications (`onConflictDoNothing` on `dedup_key`) on `BOOKED`, `RESCHEDULED` (notifying both previous and new instructor on swap), and `CANCELLED` strictly to learner, instructor(s), and active unrevoked schedule-consented guardians (`NOT-01`).
  - Added `POST /api/v1/notifications/dispatch-reminders` (`SETTINGS_MANAGE` + CSRF) targeting active blocking lessons in tomorrow's `Asia/Kolkata` IST window only, deduplicated per `(lesson, date, recipient)` (`NOT-02`), plus Admin button in `NotificationsPage.tsx`.
- **Database changes:** None (reused `school_settings` and `notifications`). Tested strictly on `firstgear_test`.
- **API changes:** Added `GET /api/v1/settings`, `PATCH /api/v1/settings`, and `POST /api/v1/notifications/dispatch-reminders`.
- **Security considerations:**
  - Settings read/write gated by `SETTINGS_READ` / `SETTINGS_MANAGE` + CSRF; non-admins return `403`.
  - Reminder dispatch gated by `SETTINGS_MANAGE` + CSRF and audited (`notification.reminders_dispatched`).
  - Unconsented or revoked guardians never receive lesson notifications or reminders.
  - Zero new dependencies; no invented policy values; `AUTH-05` email provider remains unconfigured.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - **Baseline before implementation:** `phase2.booking-policy.integration.test.ts` — 5/5 failed (`404` missing routes, empty notification arrays).
  - **After implementation:** `phase2.booking-policy.integration.test.ts` — **5/5 passed** (`1.07s`).
  - `npm run typecheck` — PASS (exit 0; `shared`, `api`, `web`)
  - `npm run lint` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test` — PASS (exit 0; **74/74 passed**: `shared` 23/23, `api` 49/49, `web` 2/2)
  - `npm run build` — PASS (exit 0; `web` bundle `536.54 kB` JS / `27.94 kB` CSS)
- **Known issues:**
  - `App.tsx`, `AppShell.tsx`, `NotificationsPage.tsx`, `PROJECT_CONTEXT.md`, and `TASK_LOG.md` remain uncommitted alongside earlier local Dispatch Desk UI/UX edits (avoiding mixing unrelated UI/UX edits into backend commits). `FirstGear_figma/` remains untracked.
  - All undecided owner policies (`BOOK-09`, `CAN-06`, `CAN-07`, `PAY-09`, `AUTH-05` email provider) remain `Policy pending`.
  - `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`) still requires a breaking major upgrade to Zod v4.
- **Next recommended task:** Await owner approval before starting **Phase 3: Missing Features** remediation.

---

## TASK-024 — Missing Features Implementation & Backend/Ops QA Verification
- **Date:** 2026-12-26
- **Task description:** Execute approved Phase 3 (missing features) and Phase 4 (load test, backup/restore verification, and final QA matrix recount) strictly on isolated databases `firstgear_test` and `firstgear_restore_check` (`firstgear` untouched), preserving undecided policy items (`VEH-03`, `ENR-08`, `BOOK-09`, `CAN-06`, `CAN-07`, `PAY-09`, `AUTH-05`) as `Policy pending`.
- **Files created:**
  - `packages/shared/src/imports.ts`
  - `apps/api/drizzle/0014_qa_missing_features.sql`
  - `apps/api/src/db/seed-test-accounts.ts`
  - `apps/api/src/modules/imports/imports.routes.ts`
  - `apps/api/tests/phase3.missing-features.integration.test.ts`
- **Files modified:**
  - `packages/shared/src/{index,phase3,phase4,phase8}.ts`
  - `apps/api/drizzle/meta/_journal.json`
  - `apps/api/src/db/schema/{phase3,phase4}.ts`
  - `apps/api/src/modules/auth/scope.ts`
  - `apps/api/src/modules/progress/progress.routes.ts`
  - `apps/api/src/modules/notifications/notifications.service.ts`
  - `apps/api/src/modules/scheduling/scheduling.routes.ts`
  - `apps/api/src/modules/reports/reports.routes.ts`
  - `apps/api/src/app.ts`
  - `apps/web/src/pages/{DashboardPage,InstructorsPage,ReportsPage,SchedulePage}.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - `PROG-01`: added `lesson_records.private_notes`, stripped server-side (`null`) for `LEARNER`/`PARENT` callers on both `GET /lessons/:id/record` and `GET /learners/:id/progress`; separated UI fields in `SchedulePage.tsx`.
  - `LEAD-06`: nullable `lessons.enrolment_id`/`learner_id` with `lessons_subject_check` CHECK constraint + `POST /api/v1/enquiries/:enquiryId/trial` keeping `trialFeeStatus: 'POLICY_PENDING'`.
  - `BOOK-14`: optional `preferred_instructor_note` persisted & shown as preference (not guarantee).
  - `REP-03`: optional IST `dateFrom`/`dateTo` filter on `GET /reports/overview` and `GET /reports/export` + date inputs in `ReportsPage.tsx`.
  - `NFR-04`: `POST /api/v1/admin/import-opening-balances` with `dryRun`, full row validation, atomic rollback on any error, and audited commit.
  - `AUTH-01`: safe non-production `seed-test-accounts.ts` reading `SEED_TEST_PASSWORD` from env.
  - `PAR-01`: live linked lessons & progress links on Parent read-only Home (`DashboardPage.tsx`).
  - `INS-01`/`INS-02`: weekly availability & emergency leave `SideDrawer` on `InstructorsPage.tsx`.
  - `LES-07`: `localStorage` draft autosave (`fg_lesson_draft:${lessonId}`) clearing on server save.
  - `LES-08`: filtered out `CLUTCH_CONTROL` & `GEAR_SHIFTING` for `TWO_WHEELER` lessons in `SchedulePage.tsx`.
- **Database changes:** Added & applied `0014_qa_missing_features.sql` strictly to `firstgear_test` (NOT yet applied to `firstgear`).
- **API changes:** Added `POST /api/v1/enquiries/:enquiryId/trial`, `POST /api/v1/admin/import-opening-balances`, and `dateFrom`/`dateTo` query params on `/reports/overview` and `/reports/export`.
- **Security considerations:**
  - `privateNotes` stripped server-side for `LEARNER` and `PARENT` (never merely hidden in CSS).
  - `seed-test-accounts.ts` refuses `NODE_ENV === 'production'` and rejects hardcoded passwords.
  - Opening-balance importer gated by `SETTINGS_MANAGE` + CSRF + atomic transaction + audit log.
  - Zero new dependencies added.
- **Tests executed and actual results:**
  - `phase3.missing-features.integration.test.ts` (`firstgear_test`) — **4/4 passed** (`1.15s`).
  - `npm run typecheck` — **PASS** (exit 0: `shared`, `api`, `web`).
  - `npm run lint` — **PASS** (exit 0; 0 errors, 0 warnings).
  - `npm run test` — **PASS** (**78/78**: `shared` 23/23, `api` 53/53, `web` 2/2).
  - `npm run build` — **PASS** (exit 0; `web` `547.45 kB` JS / `27.94 kB` CSS).
  - `NFR-03` backup/restore drill (`nfr03-backup-restore.mjs`): `pg_dump` `firstgear_test` → `psql` clean `firstgear_restore_check` → **46/46 tables matched, 0 mismatches** (cleaned up).
  - `NFR-02` load & concurrency (`nfr02-load-check.mjs`, `firstgear_test`): **1,440 learners + 1,440 enrolments** (`58 ms` insert, `1.33 ms` paginated query, `8.41 ms` agg) + **10 concurrent bookings → 1 win / 9 `23P01`**.
  - Final QA matrix count (`count-qa-rows.mjs`): **117 rows — 74 `PASS`, 0 `FAIL`, 17 `PARTIAL`, 26 `NOT RUN`** (`0` duplicates).
- **Known issues:**
  - Interactive signed-in browser checks across all 5 roles (`UI-01..05`, `UI-07`, `UI-08`, `NFR-01`, and browser-only flows) remain pending an authenticated browser session inside the built-in browser pane.
  - `0014_qa_missing_features.sql` has not yet been applied to `firstgear`.
  - Earlier Dispatch Desk UI/UX edits + Phase 2/3 frontend wiring files + `PROJECT_CONTEXT.md`/`TASK_LOG.md` remain uncommitted locally (`FirstGear_figma/` untracked).
  - `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`) still requires a breaking major upgrade to Zod v4.
- **Next recommended task:** Sign in across all 5 roles to execute the remaining 26 `NOT RUN` browser tests, resolve owner decisions (`OD-01`–`OD-15`), apply migration `0014` to `firstgear`, and decide on committing/pushing pending UI/UX edits and commits to GitHub.

---

## TASK-025 — Apply Migration `0014` to Live `firstgear` Database
- **Date:** 2026-12-26
- **Task description:** Apply `0014_qa_missing_features.sql` to the live dev/demo PostgreSQL database `firstgear` via `npm run db:migrate`, verify all added columns/constraints and intact row counts, check live API health, and inspect production dependency advisories.
- **Files created:** None
- **Files modified:** `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** Applied `0014_qa_missing_features.sql` to `firstgear`. Verified `lesson_records.private_notes`, `lessons.{is_trial,enquiry_id,preferred_instructor_note}` (plus nullable `enrolment_id`/`learner_id`), `vehicles.is_gearless`, and `lessons_subject_check`. Existing counts intact (`branches=1`, `users=4`, `learners=3`, `lessons=0`, `invoices=0`, `payments=0`, `school_settings=8`).
- **API changes:** None (`GET http://localhost:4000/api/v1/health` verified `{"status":"ok","database":"connected"}`).
- **Security considerations:** Zero secrets printed or stored. Confirmed `firstgear` currently contains `ADMIN`, `RECEPTIONIST`, and `INSTRUCTOR` accounts only (no `LEARNER`/`PARENT` portal accounts yet).
- **Tests executed and actual results:**
  - `npm run db:migrate` — PASS (exit 0)
  - `verify-firstgear-0014.mjs` — PASS (`7` columns verified, `lessonsSubjectCheckPresent: true`)
  - `GET http://localhost:4000/api/v1/health` — PASS (`{"status":"ok","database":"connected"}`)
- **Known issues:** `zod` major upgrade (v3 → v4) and signed-in 5-role browser UAT remain pending.
- **Next recommended task:** Seed linked Learner/Parent test accounts if desired, run signed-in 5-role browser UAT, and upgrade `zod` to v4.

---

## TASK-026 — Upgrade Zod v3 to `4.6.7` (Zero Production Vulnerabilities)
- **Date:** 2026-12-26
- **Task description:** Upgrade `zod` from `^3.24.1` to `^4.6.7` across `packages/shared` and `apps/api` to resolve high production dependency advisory `GHSA-mrhx-c7xc-m3w5`, migrate breaking Zod v4 syntax, and verify full suite and production audit.
- **Files created:** None
- **Files modified:**
  - `packages/shared/package.json`
  - `packages/shared/src/schemas.ts` (`errorMap` → `error` on 2 `z.enum` calls)
  - `apps/api/package.json`
  - `apps/api/src/middleware/validate.ts` (`z.ZodType<TOutput, z.ZodTypeDef, TInput>` → `<TSchema extends z.ZodType>(...): z.output<TSchema>`)
  - `package-lock.json`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None (validation behavior preserved; strict unknown-key rejection verified by HTTP tests).
- **Security considerations:** `npm audit --omit=dev` dropped from `1` high vulnerability to **`0` vulnerabilities**.
- **Tests executed and actual results:**
  - `npm audit --omit=dev` — **PASS** (`found 0 vulnerabilities`)
  - `npm run typecheck` — **PASS** (exit 0: `shared`, `api`, `web`)
  - `npm run lint` — **PASS** (exit 0; 0 errors, 0 warnings)
  - `npm run test` — **PASS** (**78/78**: `shared` 23/23, `api` 53/53 on `firstgear_test`, `web` 2/2)
  - `npm run build` — **PASS** (exit 0; `web` `581.69 kB` JS / `27.94 kB` CSS)
- **Known issues:** Vite logs two harmless Rollup `@__PURE__` annotation info notices from `zod/v4/core/*` and the informational `>500 kB` chunk warning.
- **Next recommended task:** Complete signed-in 5-role browser UAT inside the built-in browser pane.

---

## TASK-027 — Resizable Sidebar Drag Handle
- **Date:** 2026-12-27
- **Task description:** Make the desktop sidebar adjustable by dragging its right edge, with keyboard support, double-click reset, and `localStorage` persistence while preserving compact collapse behavior.
- **Files created:** None
- **Files modified:**
  - `apps/web/src/components/AppShell.tsx`
  - `apps/web/src/index.css`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - Drives both `.fg-sidebar` and `.fg-main-wrap` through the existing `--fg-sidebar-width` CSS custom property (default `244px`, clamped `180px`–`400px`).
  - Added `.fg-sidebar-resizer` (`role="separator"`, `aria-orientation="vertical"`, `aria-valuemin`/`max`/`now`, `tabIndex={0}`) hidden while collapsed (`compact`) or on mobile/print.
  - Supports pointer drag (disabling CSS transition while dragging for zero lag), double-click reset to `244px`, keyboard arrows (`±16px`, `Shift` `±32px`, `Home`/`End`), and `localStorage` persistence (`fg_sidebar_width`).
  - Highlights with existing `var(--fg-accent)` design token on hover, focus, and drag (no hardcoded colors).
- **Database changes:** None
- **API changes:** None
- **Security considerations:** Pure UI layout preference stored safely with try/catch in `localStorage` and clamped to numeric bounds.
- **Tests executed and actual results:**
  - `npm run typecheck --workspace=@firstgear/web` — PASS (exit 0)
  - `npx eslint apps/web/src/components/AppShell.tsx` — PASS (exit 0; 0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/web` — PASS (2/2)
  - `npm run build --workspace=@firstgear/web` — PASS (exit 0; `28.42 kB` CSS / `583.02 kB` JS)
- **Known issues:** Changes are local only (not yet committed/pushed). Live drag verification requires a signed-in desktop session in the browser.
- **Next recommended task:** Commit/push when ready, and sign in inside the built-in browser pane to run the 5-role UAT pass.

---

## TASK-028 — Server-Driven Post-Sign-In Routing, Multi-Role Chooser, Forced Temp Password & Five Role Landing Screens
- **Date:** 2026-12-27
- **Task description:** Implement the approved plan `role_landing_and_routing_plan.md`: canonical role homes (`/admin`, `/desk`, `/instructor`, `/home`, `/parent`), safe internal redirect validation, multi-role workspace chooser & switcher, forced temporary-password change (`must_change_password`), `/auth/me` error-with-retry screen, dedicated `/home/{learner,parent,instructor,front-desk}` endpoints, upgraded landing views in `DashboardPage.tsx`, and automated tests against `firstgear_test`.
- **Files created:**
  - `packages/shared/src/{routing,home}.ts`
  - `packages/shared/tests/routing.test.ts`
  - `apps/api/drizzle/0015_must_change_password.sql`
  - `apps/api/src/modules/home/home.routes.ts`
  - `apps/api/tests/role-landing.integration.test.ts`
  - `apps/web/src/pages/{ChangePasswordPage,ChooseWorkspacePage}.tsx`
- **Files modified:**
  - `packages/shared/src/{dtos,errors,index}.ts`
  - `apps/api/drizzle/meta/_journal.json`
  - `apps/api/src/db/schema/index.ts`
  - `apps/api/src/middleware/auth.ts`
  - `apps/api/src/modules/auth/{auth.repository,auth.service}.ts`
  - `apps/api/src/app.ts`
  - `apps/web/src/auth/AuthContext.tsx`
  - `apps/web/src/App.tsx`
  - `apps/web/src/components/AppShell.tsx`
  - `apps/web/src/pages/{LoginPage,DashboardPage,SchedulePage}.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - `resolveSafeRedirect` / `isSafeInternalPath` / `canAccessPath` / `resolveActiveRole` strictly use server-returned roles/permissions and block external URLs (`https://`, `//`, `\`, `javascript:`), auth loops, and unauthorized paths.
  - Added `users.must_change_password` + `requireAuth` server guard returning `403 PASSWORD_CHANGE_REQUIRED` on all non-exempt API routes until changed via `/auth/change-password`.
  - Upgraded `DashboardPage.tsx` (zero duplicate pages): Admin Dispatch Desk (breakdowns, unassigned, approvals, overdue, expiring docs, then numbers), Receptionist Front Desk (today's schedule, follow-ups due, incomplete docs, payments due + New enquiry / Book lesson / Record payment CTAs), Instructor My Schedule (today's IST list + Next Lesson with pickup, vehicle, last practice notes, and `/schedule?lessonId=<id>&record=1` deep link), Learner Home (real ledger balance, pending docs, balance due, licence step, `Book lesson`, no-enrolment next steps), Parent Overview (child picker, read-only attendance/progress/balance, consent-gated payments, revoked zero-data state).
  - Kept RBAC unchanged (`LEARNER` does not get `LESSON_SCHEDULE`; `"Self-booking policy pending"` shown). Zero demo role switcher in production.
- **Database changes:** Created `0015_must_change_password.sql` and applied **to `firstgear_test` only** (`firstgear` untouched pending approval).
- **API changes:** Added `GET /api/v1/home/{learner,parent,instructor,front-desk}`, exposed `user.mustChangePassword`, added `PASSWORD_CHANGE_REQUIRED` (`403`) guard in `requireAuth`.
- **Security considerations:** Server enforces role scoping, `mustChangePassword` lock, parent `canViewPayments` consent gate, stripped `privateNotes` for Learner/Parent, revoked zero-data response, and safe redirect allowlist.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - `npm run typecheck` — **PASS** (exit 0: `shared`, `api`, `web`).
  - `npm run lint` — **PASS** (exit 0; 0 errors, 0 warnings).
  - `npm run test` — **PASS** (**86/86**: `shared` 27/27, `api` 57/57, `web` 2/2).
  - `npm run build` — **PASS** (exit 0; `web` `28.42 kB` CSS / `606.87 kB` JS).
- **Known issues:**
  - Migration `0015_must_change_password.sql` must be applied to `firstgear` (`npm run db:migrate`) before signing in on the live dev app (`http://localhost:5173`), since the hot-reloaded dev API now selects `users.must_change_password`.
  - Signed-in 5-role browser screenshots (`390`, `834`, `1440px`) are pending applying `0015` to `firstgear` and signing in inside the built-in browser pane.
  - Changes are local (uncommitted).
- **Next recommended task:** Apply `0015` to `firstgear`, run signed-in 5-role browser UAT screenshots, and commit/push `TASK-027` + `TASK-028`.

---

## TASK-029 — Fix Cross-User Sign-Out Redirect Leak & Enforce Per-User Session Expiry Return
- **Date:** 2026-12-27
- **Task description:** Reproduce and fix the bug where signing out as Instructor on `/theory` and signing in as Admin landed Admin on `/theory` instead of `/admin`. Override the previous return-to-page rule so deliberate sign-out clears all transient state, drafts, and return targets and every subsequent sign-in goes to that role's home; allow return-to-previous-page only on session expiry for the exact same `userId`.
- **Files created:**
  - `apps/web/tests/logout-redirect.test.tsx`
- **Files modified:**
  - `apps/web/src/api/client.ts` (dispatches `fg:session-expired` event on non-`/auth/` HTTP `401`)
  - `apps/web/src/auth/AuthContext.tsx` (synchronous deliberate logout cleanup of `sessionStorage` + `fg_lesson_draft:*`, cross-tab `fg_auth_logout_at` `storage` sync, `{ userId, path }` `fg_expiry_return` strictly on expiry and consumed only when matching `userId`)
  - `apps/web/src/App.tsx` (`RequireAuth` redirects to `/login` with `state={null}`)
  - `apps/web/src/pages/LoginPage.tsx` (ignores `location.state.from`, `?redirect=`, and `?next=`; only uses `consumeExpiryReturnForUser(user.id)` validated via `resolveSafeRedirect`, otherwise `getRoleHomePath(activeRole)`)
  - `apps/web/src/components/AppShell.tsx`, `apps/web/src/pages/{ChangePasswordPage,ChooseWorkspacePage}.tsx` (`navigate('/login', { replace: true, state: null })`)
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None (note: `0015_must_change_password.sql` was also applied to `firstgear` immediately prior so live login works).
- **API changes:** None
- **Security considerations:**
  - Prevents cross-user route, draft note (`fg_lesson_draft:*`), and `sessionStorage` inheritance on shared browsers.
  - Prevents open/stale `?redirect=` and `?next=` hijacking after sign-out.
  - Cross-tab logout immediately clears the other tab's session without preserving a return path.
  - `fg_active_role:${userId}` remains strictly scoped per user ID and validated against server `roles`.
- **Tests executed and actual results:**
  - **Reproduction before fix (`logout-redirect.test.tsx`):** failed on both `fg_lesson_draft:*` retention and stale `?redirect=%2Ftheory&next=%2Ftheory` landing Admin on `/theory` instead of `/admin`.
  - **After fix:**
    - `npm run typecheck --workspace=@firstgear/web` — **PASS**
    - `npm run lint` — **PASS** (0 errors, 0 warnings)
    - `npm run test --workspace=@firstgear/web` — **PASS** (**10/10**: `logout-redirect.test.tsx` 8/8, `ui.test.tsx` 2/2)
    - `npm run build --workspace=@firstgear/web` — **PASS** (`28.42 kB` CSS / `608.36 kB` JS)
- **Known issues:**
  - Live interactive browser verification across real signed-in accounts (`Instructor → Admin`, `Admin → Instructor`, `Learner → Parent`, Back button, two browser tabs) was not executed in the built-in browser pane because the browser pane is signed out and passwords are not stored in chat/repo.
  - Note `logout-redirect.test.tsx` emits harmless React `act(...)` test warnings when dispatching synthetic window events directly.
- **Next recommended task:** Verify manually in browser across accounts (and commit/push `TASK-027`–`TASK-029` when ready).

---

## TASK-030 — Fix Modal Focus Jumping Back to First Input While Typing
- **Date:** 2026-12-27
- **Task description:** Fix the bug reported in Enquiries → New Enquiry where typing into the Mobile/Phone number field wrote 1–2 digits and jumped focus back to Full name.
- **Root cause:** In `apps/web/src/components/Modal.tsx`, the `useEffect` managing initial focus (`window.setTimeout(() => focusable?.focus(), 0)`), body scroll lock, Escape key handling, and return-focus listed `[onClose]` in its dependency array. Callers across the app (including `EnquiriesPage.tsx`) pass inline `onClose={() => setShowCreate(false)}` callbacks, so every keystroke triggered a state update, re-rendered the parent with a new `onClose` identity, re-ran the effect, and forcibly returned focus to the first focusable input (`Full name`). This affected all 14 `<Modal>` usages across 8 pages (`EnquiriesPage`, `LearnersPage`, `LearnerDetailPage`, `CoursesPage`, `VehiclesPage`, `SchedulePage`, `TheoryPage`, `CompensationPage`).
- **Files created:**
  - `apps/web/tests/modal-focus.test.tsx`
- **Files modified:**
  - `apps/web/src/components/Modal.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - Stored `onClose` in `onCloseRef` synced via a dedicated `useEffect`, kept the Escape `keydown` handler calling `onCloseRef.current()`, and changed the mount/unmount focus & scroll-lock effect dependencies from `[onClose]` to `[]`.
  - Confirmed `apps/web/src/components/SideDrawer.tsx` only registers an Escape listener (no focus manipulation).
  - Confirmed `EnquiriesPage.tsx` phone input and debounced duplicate lookup have no `autoFocus`, unstable `key`, or nested component definitions.
- **Database changes:** None
- **API changes:** None
- **Security considerations:** No authorization, validation, or backend behavior changed. Escape dismiss and return-focus behavior preserved.
- **Tests executed and actual results:**
  - **Before fix:** `npm run test --workspace=@firstgear/web -- tests/modal-focus.test.tsx` — **FAIL** as expected (`expected <input id="t-name" value></input> to be <input id="t-phone" value="9"></input>`).
  - **After fix:**
    - `npm run typecheck --workspace=@firstgear/web` — **PASS** (exit 0)
    - `npm run lint` — **PASS** (exit 0; 0 errors, 0 warnings)
    - `npm run test --workspace=@firstgear/web` — **PASS** (**12/12**: `modal-focus.test.tsx` 2/2, `ui.test.tsx` 2/2, `logout-redirect.test.tsx` 8/8)
    - `npm run build --workspace=@firstgear/web` — **PASS** (exit 0; `28.42 kB` CSS / `608.42 kB` JS)
- **Known issues:**
  - Vite emits the existing informational `>500 kB` chunk warning and two harmless `zod/v4/core` Rollup annotation notices.
  - `logout-redirect.test.tsx` emits existing React `act(...)` test warnings on synthetic window event dispatches.
  - Live signed-in browser check of New Enquiry was not executed inside the signed-out built-in browser pane.
- **Next recommended task:** Verify typing a full 10-digit phone number in New Enquiry in the browser; commit and push when ready.

---

## TASK-031 — Block Past Follow-Up Dates in Enquiries (API + UI)
- **Date:** 2026-12-27
- **Task description:** Prevent users from entering a past follow-up date when creating an enquiry or logging a follow-up (and when changing `followUpDate` via `PATCH`), enforced on both server (IST) and client.
- **Files created:**
  - `apps/web/tests/enquiry-date.test.tsx`
- **Files modified:**
  - `apps/api/src/modules/enquiries/enquiries.routes.ts`
  - `apps/api/tests/phase3.missing-features.integration.test.ts`
  - `apps/web/src/pages/EnquiriesPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - Added `todayIstIso()` (`Asia/Kolkata`, `en-CA`) and `assertNotPastDate(...)` in `enquiries.routes.ts`.
  - `POST /api/v1/enquiries`: rejects `followUpDate < todayIstIso()` with `400 VALIDATION_ERROR` and `fieldErrors.followUpDate`.
  - `PATCH /api/v1/enquiries/:enquiryId`: rejects past `followUpDate` only when `input.followUpDate !== existing.followUpDate`, preserving edits to notes/status on already-overdue enquiries.
  - `POST /api/v1/enquiries/:enquiryId/followups`: rejects `nextFollowUpDate < todayIstIso()` with `400 VALIDATION_ERROR` and `fieldErrors.nextFollowUpDate`.
  - `EnquiriesPage.tsx`: added `min={minFollowUpDate}` (`todayIstIso()`) to `#enq-followup` and `#fu-date`, added inline submit validation keeping typed values intact, and defaulted the Log Follow-up date to today IST when an existing enquiry's `followUpDate` is overdue.
- **Database changes:** None
- **API changes:** Stricter server-side validation on `POST /api/v1/enquiries`, `PATCH /api/v1/enquiries/:enquiryId`, and `POST /api/v1/enquiries/:enquiryId/followups` (returns `400 VALIDATION_ERROR` with field errors).
- **Security considerations:** Server-side IST clock enforcement prevents bypassing the UI `min` attribute via direct API calls or altered client clocks.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/api -- tests/phase3.missing-features.integration.test.ts` — **PASS** (**5/5**)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**14/14**: `modal-focus.test.tsx` 2/2, `ui.test.tsx` 2/2, `enquiry-date.test.tsx` 2/2, `logout-redirect.test.tsx` 8/8)
  - `npm run build` — **PASS** (`shared`, `api`, `web` `28.42 kB` CSS / `608.61 kB` JS)
- **Known issues:**
  - Pre-existing `logout-redirect.test.tsx` `act(...)` stderr warnings and Vite `>500 kB` / `zod/v4/core` comment notices remain unchanged.
  - Note: first test run of `enquiry-date.test.tsx` hung due to an inline `hasPermission` mock identity in the test file itself; fixed by hoisting `mockAuth` out of `useAuth()`.
  - Live signed-in browser check of the date picker was not executed inside the signed-out built-in browser pane.
- **Next recommended task:** Verify the New Enquiry modal (phone typing + date picker) in the browser, then commit and push `TASK-030` and `TASK-031` when ready.

---

## TASK-032 — Standalone Blank/Fillable Generic Receipt Template in Payments
- **Date:** 2026-12-27
- **Task description:** Add a standalone blank/fillable non-ledger "Generic receipt" template accessible from the Payments header for preview or manual printing, clearly marked as a draft not saved to accounting.
- **Files created:**
  - `apps/web/src/components/GenericReceiptModal.tsx`
  - `apps/web/src/utils/amountInWords.ts`
  - `apps/web/tests/generic-receipt.test.tsx`
- **Files modified:**
  - `apps/web/src/pages/PaymentsPage.tsx`
  - `apps/web/src/index.css`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - Added **Generic receipt** button in `PaymentsPage.tsx` header actions (gated to `canRecordOffline`, i.e., `PAYMENT_RECORD_OFFLINE` — Admin / Receptionist).
  - Wrapped existing `PaymentsPage` content in `.fg-payments-content` and set `document.body.dataset.printReceipt = 'true'` while the modal is open so `@media print` prints only the receipt sheet without the background table.
  - Built `GenericReceiptModal` using shared `<Modal>`, `<Brand darkSurface={false} />`, `<StatusBadge tone="warning" />`, and `PAYMENT_METHODS` from `@firstgear/shared`, strictly with design tokens (`var(--fg-*)`).
  - Features: `Fill details` / `Print preview` tabs, `Clear to blank` button for blank paper sheets, separated School training charges and Government / RTO pass-through fees, `GST / Tax (policy pending — OD-06)`, live Indian numbering amount-in-words (`utils/amountInWords.ts`), signature lines, and explicit non-ledger disclaimer on both screen and print. Never generates fake `FG-RCP-*` receipt numbers or calls backend mutation endpoints.
  - Validates non-negative rupee amounts inline and disables Print on invalid input.
- **Database changes:** None
- **API changes:** None
- **Security considerations:** Zero ledger mutation, zero fabricated official receipt IDs, visible non-ledger warning on both UI and printed output, gated to authorized offline-payment staff (`PAYMENT_RECORD_OFFLINE`).
- **Tests executed and actual results:**
  - `npm run typecheck --workspace=@firstgear/web` — **PASS** (exit 0)
  - `npm run lint` — **PASS** (0 errors, 0 warnings after extracting `amountInWords.ts`)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**17/17**: `generic-receipt.test.tsx` 3/3, `modal-focus.test.tsx` 2/2, `enquiry-date.test.tsx` 2/2, `ui.test.tsx` 2/2, `logout-redirect.test.tsx` 8/8)
  - `npm run build --workspace=@firstgear/web` — **PASS** (exit 0; `31.11 kB` CSS / `622.25 kB` JS)
- **Known issues:**
  - Pre-existing `logout-redirect.test.tsx` `act(...)` stderr warnings and Vite `>500 kB` / `zod/v4/core` comment notices remain unchanged.
  - Live browser visual/print-preview check was not run inside the signed-out built-in browser pane.
- **Next recommended task:** Review **Generic receipt** in the browser (`http://localhost:5173/payments`), test Print preview, and commit/push `TASK-030`–`TASK-032` when ready.

---

## TASK-033 — Optional Learner & Parent/Guardian Login Creation on Learner Registration
- **Date:** 2026-12-27
- **Task description:** Allow Admin and Receptionist (`LEARNER_CREATE`) to optionally create login credentials (email ID + temporary password) for the new learner and for a linked parent/guardian while registering a new learner.
- **Files created:**
  - `apps/api/tests/learner-accounts.integration.test.ts`
  - `apps/web/tests/learner-register.test.tsx`
- **Files modified:**
  - `packages/shared/src/phase2.ts`
  - `apps/api/src/modules/learners/learners.routes.ts`
  - `apps/web/src/pages/LearnersPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - Shared Zod (`phase2.ts`): added `learnerPortalAccountSchema` and `learnerGuardianAccountSchema` (`emailSchema` + `passwordPolicySchema`, `canViewPayments` defaulting to `false` per PRD §4.5 / `OD-09`), cross-field check blocking identical learner & guardian login emails, and split `createLearnerBaseSchema` so `updateLearnerSchema` (`PATCH`) never accepts account/password fields.
  - API (`POST /api/v1/learners`): inside a single PostgreSQL transaction, optionally creates `users` + `userRoles` (strictly server-enforced `ROLES.LEARNER` / `ROLES.PARENT` — never client-supplied) + `userBranchMemberships`, sets `mustChangePassword: true`, links `learners.userId` (defaulting `learners.email` if omitted), creates `guardianLinks` with consent note and `canViewPayments`, writes non-secret audit summaries (`learner.created`, `guardian.link_created`), returns `portalAccountCreated` / `guardianAccountCreated`, and maps duplicate email conflicts (and `23505` races) to `409 DUPLICATE_RESOURCE` with atomic rollback.
  - Web (`LearnersPage.tsx`): upgraded **Register learner** modal (`maxWidth={620}`) with toggleable **Create learner login ID & password** and **Add parent / guardian login ID & password** sections, password visibility toggles, password policy hint, consent note, `canViewPayments` unchecked by default, prefill of learner login email from learner email, client-side validation preserving entered data, credential reset on close/submit, and success toast.
- **Database changes:** None (reused existing `users`, `users.must_change_password`, `user_roles`, `user_branch_memberships`, `learners.user_id`, and `guardian_links`).
- **API changes:** `POST /api/v1/learners` now accepts optional `portalAccount` and `guardianAccount` objects and returns `portalAccountCreated` / `guardianAccountCreated` booleans alongside `data`.
- **Security considerations:**
  - Argon2id password hashing (`hashPassword`), zero plaintext passwords or hashes in responses or `audit_logs`.
  - Server enforces `LEARNER` / `PARENT` roles strictly; role-injection rejected by strict Zod.
  - `mustChangePassword: true` forces both new accounts to change their temporary password on first sign-in (`403 PASSWORD_CHANGE_REQUIRED` until updated).
  - Parent `canViewPayments` defaults to `false`; access is strictly read-only.
  - `PATCH /api/v1/learners/:id` rejects credential fields.
  - Passwords cleared from React state on modal close/submit.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - `npm run build --workspace=@firstgear/shared` — **PASS**
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/api -- tests/learner-accounts.integration.test.ts` — **PASS** (**3/3**: full provisioning + forced temp-password change + parent no-payment scope + secret-free audit/response, atomic rollback on duplicate email, same-email/role-injection/PATCH rejection + backward-compatible plain learner create)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**18/18**: `learner-register.test.tsx` 1/1, `generic-receipt.test.tsx` 3/3, `modal-focus.test.tsx` 2/2, `enquiry-date.test.tsx` 2/2, `ui.test.tsx` 2/2, `logout-redirect.test.tsx` 8/8)
  - `npm run build` — **PASS** (`shared`, `api`, `web` `31.11 kB` CSS / `630.21 kB` JS)
- **Known issues:**
  - Login IDs currently use email format (`users.email`), matching the existing `/api/v1/auth/login` contract.
  - Pre-existing `logout-redirect.test.tsx` `act(...)` stderr warnings and Vite `>500 kB` / `zod/v4/core` comment notices remain unchanged.
  - Live signed-in browser test of registering a learner with both accounts was not executed inside the signed-out built-in browser pane.
- **Next recommended task:** Test **Register learner** with both login toggles in the browser (`http://localhost:5173/learners`), then commit and push `TASK-030`–`TASK-033` when ready.

---

## TASK-034 — Implement Learner Self-Booking (`DEC-006`, `FR-BOOK-06`)
- **Date:** 2026-12-27
- **Task description:** Implement owner-approved learner self-booking so learners can book lesson slots for themselves on their active enrolments, without granting broad staff permissions or exposing other learners' data.
- **Files created:**
  - `apps/web/src/components/LearnerSelfBookModal.tsx`
  - `apps/api/tests/learner-self-booking.integration.test.ts`
- **Files modified:**
  - `packages/shared/src/phase3.ts` (`selfBookLessonSchema`, `SelfBookingOptionsDTO`)
  - `apps/api/src/modules/scheduling/scheduling.routes.ts` (`GET /scheduling/self-booking-options`, `POST /lessons/self`)
  - `apps/api/src/modules/home/home.routes.ts` (`canSelfBook: true` for enrolled learners)
  - `apps/api/tests/role-landing.integration.test.ts` (updated `canSelfBook` assertion)
  - `apps/web/src/pages/SchedulePage.tsx` (`Book lesson` CTA + `?book=1` deep link)
  - `apps/web/src/pages/DashboardPage.tsx` (Learner Home `Book lesson` → `/schedule?book=1`)
  - `DECISIONS_AND_OPEN_QUESTIONS.md` (`DEC-006`), `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None (reuses existing `lessons`, `lesson_events`, `EXCLUDE USING gist`, `entitlement_ledger`, `notifications`, `audit_logs`).
- **API changes:**
  - Added `GET /api/v1/scheduling/self-booking-options?date=YYYY-MM-DD` (`ROLES.LEARNER` only; returns own active enrolments/balances, qualified active instructors' names/shifts, available vehicles, branch hours/holidays/buffer, and anonymized `busySlots`).
  - Added `POST /api/v1/lessons/self` (`ROLES.LEARNER` + CSRF; strict schema without `learnerId`/`skipEntitlementCheck`; verifies enrolment ownership; reuses `validateBookingEligibility`; `sessionConsumed: false`; emits `BOOKED` notification & `lesson.self_booked` audit entry).
  - Updated `GET /api/v1/home/learner` to return `canSelfBook: true` when learner has an active enrolment (`false` if no enrolment).
- **Security considerations:**
  - `LEARNER` is **not** granted staff `LESSON_SCHEDULE`, `INSTRUCTOR_READ`, or `VEHICLE_READ`.
  - Cross-learner IDOR blocked (`403 FORBIDDEN` when `enrolment.learnerId !== ownLearner.id`).
  - `PARENT` remains strictly read-only (`403 FORBIDDEN` on both new endpoints).
  - Anonymized `busySlots` expose only `{ instructorId, vehicleId, startsAt, endsAt }` (zero learner names, IDs, or notes).
  - All scheduling protections (`BOOK-05`, `BOOK-08`, `BOOK-10..13`, `SET-01`, `EXCLUDE USING gist` `23P01` → `409`) remain enforced server-side.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - `npm run build --workspace=@firstgear/shared` — **PASS**
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/api` — **PASS** (**63/63**, including `learner-self-booking.integration.test.ts` 2/2 after fixing `afterAll` not to delete `lessons` referenced by `ON DELETE RESTRICT` `lesson_events`)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**18/18**)
  - `npm run build` — **PASS** (`shared`, `api`, `web` `31.11 kB` CSS / `640.43 kB` JS)
- **Known issues:**
  - Self-reschedule and self-cancellation by learners are not yet enabled (still front-desk actions unless approved).
  - Pre-existing `logout-redirect.test.tsx` `act(...)` warnings and Vite build notices remain unchanged.
  - Live signed-in browser check of the Learner booking modal was not executed inside the signed-out built-in browser pane.
- **Next recommended task:** Verify learner self-booking in the browser with a learner account, decide whether to also enable learner self-cancel/reschedule, and commit/push `TASK-030`–`TASK-034` when ready.

---

## TASK-035 — Allow Instructors to Add Theory Practice Questions
- **Date:** 2026-12-27
- **Task description:** Allow Instructors to add practice questions for learners in the Theory Question Bank without granting `COURSE_MANAGE` (keeping course pricing and question edit/deactivate Admin-only).
- **Files created:**
  - `apps/api/tests/theory-instructor.integration.test.ts`
- **Files modified:**
  - `apps/api/src/modules/theory/theory.routes.ts`
  - `apps/web/src/pages/TheoryPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - `POST /api/v1/theory/questions`: accepts `COURSE_MANAGE` (Admin) **or** `ROLES.INSTRUCTOR`; rejects Learner/Parent/other roles with `403 FORBIDDEN`. Writes `theory.question_created` audit entry as before.
  - `GET /api/v1/theory/questions`: returns `correctOptionIndex`/`explanation` to `COURSE_MANAGE` and `ROLES.INSTRUCTOR`; strips both for Learners/Parents so answer keys never leak.
  - `PATCH /api/v1/theory/questions/:questionId` remains strictly `COURSE_MANAGE` (Admin only).
  - `TheoryPage.tsx`: shows **Add question** button to `canManage || ROLES.INSTRUCTOR`.
- **Database changes:** None (note: questions are branch-wide in the practice quiz; per-learner targeted assignment is not modeled).
- **API changes:** Widened `POST /api/v1/theory/questions` and answer-key visibility on `GET /api/v1/theory/questions` to include `ROLES.INSTRUCTOR`.
- **Security considerations:** Instructors do **not** receive `COURSE_MANAGE`, so they still cannot modify course prices, deactivate courses, or edit/deactivate existing theory questions. Learners still cannot create questions or view answer keys before grading.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/api -- tests/theory-instructor.integration.test.ts` — **PASS** (**1/1**: Instructor adds question visible to Learner without answer key; Instructor `PATCH` -> `403`; Learner/Parent `POST` -> `403`)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**18/18**)
  - `npm run build` — **PASS** (`shared`, `api`, `web` `31.11 kB` CSS / `640.50 kB` JS)
- **Known issues:**
  - Added questions go to the **branch-wide practice quiz** visible to all learners in the branch (there is no per-learner assigned-question table today).
  - Live signed-in browser test was not executed inside the signed-out built-in browser pane.
- **Next recommended task:** Commit and push `TASK-030`–`TASK-035` when ready; confirm whether per-learner assigned questions are ever needed beyond the branch-wide practice bank.

---

## TASK-036 — Add `OTHER_CHARGE` Line Type & Auto-Fill School Charge from Selected Enrolment Plan
- **Date:** 2026-12-27
- **Task description:** (1) Add an `Other charge` option alongside `School charge` and `Govt / RTO fee` on invoices and the generic receipt; (2) automatically fill the `School charge` description and amount from the selected enrolment plan's locked `agreedPricePaise` snapshot when creating an invoice.
- **Files created:**
  - `apps/api/drizzle/0016_invoice_other_charge.sql`
  - `apps/api/tests/invoice-other-charge.integration.test.ts`
  - `apps/web/tests/payments-invoice-lines.test.tsx`
- **Files modified:**
  - `apps/api/drizzle/meta/_journal.json` (idx `16`)
  - `packages/shared/src/phase6.ts` (`OTHER_CHARGE` in `INVOICE_LINE_TYPES` & `createInvoiceSchema`, `otherChargesPaise` on `InvoiceSummaryDTO`)
  - `apps/api/src/modules/finance/finance.routes.ts` (compute & return `otherChargesPaise`)
  - `apps/web/src/pages/PaymentsPage.tsx` (`Other charge` option, summary & receipt breakdown, auto-select first active enrolment + auto-fill `SCHOOL_CHARGE` from `agreedPricePaise` on learner/plan selection while preserving other lines)
  - `apps/web/src/components/GenericReceiptModal.tsx` (`Other charges label` & `Other charges (₹)` included in draft total, words, clear-to-blank, and print sheet)
  - `apps/web/tests/generic-receipt.test.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** Created and applied `0016_invoice_other_charge.sql` updating `invoice_lines_type_check` to include `'OTHER_CHARGE'`. Applied to **both `firstgear`** (via `npm run db:migrate`) **and `firstgear_test`** (verified via `pg_get_constraintdef`).
- **API changes:** `POST /api/v1/invoices` accepts `lineType: 'OTHER_CHARGE'`; `InvoiceSummaryDTO` now includes `otherChargesPaise`.
- **Security considerations:** Server continues computing all line totals, subtotals, tax, and invoice totals in integer paise inside transactions. Uses the enrolment's immutable `agreedPricePaise` snapshot (`ENR-06`).
- **Tests executed and actual results:**
  - `npm run db:migrate` (`firstgear`) — **PASS**
  - `0016_invoice_other_charge.sql` constraint check (`firstgear_test`) — **PASS**
  - `npm run build --workspace=@firstgear/shared` — **PASS**
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/api -- tests/invoice-other-charge.integration.test.ts` — **PASS** (**1/1**)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**19/19**: `payments-invoice-lines.test.tsx` 1/1, `generic-receipt.test.tsx` 3/3, `modal-focus.test.tsx` 2/2, `enquiry-date.test.tsx` 2/2, `learner-register.test.tsx` 1/1, `ui.test.tsx` 2/2, `logout-redirect.test.tsx` 8/8)
  - `npm run build --workspace=@firstgear/web` — **PASS** (`31.11 kB` CSS / `642.74 kB` JS)
  - Earlier full `npm run build` (`shared`, `api`, `web`) after `OTHER_CHARGE` backend changes — **PASS**.
- **Known issues:**
  - Pre-existing `logout-redirect.test.tsx` `act(...)` warnings and Vite build notices remain unchanged.
  - Note: `firstgear_test`'s `__drizzle_migrations` ledger was out of sync with `0014` (previously applied directly), so `0016` was applied directly to `firstgear_test` after verifying `current_database().endsWith('_test')`.
- **Next recommended task:** Verify **Create invoice** (auto-filled School charge + Other charge) and **Generic receipt** in the browser (`http://localhost:5173/payments`), then commit and push `TASK-036` when ready.

---

## TASK-037 — Block Duplicate Active Enrolments for the Same Course
- **Date:** 2026-12-27
- **Task description:** Prevent double-enrolling a learner in the same active course by clicking "Enrol in course" repeatedly (or via concurrent API requests).
- **Files created:**
  - `apps/api/tests/duplicate-enrolment.integration.test.ts`
- **Files modified:**
  - `apps/api/src/modules/learners/learners.helpers.ts`
  - `apps/web/src/pages/LearnerDetailPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - Server (`createEnrolmentWithLedgerSnapshot` in `learners.helpers.ts`): acquires `FOR UPDATE` row lock on `learners` before checking for an existing `ACTIVE` enrolment with the same `(learnerId, courseId)`, throwing `409 DUPLICATE_RESOURCE`. Protects both `POST /api/v1/learners/:learnerId/enrolments` and `POST /api/v1/enquiries/:enquiryId/convert`. Enrolling in a different course remains allowed pending owner confirmation on single-course-total vs. per-course policy.
  - UI (`LearnerDetailPage.tsx`): marks actively enrolled courses as `disabled` with `(Already enrolled)` in the dropdown, auto-selects the first unenrolled course (or empty when all are enrolled), guards `handleEnrol`, and disables the button (`All courses enrolled`) once all active courses are enrolled.
- **Database changes:** None
- **API changes:** `POST /api/v1/learners/:learnerId/enrolments` and enquiry conversion now return `409 DUPLICATE_RESOURCE` when the learner is already actively enrolled in the selected course.
- **Security considerations:** `FOR UPDATE` row lock closes the double-click / concurrent race that could otherwise grant duplicate free entitlement sessions in `entitlement_ledger`.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/api -- tests/duplicate-enrolment.integration.test.ts` — **PASS** (**1/1**: concurrent pair returns `[201, 409]`, sequential retry returns `409 DUPLICATE_RESOURCE`, different course returns `201`)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**19/19**)
  - `npm run build` — **PASS** (`shared`, `api`, `web` `31.11 kB` CSS / `643.28 kB` JS)
- **Known issues:**
  - Open question: confirm whether a learner should be limited to **1 active enrolment per course** (current fix — lets a learner hold Two-Wheeler + Car simultaneously) or **strictly 1 active enrolment total across all courses**.
  - Live signed-in browser test was not executed inside the signed-out built-in browser pane.
- **Next recommended task:** Confirm per-course vs. single-total active enrolment limit; commit and push `TASK-036`–`TASK-037` when ready.

---

## TASK-038 — Gate RTO & Learner Licence to Licence-Plan Enrolments (`LICENCE_ASSISTANCE`)
- **Date:** 2026-12-27
- **Task description:** Ensure RTO & Learner Licence tracking is only available for learners enrolled in a course plan that includes licence assistance (e.g., `Car + Licence`).
- **Files created:**
  - `apps/api/tests/rto-licence-plan.integration.test.ts`
- **Files modified:**
  - `apps/api/src/modules/rto/rto.routes.ts`
  - `apps/web/src/pages/RtoPage.tsx`
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Implementation details:**
  - Added `loadEligibleLicenceLearnerIds(db, branchIds)` querying `enrolments` joined to `entitlement_ledger` for `entitlement_type = 'LICENCE_ASSISTANCE'` and `delta > 0`.
  - Added `GET /api/v1/rto/eligible-learners` (`ADMISSION_MANAGE`) returning only eligible active learners in branch scope.
  - Added `GET /api/v1/rto/eligibility` returning `{ eligible: boolean }` for signed-in learners.
  - Enforced licence-plan check server-side on `POST /api/v1/rto/cases`, throwing `403 FORBIDDEN` if the learner lacks a `LICENCE_ASSISTANCE` plan.
  - Updated `RtoPage.tsx` so staff only see eligible learners in the case dropdown (with an empty hint when none exist), and learners without a licence plan see a `"Licence plan required"` card linking to `/courses`.
- **Database changes:** None (reuses existing `entitlement_ledger` `LICENCE_ASSISTANCE` grants).
- **API changes:** Added `GET /api/v1/rto/eligible-learners` and `GET /api/v1/rto/eligibility`; added server-side `403 FORBIDDEN` entitlement gate on `POST /api/v1/rto/cases`.
- **Security considerations:** Server-side entitlement check prevents bypassing the UI dropdown via direct API calls.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/api` — **PASS** (**17/17 files, 67/67 tests**, including `rto-licence-plan.integration.test.ts` 1/1)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**7/7 files, 19/19 tests**)
  - `npm run build` — **PASS** (`shared`, `api`, `web` `31.11 kB` CSS / `644.31 kB` JS)
- **Known issues:**
  - Live signed-in browser test was not executed inside the signed-out built-in browser pane.
- **Next recommended task:** Commit and push `TASK-036`–`TASK-038`; confirm per-course vs. single-total active enrolment limit and whether to hide RTO in the learner sidebar when not eligible.

---

## TASK-039 — Frontend UI/UX Pass: Schedule, Home Dispatch Desk, Learners & Enquiries
- **Date:** 2026-12-27
- **Task description:** Perform a production-quality frontend UI/UX refinement pass in priority order (Schedule → Home / Dispatch Desk → Learners → Enquiries) using existing APIs, components, and FirstGear design tokens, with zero backend or schema changes.
- **Files created:**
  - `apps/web/tests/schedule-views.test.tsx`
- **Files modified:**
  - `apps/web/src/api/client.ts` (added `formatIstDateLabel` helper for `full` / `medium` / `short` readable IST dates)
  - `apps/web/src/index.css` (sticky top hour headers & left instructor column, `128px` hour columns, `max-height: 70vh; overflow: auto`, readable status card states without messy strike-through, legend swatches, agenda left-border accents, `.fg-mobile-only-agenda` desktop hiding, `.fg-pagination-bar`)
  - `apps/web/src/pages/SchedulePage.tsx` (mutually exclusive Grid vs. Agenda views, `aria-pressed` toggles, operating hours & status legend, past-hour slot clarity, visible dashed free-slot cues, status/instructor/vehicle/course-type filters + `Clear`, localized dates)
  - `apps/web/src/pages/DashboardPage.tsx` (localized full IST heading, clean singular/plural approval copy, separated `Upcoming lessons` & `Staff on leave` KPIs, combined net collected/billed/due cell, removed floating `Policy pending (OD-01 to OD-15)` badge clutter from quick links)
  - `apps/web/src/pages/LearnersPage.tsx` (status filter backed by `isActive` query param, server-side pagination `pageSize=20`, combined learner name + code column, enrolment status badges, filtered empty state with `Clear filters`)
  - `apps/web/src/pages/EnquiriesPage.tsx` (localized short follow-up dates with `Due today` / `Overdue` hints, muted secondary metadata, `Open learner` converted-lead button)
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** None (reused existing query parameters `date`, `status`, `instructorId`, `page`, `pageSize`, `isActive`, `search`).
- **Security considerations:** Zero authorization, RBAC, or business-rule changes. All workflows (booking, rescheduling, cancellation, lesson recording, learner/guardian creation, enquiry conversion) preserved intact.
- **Tests executed and actual results:**
  - `npm run typecheck --workspace=@firstgear/web` — **PASS** (exit 0)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**8/8 files, 20/20 tests**, including `schedule-views.test.tsx` 1/1)
  - `npm run build --workspace=@firstgear/web` — **PASS** (exit 0; `34.03 kB` CSS / `651.93 kB` JS)
- **Known issues:**
  - Note: Only 2 screenshots (`Home / Dispatch Desk` and `Schedule`) were attached to the request (`Learners` and `Enquiries` screenshots were not attached, so refinements on those two pages were based directly on inspecting `LearnersPage.tsx` and `EnquiriesPage.tsx`).
  - Live visual inspection inside the signed-out built-in browser pane was not executed; Vite HMR is active on `http://localhost:5173`.
  - Pre-existing `logout-redirect.test.tsx` `act(...)` stderr warnings and Vite build notices remain unchanged.
- **Next recommended task:** Review updated Schedule, Home, Learners, and Enquiries in the browser (`http://localhost:5173`), then commit and push `TASK-039` when ready.

---

## TASK-040 — Remove Theory Access from Receptionist
- **Date:** 2026-12-27
- **Task description:** Remove Theory navigation, route access, and API access from Receptionist while keeping `COURSE_READ` intact so enrolments, enquiries, and invoices keep working.
- **Files created:** None
- **Files modified:**
  - `packages/shared/src/routing.ts` (`/theory` requires `COURSE_READ` plus `ADMIN`, `INSTRUCTOR`, or `LEARNER` role)
  - `apps/web/src/components/AppShell.tsx` (hides Theory nav link when `activeRole === RECEPTIONIST` or lacking allowed role; added `activeRole` and `session?.user.roles` to `useMemo` deps)
  - `apps/web/src/pages/TheoryPage.tsx` (renders `<ForbiddenPage />` for Receptionist)
  - `apps/api/src/modules/theory/theory.routes.ts` (added `assertTheoryRoleAllowed` returning `403 FORBIDDEN` on `GET /theory/questions`, `GET /theory/attempts`, and `POST /theory/attempts`)
  - `apps/api/tests/theory-instructor.integration.test.ts` (asserts Receptionist receives `403` on all three endpoints)
  - `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** `GET /api/v1/theory/questions`, `GET /api/v1/theory/attempts`, and `POST /api/v1/theory/attempts` now return `403 FORBIDDEN` for Receptionist-only accounts (`POST`/`PATCH /theory/questions` already returned `403`).
- **Security considerations:** Enforced on server, route-access helper, sidebar, and page component — direct URL or API calls by Receptionist are denied while keeping `ADMIN`, `INSTRUCTOR`, and `LEARNER` intact.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - `npm run build --workspace=@firstgear/shared` — **PASS**
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings after fixing `AppShell.tsx` `useMemo` deps)
  - `npm run test --workspace=@firstgear/shared` — **PASS** (**27/27**)
  - `npm run test --workspace=@firstgear/api -- tests/theory-instructor.integration.test.ts` — **PASS** (**1/1**)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**20/20**)
  - `npm run build` — **PASS** (`shared`, `api`, `web`)
- **Known issues:** None new. Live browser check was not executed inside the signed-out built-in browser pane.
- **Next recommended task:** Commit and push `TASK-039`–`TASK-040` to GitHub (`origin/main`).

---

## TASK-041 — Public-Facing Landing Page & Narrowly Scoped Public Enquiry API
- **Date:** 2026-12-27
- **Task description:** Implement a complete, responsive, accessible public-facing FirstGear Driving School website at `/` coexisting with `/login` and all existing authenticated portals, backed by two narrowly scoped public API endpoints with zero fabricated claims or contact details.
- **Files created:**
  - `packages/shared/src/public.ts`
  - `apps/api/src/modules/public/public.routes.ts`
  - `apps/web/src/config/publicSite.ts`
  - `apps/web/src/styles/public.css`
  - `apps/web/src/pages/PublicLandingPage.tsx`
  - `apps/web/src/components/public/{PublicNavbar,HeroSection,FeaturesSection,CoursesSection,ProcessSection,VehicleSection,AboutSection,FAQSection,EnquirySection,PublicFooter}.tsx`
  - `apps/web/public/images/{hero-driving,vehicle-car,vehicle-scooter}.jpg`
  - `apps/api/tests/public-site.integration.test.ts`
  - `apps/web/tests/public-landing.test.tsx`
- **Files modified:**
  - `packages/shared/src/index.ts` (exported `public.ts`)
  - `apps/api/src/app.ts` (added `publicEnquiryRateLimiter` — 10 req / 15 min / IP — and mounted `/api/v1/public`)
  - `apps/web/index.html` (SEO title, description, and Open Graph metadata)
  - `apps/web/src/App.tsx` (moved `<Route path="/" element={<PublicLandingPage />} />` outside `<RequireAuth>`; removed unused `RoleHomeRedirect` and `getRoleHomePath` import)
  - `apps/web/tests/logout-redirect.test.tsx` (set `/login` explicitly on the final per-user workspace test so it passes in isolation)
  - `DECISIONS_AND_OPEN_QUESTIONS.md` (`DEC-007`), `PROJECT_CONTEXT.md`, `TASK_LOG.md`
- **Files deleted:** None
- **Database changes:** None (reuses existing `branches`, `courses`, `enquiries` with `source: 'WEB'`, and `audit_logs`).
- **API changes:**
  - `GET /api/v1/public/site-info` — read-only branch name, configured IST hours, and active courses (zero internal IDs, users, or entitlements exposed).
  - `POST /api/v1/public/enquiries` — rate-limited (`10` req / `15` min / IP), strict Zod validation (Indian 10-digit mobile regex + required `consentGiven: true`), silent `202` honeypot trap (`website`), `enquiry.public_submitted` audit log, and identical generic confirmation message regardless of phone history (no enumeration oracle).
- **Security considerations:** Existing protected routes (including `/api/v1/enquiries`, session cookies, CSRF, and RBAC) remain completely unchanged. No invented phone numbers, emails, street addresses, maps, founding years, awards, vehicle counts, social links, or guaranteed-pass claims.
- **Tests executed and actual results:**
  - **Database used:** `firstgear_test` (`firstgear` untouched).
  - Fixed `PublicNavbar.tsx` import (`../Brand`), removed React 18 `fetchPriority` warning in `HeroSection.tsx`, and refined `public-landing.test.tsx` heading queries.
  - Browser verification on `http://localhost:5173/` (unauthenticated): **0** JS console errors, expected `401` on `/auth/me`, zero horizontal overflow across `1440`, `1280`, `1024`, `768`, `390`, and `360px` viewports, all 3 images HTTP `200`, FAQ toggle verified, course preselection verified, `/login` link verified, empty enquiry validation verified with `0` POSTs.
  - Follow-up visual polish from browser check: solid header background (no bleed-through during resize/scroll), mobile drawer auto-closes above `960px` (JS `resize` listener + CSS `@media (min-width: 961px)`), and faster scroll-reveal (`0.3s`, immediate reveal for elements already in viewport).
  - `npm run test --workspace=@firstgear/shared` — **PASS** (**8/8 files, 27/27 tests**)
  - `npm run test --workspace=@firstgear/api` — **PASS** (**18/18 files, 72/72 tests**, incl. `public-site.integration.test.ts` **5/5**)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**9/9 files, 25/25 tests**, incl. `public-landing.test.tsx` **5/5** & `logout-redirect.test.tsx` **8/8**)
  - `npm run build` — **PASS** (`shared`, `api`, `web` — `53.17 kB` CSS / `688.38 kB` JS)
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
- **Known issues:**
  - Direct branch phone number, email, street address, and Privacy Policy page are intentionally omitted until supplied/approved by the owner.
  - Pre-existing harmless `logout-redirect.test.tsx` `act(...)` stderr warnings and Vite `>500 kB` chunk / `zod/v4/core` Rollup annotation notices remain unchanged.
- **Next recommended task:** Review `/` visually across `1440px`–`360px` viewports, add verified school contact details/privacy page when ready, and commit & push `TASK-041`.

---

## TASK-042 — Eliminate Unnecessary 401 Console Errors, Duplicate Mount Fetches & Truncated API Log Paths
- **Date:** 2026-12-27
- **Task description:** Fix unnecessary `401 Unauthorized` browser console errors on `/` and `/login`, stop duplicate `<StrictMode>` API fetches on mount, and log full route paths (without query strings) in the API request logger so network/API logs are clear.
- **Files created:** None
- **Files modified:**
  - `apps/api/src/modules/auth/auth.routes.ts` (added read-only `GET /api/v1/auth/session` returning `200 { authenticated, session }` with `Cache-Control: no-store`; kept `GET /api/v1/auth/me` strictly `401` with `Cache-Control: no-store`)
  - `apps/api/src/app.ts` (logged `req.originalUrl.split('?', 1)[0]` instead of truncated `req.path` so logs show `/api/v1/auth/session`, `/api/v1/public/site-info`, etc. without query strings)
  - `apps/web/src/api/client.ts` (exempted `/auth/session` from dispatching `fg:session-expired`)
  - `apps/web/src/auth/AuthContext.tsx` (switched initial session probe to `/auth/session` and added `didInitSessionRef` guard so `<StrictMode>` fires it once)
  - `apps/web/src/pages/PublicLandingPage.tsx` (added `didFetchSiteInfoRef` guard so `<StrictMode>` fetches `/public/site-info` once)
  - `apps/api/tests/http.security.test.ts` (verified `GET /api/v1/auth/session` returns `200`, `Cache-Control: no-store`, `{ authenticated: false, session: null }`, while `/api/v1/auth/me` remains `401`)
  - `apps/web/tests/logout-redirect.test.tsx`, `apps/web/tests/public-landing.test.tsx` (mocked `/auth/session`)
  - `TASK_LOG.md`, `PROJECT_CONTEXT.md`
- **Files deleted:** None
- **Database changes:** None
- **API changes:** Added read-only `GET /api/v1/auth/session` (no sensitive data leaked when unauthenticated; `Cache-Control: no-store`).
- **Security considerations:** `GET /api/v1/auth/me` and all protected endpoints still strictly enforce `requireAuth` (`401`). Request logs continue stripping query strings so tokens/params are never logged.
- **Tests executed and actual results:**
  - `npm run typecheck` — **PASS** (`shared`, `api`, `web`)
  - `npm run lint` — **PASS** (0 errors, 0 warnings)
  - `npm run test --workspace=@firstgear/api -- tests/http.security.test.ts` — **PASS** (**8/8**)
  - `npm run test --workspace=@firstgear/web` — **PASS** (**9/9 files, 25/25 tests**)
  - Browser verification (`http://localhost:5173/` and `/login`): **0** console errors, **0** failed network requests (`4xx`/`5xx`/canceled), `GET /api/v1/auth/session` **200** (1x each page), `GET /api/v1/public/site-info` **200** (1x on `/`), `GET /api/v1/auth/me` **0x**.
- **Known issues:** Note that browser `console.log`/`console.warn` streams are not directly exposed by the browser worker HUD, and if the user is also seeing Vite module/terminal Pino logs they want silenced, confirm which lines appear.
- **Next recommended task:** Confirm whether any remaining unwanted console lines exist; commit & push `TASK-041`–`TASK-042` when ready.
