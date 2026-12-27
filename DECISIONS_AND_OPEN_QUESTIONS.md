# FirstGear — Decisions and Open Questions

## Purpose
Track assumptions and decisions that must be confirmed. Do not silently treat a proposed default as an approved business requirement.

## Confirmed direction from project discussions
- Launch with one branch; design for future multiple branches.
- Admin configures custom installment schedules.
- Unpaid installments become overdue automatically after their due date.
- Notify learner and linked parent about overdue installments.
- No automatic late fee; admin may apply a manual late fee with a recorded reason.
- Admin can extend an installment due date, record a reason, notify relevant parties and preserve the original due date.
- Admin-controlled full and partial refunds were proposed as the recommended approach; confirm against the approved SRS before implementation.
- Online and offline payment support was recommended; verify exact payment methods and provider in the SRS.

## Technical decisions to confirm
| Topic | Status / Baseline | Confirmation needed |
|---|---|---|
| Language | **Confirmed (2026-12-26):** TypeScript (frontend & backend) | Confirmed by project owner |
| Backend | **Confirmed (2026-12-26):** Node.js + Express + TypeScript | Confirmed by project owner |
| Frontend | **Confirmed (2026-12-26):** React + TypeScript | Confirmed by project owner |
| Database | **Confirmed (2026-12-26):** PostgreSQL | Confirmed by project owner |
| Architecture | **Confirmed (2026-12-26):** Modular monolith | Confirmed via Phase 1 start |
| ORM / Query Builder & Migrations | **Confirmed (2026-12-26):** Drizzle ORM + `drizzle-kit` SQL migrations | Confirmed by project owner (`DEC-003`) |
| Schema validation | **Confirmed (2026-12-26):** Zod runtime validation | Confirmed by project owner (`DEC-003`) |
| Authentication | **Confirmed (2026-12-26):** Server-managed PostgreSQL sessions (`HttpOnly`, `Secure` in prod, `SameSite=Lax` cookie + CSRF token) | Confirmed by project owner (`DEC-002`); Admin MFA still pending |
| Password hashing | Argon2id (`@node-rs/argon2`) | Baseline implemented in Phase 1 |
| Repository Layout | **Confirmed (2026-12-26):** npm workspaces monorepo (`apps/api`, `apps/web`, `packages/shared`) | Confirmed by project owner (`DEC-004`) |
| Payment gateway | Adapter pattern; provider not selected here | Select provider (and MVP vs. deferred) |
| Notifications | In-app first; email/SMS adapters as needed | Confirm channels |
| File storage | Private storage abstraction | Select provider/local dev strategy |
| Hosting | Not selected | Select provider and environment |
| Background jobs | Durable job processing where needed | Select mechanism if required |
| Testing / linting / formatting | **Confirmed (2026-12-26):** Vite (React), Vitest, Supertest, ESLint, Prettier | Confirmed by project owner (`DEC-004`) |

## Business rules requiring SRS confirmation
- Exact course types, duration, lesson count and completion criteria.
- Whether a learner can hold multiple active enrolments.
- Whether partial installment payments are permitted.
- Whether payment allocation can span multiple installments.
- Refund eligibility, approval authority, processing time and refund method.
- Whether receptionist can record offline payments and any approval threshold.
- Whether parents can initiate requests or only view information.
- Exact instructor attendance and compensation calculation rules.
- Lesson cancellation, no-show and rescheduling cut-off rules.
- Whether learners can request lesson changes directly.
- Whether a replacement instructor/vehicle requires learner consent.
- Exact branch scope for users who work at more than one branch.
- Data retention, deletion and document expiry policy.
- Whether certificates, learner licence tracking or government integrations are in scope.

## Decision record template
For each decision, record:
- ID and date
- Question/context
- Options considered
- Decision and rationale
- Impact on security, data, API and UI
- Approver
- Documents/code affected

## Recorded decisions

### DEC-001 — Core Technology Stack (TypeScript, React, Express, Node.js, PostgreSQL)
- **Date:** 2026-12-26
- **Question/context:** Select the primary application language, frontend framework, backend runtime/framework, and relational database before starting Phase 1 technical foundation.
- **Options considered:** Proposed baseline (React, Node.js + Express, PostgreSQL) with JavaScript vs. TypeScript.
- **Decision and rationale:** Use **PostgreSQL**, **React**, **Express**, and **Node.js**, with **TypeScript** across both backend and frontend. TypeScript adds compile-time type safety for domain models, DTOs, API contracts, and permission policies, reducing contract-drift and type-coercion bugs.
- **Impact on security, data, API and UI:**
  - *Security note:* TypeScript types are erased at runtime and do **not** replace server-side runtime input validation, parameterized queries, authentication, authorization, or branch-scope enforcement. Strict compiler options (`strict: true`) should be paired with runtime schema validation at every API/external boundary.
  - *Data:* PostgreSQL remains the relational source of truth for transactions, constraints, and scheduling overlap prevention.
  - *API & UI:* Shared/aligned TypeScript DTO and validation contracts reduce mismatches between Express routes and React components.
- **Approver:** Project owner
- **Documents/code affected:** `DECISIONS_AND_OPEN_QUESTIONS.md`, `ARCHITECTURE.md`, `PROJECT_CONTEXT.md`, `TASK_LOG.md` (no application code exists yet).

### DEC-002 — Server-Managed PostgreSQL Cookie Sessions + CSRF Protection
- **Date:** 2026-12-26
- **Question/context:** Select the authentication and session strategy required before Phase 1 coding.
- **Options considered:** (1) Server-managed sessions in PostgreSQL with `HttpOnly` cookie + CSRF protection; (2) Short-lived JWT + rotating refresh token in PostgreSQL.
- **Decision and rationale:** Use server-managed PostgreSQL sessions storing only SHA-256 hashes of opaque session tokens and per-session CSRF tokens. Cookies use `HttpOnly`, `SameSite=Lax`, and `Secure` outside local HTTP dev. Enables immediate revocation on logout, password change/reset, role change, or staff deactivation without token-window lag.
- **Impact on security, data, API and UI:** Requires `sessions` table, CSRF middleware (`X-CSRF-Token`) on state-changing requests, `credentials: 'include'` on frontend fetch, and restrictive CORS allowlist. Admin MFA remains open.
- **Approver:** Project owner
- **Documents/code affected:** `DECISIONS_AND_OPEN_QUESTIONS.md`, `apps/api/src/modules/auth`, `apps/api/src/middleware`, `apps/web/src/api`.

### DEC-003 — Drizzle ORM, `drizzle-kit` SQL Migrations, and Zod Runtime Validation
- **Date:** 2026-12-26
- **Question/context:** Select PostgreSQL access/migration layer and runtime input validation library.
- **Options considered:** Drizzle ORM + Zod, raw `pg` + `node-pg-migrate` + Zod, Prisma ORM + Zod.
- **Decision and rationale:** Use **Drizzle ORM** with **`drizzle-kit`** explicit SQL migrations and **Zod** for server/shared runtime validation. Keeps SQL transparent for PostgreSQL constraints/triggers/exclusion constraints while preserving strong TypeScript inference.
- **Impact on security, data, API and UI:** All queries are parameterized via Drizzle; all untrusted API inputs and env vars are validated at runtime via Zod schemas shared where safe.
- **Approver:** Project owner
- **Documents/code affected:** `DECISIONS_AND_OPEN_QUESTIONS.md`, `packages/shared`, `apps/api/src/db`.

### DEC-004 — Monorepo Layout and Build/Test Tooling
- **Date:** 2026-12-26
- **Question/context:** Choose repository layout and build/test/lint stack for React + Express + shared TypeScript contracts.
- **Options considered:** npm workspaces monorepo vs. separate unlinked folders.
- **Decision and rationale:** Use an **npm workspaces monorepo** (`apps/api`, `apps/web`, `packages/shared`) with **Vite** (React), **Vitest**, **Supertest**, **ESLint**, and **Prettier**.
- **Approver:** Project owner
- **Documents/code affected:** `package.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc`, `apps/*`, `packages/shared`.

### DEC-005 — Baseline Requirements Approach for Phase 1
- **Date:** 2026-12-26
- **Question/context:** `SRS.md` is absent and `OD-01`–`OD-15` remain open.
- **Decision and rationale:** Treat `FirstGear_Driving_School_PRD.md` (v1.0) as the current working baseline for Phase 1 technical foundation, storing undecided policies (`OD-01`–`OD-15`) in a configurable `school_settings` table rather than hardcoding them, and resolving Phase 2+ conflicts before building those slices.
- **Approver:** Project owner
- **Documents/code affected:** `DECISIONS_AND_OPEN_QUESTIONS.md`, `PROJECT_CONTEXT.md`, `apps/api/src/db/schema`.

### DEC-006 — Learner Direct Self-Booking Approved (`FR-BOOK-06`)
- **Date:** 2026-12-27
- **Question/context:** `FirstGear_Driving_School_PRD.md` (`FR-BOOK-06`, P0) grants learners direct self-booking, while `RBAC_MATRIX.md` listed `Request only*`.
- **Options considered:** (1) Keep learners request-only; (2) Grant broad `LESSON_SCHEDULE`; (3) Add strictly scoped learner-only self-booking endpoints without expanding staff permissions.
- **Decision and rationale:** Project owner approved direct **learner self-booking** for their own active enrolments via dedicated scoped endpoints (`GET /api/v1/scheduling/self-booking-options`, `POST /api/v1/lessons/self`). Broad staff permissions (`LESSON_SCHEDULE`, `INSTRUCTOR_READ`, `VEHICLE_READ`) are **not** granted to `LEARNER`, preventing IDOR and staff/fleet/other-learner data exposure. `PARENT` remains strictly read-only. Self-cancel and self-reschedule remain front-desk actions unless separately approved.
- **Impact on security, data, API and UI:** Reuses `validateBookingEligibility`, PostgreSQL `EXCLUDE USING gist`, server-side ownership checks, anonymized busy slots, `NOT-01` notifications, and `lesson.self_booked` audit logging. Booking alone consumes 0 sessions.
- **Approver:** Project owner
- **Documents/code affected:** `DECISIONS_AND_OPEN_QUESTIONS.md`, `PROJECT_CONTEXT.md`, `TASK_LOG.md`, `packages/shared/src/phase3.ts`, `apps/api/src/modules/scheduling/scheduling.routes.ts`, `apps/api/src/modules/home/home.routes.ts`, `apps/web/src/components/LearnerSelfBookModal.tsx`, `apps/web/src/pages/SchedulePage.tsx`, `apps/web/src/pages/DashboardPage.tsx`.

### DEC-007 — Public Landing Page & Narrowly Scoped Public API Boundary
- **Date:** 2026-12-27
- **Question/context:** Expose a public-facing FirstGear Driving School website at `/` before login while keeping all staff, learner, parent, and admin portals and APIs protected inside the same monorepo.
- **Options considered:** (1) Separate static marketing site; (2) Route `/` inside the existing React/Express app backed by two narrowly scoped public endpoints.
- **Decision and rationale:** Serve `PublicLandingPage` at `/` outside `<RequireAuth>` (redirecting authenticated users straight to their server-verified role home) and add only two unauthenticated endpoints under `/api/v1/public`: read-only `GET /site-info` (branch display name, configured IST hours, and active courses — zero internal IDs, users, or entitlements) and rate-limited, honeypot-protected `POST /enquiries` (`10` req / `15` min / IP, strict Indian 10-digit mobile + required consent, `source: 'WEB'`, `enquiry.public_submitted` audit log, and identical generic confirmation message regardless of phone history so duplicate leads cannot be enumerated). No branch phone/email/address, founding year, awards, vehicle counts, or pass guarantees are invented.
- **Impact on security, data, API and UI:** Existing protected routes (including `/api/v1/enquiries`, CSRF, sessions, and RBAC) remain unchanged. Public copy uses `PUBLIC_SITE_DEFAULTS` as a graceful fallback when the API is unreachable.
- **Approver:** Project owner (requested public landing page implementation)
- **Documents/code affected:** `DECISIONS_AND_OPEN_QUESTIONS.md`, `PROJECT_CONTEXT.md`, `TASK_LOG.md`, `packages/shared/src/public.ts`, `apps/api/src/modules/public/public.routes.ts`, `apps/api/src/app.ts`, `apps/web/index.html`, `apps/web/src/config/publicSite.ts`, `apps/web/src/styles/public.css`, `apps/web/src/components/public/*`, `apps/web/src/pages/PublicLandingPage.tsx`, `apps/web/src/App.tsx`.
