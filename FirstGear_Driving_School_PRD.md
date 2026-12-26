# Product Requirements Document (PRD)
## FirstGear Driving School Management System

| Document field | Value |
|---|---|
| Product | FirstGear Driving School Management System |
| Version | 1.0 |
| Status | Development baseline |
| Prepared for | Product owner, administrator, developers, UI/UX designer and AI coding agents |
| Business location | Pune, India |
| Primary purpose | Manage the complete learner journey and daily driving-school operations |

---

## 1. Product overview

FirstGear is a driving school that needs one central platform to manage enquiries, learner enrolment, courses, lesson scheduling, instructors, vehicles, learner progress, licence-related milestones, payments, expenses and business reports.

The product replaces scattered WhatsApp conversations, paper folders, a whiteboard timetable and disconnected financial records.

The platform must support the complete journey:

**Enquiry → Trial lesson (if applicable) → Enrolment → Course purchase → Lesson booking → Training → Learner progress → Licence/RTO milestones → Test result → Completion and feedback.**

The system must also support the operational work behind every lesson: instructor availability, vehicle availability, maintenance, fuel, breakdowns, payments and notifications.

### Product principle

Build a reliable operational system, not merely a collection of CRUD screens. Every important action must enforce business rules, preserve history and clearly communicate its result.

---

## 2. Business context

The initial operating assumptions supplied for FirstGear are:

| Item | Baseline |
|---|---:|
| New learners | Approximately 120 per month |
| Dual-control cars | 12 |
| Scooters | 6 |
| Instructors | 10 |
| Operating lesson window | 6:00 AM–8:00 PM |
| Instructor shifts | Morning and evening |
| Business location | Pune, India |

These figures are initial planning assumptions, not hard-coded limits. The owner should be able to update operational records as the school changes.

### Current problems

1. Enquiries arrive through calls, walk-ins and WhatsApp and are easily forgotten.
2. Timetables are maintained on a whiteboard and changed manually.
3. Learner progress is stored in instructors' memory and is lost when instructors change.
4. Learner documents are kept in paper folders.
5. Learner-licence and RTO dates are easy to miss.
6. Vehicle documents, servicing, fuel and repair costs are not centralized.
7. Payments, outstanding balances and operating costs are difficult to reconcile.
8. The owner cannot easily see course performance, vehicle costs, instructor workload or enquiry conversion.

---

## 3. Product goals and success measures

### 3.1 Goals

- Capture and follow up every enquiry.
- Convert a trial learner into an enrolled learner without re-entering the same information.
- Maintain a single, searchable learner record.
- Prevent double-booking of instructors and vehicles.
- Let learners view availability and manage eligible bookings.
- Track course sessions accurately, including cancellation rules.
- Preserve learner progress across instructor changes.
- Track learner documents, learner-licence dates and RTO milestones.
- Maintain vehicle availability, maintenance, fuel, documents and traffic-fine records.
- Record payments, invoices, outstanding balances and instructor compensation inputs.
- Give the owner timely operational and financial reports.
- Protect personal, identity, payment and parent/guardian information through role-based access.

### 3.2 Suggested measurable indicators

The owner should be able to review:

- Enquiry-to-enrolment conversion rate.
- Number of new learners by course and period.
- Lessons scheduled, completed, cancelled and marked no-show.
- Instructor utilization and teaching hours.
- Vehicle utilization and downtime.
- Course sessions remaining per learner.
- Outstanding learner balances and overdue payments.
- Revenue by course and revenue type.
- Fuel, maintenance and other vehicle operating costs.
- Learner-licence expiry and RTO milestones due.
- First-attempt driving-test pass rate, where results are recorded.

Targets are not yet defined. Do not invent target percentages or financial targets.

---

## 4. Users, roles and permissions

The product has five user-facing roles. A parent/guardian account is optional and must be linked to a learner with that learner's consent or an appropriate school-approved authorization.

### 4.1 Admin / Owner

The owner has overall business control.

**Responsibilities**
- View the business dashboard.
- Create, edit, deactivate and manage staff accounts.
- Configure courses, prices, session rules, operating hours and cancellation policy.
- View and manage learners, instructors, vehicles and schedules.
- Approve exceptional changes such as refunds, fee adjustments and disputed records.
- Manage vehicle maintenance, expenses, documents and traffic fines.
- View financial reports, outstanding balances and instructor compensation summaries.
- Review audit history and operational reports.

### 4.2 Receptionist

The receptionist manages front-office operations.

**Responsibilities**
- Capture calls, walk-ins and WhatsApp enquiries.
- Follow up enquiries and record outcomes.
- Register learners and maintain contact details.
- Record parent/guardian details where applicable.
- Collect and verify required documents.
- Create enrolments and assign courses.
- Schedule or reschedule lessons within permission limits.
- Record cash, card, UPI and other supported payment entries.
- Generate and share bills/receipts.
- Track licence paperwork and RTO appointment details.
- Escalate refunds, disputes and exceptional requests to the owner.

Receptionists must not change system-wide permissions, delete financial history or approve their own restricted exceptions unless the owner explicitly grants that permission.

### 4.3 Instructor

The instructor manages assigned teaching activities.

**Responsibilities**
- View their own schedule and assigned learners.
- View relevant learner history and previous progress notes.
- See vehicle details for each assigned lesson.
- Mark lesson attendance and lesson status.
- Record topics practised, skill assessment, notes and recommendations.
- Report learner safety concerns, vehicle faults, accidents or incidents.
- Report leave or unavailability.
- View their own teaching-hour summary.

Instructors must not view unrelated financial records or edit course prices.

### 4.4 Learner

The learner uses the portal to manage their training.

**Responsibilities**
- View their profile and enrolment.
- View active course, total sessions, used sessions and remaining sessions.
- View available lesson slots.
- Book, move or cancel eligible lessons.
- View upcoming and past lessons.
- Receive reminders and schedule-change notifications.
- Upload or review required documents.
- Track learner-licence and RTO milestones.
- Complete theory practice tests.
- View progress feedback and payment history.
- Submit feedback or raise a concern.

A learner must only access their own data.

### 4.5 Parent / Guardian

This role is optional and limited to a learner explicitly linked to the account.

**Responsibilities**
- View the linked learner's permitted schedule.
- View attendance and progress summaries.
- View course-session balance.
- View payment information only where authorized.
- Receive important school notifications where authorized.

Parents must not automatically receive access to every learner document, private note or account detail. Access must be configurable and consent-aware.

### 4.6 Permission enforcement

- Enforce permissions on the backend for every protected operation.
- Hiding a button in the frontend is not sufficient authorization.
- Deny access by default.
- Record sensitive administrative actions in an audit log.
- Do not expose another learner's records by changing an ID in a URL or API request.

---

## 5. Courses and package configuration

The following are the initial course catalogue values from the project brief. The owner must be able to configure future prices and course contents without changing source code.

| Course | Initial price | Included services |
|---|---:|---|
| Two-Wheeler | ₹3,500 | 10 scooter riding lessons of 30 minutes and a road-signs class |
| Car Learner | ₹7,500 | 20 driving lessons of 45 minutes in a dual-control car, home pick-up, theory classes and 4 simulator sessions |
| Car + Licence | ₹10,500 | Everything in Car Learner, help with licence forms, an RTO test booking and school car on test day |
| Refresher | ₹700 per lesson | One-hour lesson for an existing licence holder |

### Course rules

1. Store a price snapshot on each enrolment so a later price change does not alter an existing learner's agreed price.
2. Store included entitlements as configurable course items: practical lessons, theory classes, simulator sessions and licence assistance.
3. Track each entitlement separately. Do not count a simulator session as a practical driving lesson.
4. A learner's remaining session count must be calculated from valid session transactions, not manually typed into a profile.
5. Extra lessons after course completion use a configurable price. The brief gives ₹450 per extra lesson as an example; this must be confirmed and configured by the owner.
6. Refresher lessons are one-hour units and should be priced per lesson unless the owner configures another package.
7. Support course upgrade or additional purchase through an explicit transaction. Preserve the old enrolment and payment history.
8. Do not silently change a learner's package when a course catalogue price changes.

---

## 6. Scope

### 6.1 MVP — required for the first usable release

- Authentication and role-based access.
- Staff account management.
- Enquiry/lead management.
- Learner registration and profile.
- Document checklist and secure document storage.
- Course catalogue and enrolment.
- Instructor records and availability.
- Vehicle records and availability.
- Lesson scheduling, booking, rescheduling and cancellation.
- Double-booking prevention.
- Lesson attendance and session accounting.
- Instructor lesson notes and learner progress.
- Payment records, balances and receipts.
- Basic notifications and notification history.
- Vehicle breakdown and maintenance reporting.
- Basic dashboard and operational reports.
- Audit trail for sensitive actions.

### 6.2 Next release

- Learner theory practice tests.
- Learner-licence and RTO workflow tracking.
- Vehicle document expiry reminders.
- Fuel and detailed vehicle expense tracking.
- Traffic-fine assignment to the responsible driver, where evidence exists.
- Instructor compensation calculation based on approved teaching hours.
- Parent/guardian portal.
- Advanced analytics and exportable reports.

### 6.3 Later / optional

- Payment gateway integration.
- SMS, WhatsApp Business and email provider integrations.
- Automated scheduling suggestions.
- Multiple branches.
- Digital signature provider integration.
- Official RTO or government integrations, only where a supported and authorized API exists.
- Mobile application or progressive web app enhancements.

### 6.4 Out of scope unless separately approved

- Direct issuance or approval of a driving licence.
- Claiming that the school can control RTO systems without an official integration.
- Automatic legal or medical eligibility decisions.
- GPS tracking of vehicles or learners.
- Payroll, accounting or GST filing as a complete replacement for specialist software.
- Collecting or storing card numbers or CVV values.

---

## 7. Functional requirements

Priority definitions:
- **P0:** Required for MVP; do not release the relevant workflow without it.
- **P1:** Important; implement after the core workflow.
- **P2:** Optional or later enhancement.

### 7.1 Authentication and account management

**FR-AUTH-01 (P0):** Users can sign in using the configured login identifier and password.

**FR-AUTH-02 (P0):** The system identifies the user's role and enforces permissions on every protected backend endpoint.

**FR-AUTH-03 (P0):** Admin can create, update, deactivate and reactivate staff accounts.

**FR-AUTH-04 (P0):** Passwords must be securely hashed. Never store plaintext passwords.

**FR-AUTH-05 (P0):** Provide secure password reset or an administrator-assisted reset process.

**FR-AUTH-06 (P0):** Apply rate limits to authentication attempts and protect against common session/token misuse.

**FR-AUTH-07 (P1):** Record login and important security events.

### 7.2 Enquiry / lead management

**FR-LEAD-01 (P0):** Receptionist can create an enquiry from a phone call, walk-in or WhatsApp.

**FR-LEAD-02 (P0):** Capture name, phone, preferred contact method, course interest, vehicle category, preferred schedule, pickup requirement and notes.

**FR-LEAD-03 (P0):** Track enquiry status: New, Contacted, Trial Requested, Trial Scheduled, Converted, Lost.

**FR-LEAD-04 (P0):** Record follow-up date, assigned staff member and follow-up outcome.

**FR-LEAD-05 (P0):** Warn about likely duplicate enquiries using phone number and other identifying fields. Do not automatically merge records without staff confirmation.

**FR-LEAD-06 (P1):** Convert an enquiry into a learner/enrolment while reusing captured details. Do not ask staff to re-enter the same information.

**FR-LEAD-07 (P1):** Support trial lesson scheduling and record its outcome. Define whether a trial is free or paid in business settings; this is not specified in the source brief.

### 7.3 Learner profile and enrolment

**FR-LEARNER-01 (P0):** Receptionist can create a learner profile with contact information and relevant personal details.

**FR-LEARNER-02 (P0):** Store emergency contact and optional parent/guardian link where applicable.

**FR-LEARNER-03 (P0):** Capture course, vehicle category, preferred time, pickup address and pickup preference.

**FR-LEARNER-04 (P0):** Maintain a document checklist with document type, upload, verification status, reviewer and rejection reason.

**FR-LEARNER-05 (P0):** Support enrolment form acceptance/signature. If no e-sign provider is integrated, store the uploaded signed form or recorded acceptance with timestamp and actor.

**FR-LEARNER-06 (P0):** Search learners by name, phone, learner ID and enrolment status.

**FR-LEARNER-07 (P0):** Display learner history: enquiries, enrolments, lessons, progress, documents, payments and licence milestones according to the viewer's permissions.

**FR-LEARNER-08 (P1):** Support profile correction requests and maintain a history for sensitive changes.

### 7.4 Course and entitlement management

**FR-COURSE-01 (P0):** Admin can create and update course definitions, prices, durations and included entitlements.

**FR-COURSE-02 (P0):** Each enrolment stores a snapshot of the selected course name, price and entitlements at purchase time.

**FR-COURSE-03 (P0):** Display purchased, consumed, remaining and expired entitlements.

**FR-COURSE-04 (P0):** Prevent booking a package lesson when no eligible entitlement remains, unless an authorized extra lesson is purchased or approved.

**FR-COURSE-05 (P1):** Support course upgrades, additional packages and extra lessons while retaining transaction history.

### 7.5 Instructor management

**FR-INST-01 (P0):** Admin can create and update instructor profiles, contact details, employment status, shift and teaching categories.

**FR-INST-02 (P0):** Store the vehicle categories and teaching qualifications an instructor is authorized to teach.

**FR-INST-03 (P0):** Store weekly availability and leave/unavailability periods.

**FR-INST-04 (P0):** Prevent an instructor from being assigned to overlapping lessons.

**FR-INST-05 (P0):** Instructor can view their schedule and assigned learner details needed for the lesson.

**FR-INST-06 (P0):** Instructor can report absence, leave or emergency unavailability.

**FR-INST-07 (P1):** Show instructor workload and approved teaching hours.

### 7.6 Vehicle and fleet management

**FR-VEH-01 (P0):** Admin can create and update vehicle records.

**FR-VEH-02 (P0):** Store registration number, category, make/model, status, assigned branch (if applicable), and relevant notes.

**FR-VEH-03 (P0):** Vehicle status must include Available, Assigned, Maintenance, Breakdown, Inactive.

**FR-VEH-04 (P0):** Prevent a vehicle from being assigned to overlapping lessons.

**FR-VEH-05 (P0):** Prevent a vehicle marked Breakdown, Maintenance or Inactive from being booked.

**FR-VEH-06 (P1):** Store insurance, PUC, registration and other document expiry dates and send reminders.

**FR-VEH-07 (P1):** Record servicing, repairs, fuel purchases, odometer readings and expenses.

**FR-VEH-08 (P1):** Record accidents, damage and incident reports with date, vehicle, involved lesson/driver where known, description and supporting evidence.

**FR-VEH-09 (P1):** Record traffic fines and link them to the vehicle and the responsible driver only when the assignment is supported by reliable records. Preserve an Unassigned/Under Review state.

**FR-VEH-10 (P1):** Show vehicle maintenance history, downtime and total operating cost for a selected period.

### 7.7 Scheduling and lesson booking

**FR-BOOK-01 (P0):** The system supports lessons between 6:00 AM and 8:00 PM, using configurable school operating hours.

**FR-BOOK-02 (P0):** Default lesson durations are:
- Two-Wheeler practical lesson: 30 minutes.
- Car practical lesson: 45 minutes.
- Refresher lesson: 60 minutes.

**FR-BOOK-03 (P0):** Learner can view eligible available slots.

**FR-BOOK-04 (P0):** A booking must validate learner eligibility, course entitlement, instructor availability, vehicle availability, instructor qualification and required vehicle category.

**FR-BOOK-05 (P0):** Prevent overlapping active bookings for the same instructor or vehicle. Enforce this safely on the backend and database, not only in the UI.

**FR-BOOK-06 (P0):** Learner can book, move or cancel their own eligible lessons.

**FR-BOOK-07 (P0):** Receptionist and authorized admin can create or modify bookings for a learner.

**FR-BOOK-08 (P0):** Record who created, moved or cancelled a booking and when.

**FR-BOOK-09 (P0):** Send a reminder one day before the lesson, subject to notification configuration.

**FR-BOOK-10 (P0):** A cancellation made less than 3 hours before the lesson counts as a consumed session, according to the supplied business brief.

**FR-BOOK-11 (P0):** A cancellation made at least 3 hours before the lesson does not consume the session, unless an authorized policy exception is recorded.

**FR-BOOK-12 (P0):** If an instructor or vehicle becomes unavailable, identify affected bookings and allow authorized staff to reassign or reschedule them.

**FR-BOOK-13 (P1):** Support home pickup address and pickup instructions for eligible car lessons.

**FR-BOOK-14 (P1):** Support a learner's request for a woman instructor. Treat this as a scheduling preference, not a guarantee; show an unavailable state when no suitable instructor is available.

**FR-BOOK-15 (P1):** Provide a daily schedule view for the receptionist/admin and a personal schedule view for instructors and learners.

### 7.8 Lesson delivery, attendance and progress

**FR-LESSON-01 (P0):** A lesson has a lifecycle: Scheduled, Confirmed, In Progress, Completed, Cancelled, No-Show, Disrupted.

**FR-LESSON-02 (P0):** Instructor can mark attendance and record the lesson outcome.

**FR-LESSON-03 (P0):** For each completed lesson, instructor records topics practised, skill ratings, notes and recommended next steps.

**FR-LESSON-04 (P0):** Store progress against a consistent skill list, including steering, clutch control, gear shifting, braking, parking, hill start, reversing, road awareness and road safety where relevant to the vehicle category.

**FR-LESSON-05 (P0):** Any subsequently assigned instructor can review the learner's previous progress.

**FR-LESSON-06 (P0):** Learner can view an appropriate progress summary.

**FR-LESSON-07 (P1):** Authorized parent/guardian can view permitted progress summaries.

**FR-LESSON-08 (P0):** Session consumption must happen exactly once for a lesson that qualifies as consumed.

**FR-LESSON-09 (P0):** A lesson correction or reversal must create an auditable adjustment. Never silently erase a consumed session transaction.

**FR-LESSON-10 (P1):** Track theory classes and simulator sessions as separate lesson types and entitlements.

### 7.9 Learner licence, RTO and test workflow

**FR-RTO-01 (P1):** Track the learner's licence status, application date, issue date and expiry date where supplied.

**FR-RTO-02 (P1):** Based on the project brief, show the earliest driving-test eligibility date as 30 days after learner-licence issue date. This is a reminder/calculation for staff, not legal advice; allow authorized correction if official rules change.

**FR-RTO-03 (P1):** Flag learner licences approaching expiry. The brief states a six-month validity period; store the actual expiry date from the official document as the source of truth.

**FR-RTO-04 (P1):** Track document collection, form assistance, RTO appointment date, test vehicle and test result.

**FR-RTO-05 (P1):** Test result options: Not Scheduled, Scheduled, Passed, Failed, Rescheduled, Unknown.

**FR-RTO-06 (P1):** If a learner fails, allow staff to record the result, recommend extra lessons and schedule a new test date.

**FR-RTO-07 (P1):** If a learner passes, mark the milestone, request feedback/review and allow staff to offer another course.

**FR-RTO-08 (P1):** For Car + Licence learners, support the included licence assistance, test booking record and school vehicle assignment on test day.

**FR-RTO-09 (P1):** Display a clear learner journey/status from documents pending through test result.

### 7.10 Theory practice tests

**FR-THEORY-01 (P1):** Learners can take practice tests on road signs and traffic rules.

**FR-THEORY-02 (P1):** Admin can manage question sets, categories, correct answers and explanations.

**FR-THEORY-03 (P1):** Store attempts, score, date and topic-level performance.

**FR-THEORY-04 (P1):** Practice test results help instructors assess readiness; they do not automatically guarantee readiness for an official test.

### 7.11 Payments, invoices and refunds

**FR-PAY-01 (P0):** Record payments against a learner and, where applicable, a specific enrolment or invoice.

**FR-PAY-02 (P0):** Support payment methods Cash, Card, UPI and Other (configurable).

**FR-PAY-03 (P0):** Support partial payments and multiple payments against the same enrolment.

**FR-PAY-04 (P0):** Calculate paid amount, total payable and outstanding balance from payment records and approved adjustments.

**FR-PAY-05 (P0):** Record payment date, amount, method, reference number where available, recorded-by user and status.

**FR-PAY-06 (P0):** Payment statuses include Pending, Paid, Failed, Refunded, Partially Refunded and Reversed.

**FR-PAY-07 (P0):** Generate a bill/receipt showing school charges and government licence/RTO fees separately.

**FR-PAY-08 (P0):** Support GST fields and invoice details as configured by the business. Tax rates and compliance rules must be confirmed by the owner/accountant; do not hard-code an assumed rate.

**FR-PAY-09 (P0):** Preserve historical invoice lines and tax calculations after course price changes.

**FR-PAY-10 (P0):** Refunds and fee adjustments require authorized approval and must create a new financial record linked to the original transaction.

**FR-PAY-11 (P0):** Prevent duplicate payment recording caused by repeated submissions. Use a unique payment reference/idempotency key where possible.

**FR-PAY-12 (P1):** Payment gateway integration must verify payment status on the backend using the provider's verified callback/webhook or server-side verification.

**FR-PAY-13 (P1):** Show outstanding and overdue balances to authorized staff and the learner.

### 7.12 Instructor compensation

**FR-COMP-01 (P1):** Record instructor teaching hours based on lessons that meet the school's approved compensation rules.

**FR-COMP-02 (P1):** Allow the owner to configure compensation rules, such as hourly, per lesson or another agreed model.

**FR-COMP-03 (P1):** Show a compensation summary for review and approval.

**FR-COMP-04 (P1):** Corrections must be auditable. Do not treat a scheduled lesson as payable automatically.

### 7.13 Notifications

**FR-NOTIFY-01 (P0):** Create in-app notifications for important events.

**FR-NOTIFY-02 (P0):** Store notification recipient, event type, message, creation time, delivery status and read status.

**FR-NOTIFY-03 (P0):** Notify learners about booking confirmation, rescheduling, cancellation, next-day reminders, payment reminders and important vehicle/instructor disruptions affecting their lesson.

**FR-NOTIFY-04 (P0):** Notify admin/receptionist about instructor absence, vehicle breakdown, document expiry and important operational exceptions.

**FR-NOTIFY-05 (P1):** Support email and SMS through configured providers.

**FR-NOTIFY-06 (P2):** Support WhatsApp Business messaging through an approved provider and template process.

**FR-NOTIFY-07 (P0):** If external delivery fails, retain the notification event and delivery failure status. Retry according to a bounded retry policy; do not silently discard it.

**FR-NOTIFY-08 (P0):** Avoid duplicate notifications when an event or webhook is processed more than once.

### 7.14 Reports and dashboard

**FR-REPORT-01 (P0):** Admin dashboard shows today's lessons, upcoming lessons, instructor absences, unavailable vehicles, pending enquiries and outstanding payments.

**FR-REPORT-02 (P0):** Show enrolments and revenue summaries by day, week and month.

**FR-REPORT-03 (P1):** Show revenue by course and revenue type: course fees, extra lessons, licence services and refresher lessons.

**FR-REPORT-04 (P1):** Show vehicle expenses by vehicle and category, including fuel, servicing and repairs.

**FR-REPORT-05 (P1):** Show instructor teaching hours and utilization.

**FR-REPORT-06 (P1):** Show enquiry conversion and learner-test outcomes, including first-attempt pass rate when sufficient data exists.

**FR-REPORT-07 (P0):** Financial reports must distinguish collected payments from billed revenue and outstanding balances.

**FR-REPORT-08 (P1):** Allow authorized users to export reports to CSV or PDF.

### 7.15 Audit and activity history

**FR-AUDIT-01 (P0):** Record sensitive actions such as payment changes, refunds, course price changes, booking overrides, role changes, document verification and vehicle status changes.

**FR-AUDIT-02 (P0):** Store actor, action, entity, timestamp and relevant before/after values, while avoiding unnecessary exposure of secrets or sensitive document contents.

**FR-AUDIT-03 (P0):** Audit records must not be editable by ordinary users.

---

## 8. Core business rules

These rules are the source of truth for implementation. If a requirement conflicts with a rule, stop and ask the product owner rather than silently choosing.

### BR-01: Booking eligibility

A lesson can be confirmed only if:
- The learner is active and eligible.
- The learner has a valid entitlement or an authorized extra lesson.
- The requested lesson type and vehicle category match the course.
- The instructor is active, available and qualified.
- The vehicle is active, available and suitable.
- The learner has no conflicting lesson.
- The instructor has no overlapping lesson.
- The vehicle has no overlapping lesson.
- The time is within operating hours and shift availability.

### BR-02: Double-booking prevention

The backend must validate availability at the time of booking and persist the booking atomically. Two simultaneous requests must not reserve the same instructor or vehicle for overlapping periods.

### BR-03: Cancellation threshold

- Cancellation at least 3 hours before lesson start: session is not consumed.
- Cancellation less than 3 hours before lesson start: session is consumed.
- Store the cancellation timestamp and actor.
- Time comparisons must use the school's configured timezone.
- An authorized exception must record who approved it and why.

### BR-04: Session accounting

- A qualifying completed lesson consumes one matching practical entitlement.
- A late cancellation consumes one matching entitlement.
- An early cancellation does not consume an entitlement.
- A no-show policy is not specified in the brief. Until confirmed, do not invent whether it consumes a session; make it an explicit configurable rule.
- A disrupted lesson requires an explicit outcome: resume, reschedule, partial credit or consume. The owner must define the policy before this automation is enabled.
- Session consumption must be idempotent: one lesson can create at most one consumption transaction for a given entitlement.

### BR-05: Instructor or vehicle disruption

When an instructor becomes unavailable or a vehicle breaks down:
1. Mark the resource unavailable with reason and effective time.
2. Find future affected bookings.
3. Alert authorized staff.
4. Offer eligible replacement instructor/vehicle or rescheduling.
5. Revalidate all constraints before confirming a replacement.
6. Notify affected learners after the change is confirmed.
7. Preserve the original booking and reassignment history.

### BR-06: Course price history

A course price update applies to new enrolments only. Existing enrolments retain their agreed price unless an authorized adjustment is recorded.

### BR-07: Financial history

Never overwrite or delete a successful payment to correct a mistake. Use reversal, refund or adjustment records linked to the original transaction.

### BR-08: Licence dates

The official document's recorded expiry date is the source of truth. The six-month validity and 30-day waiting period are project-brief rules to display as reminders and must be reviewed against current official requirements before production use.

### BR-09: Parent access

A parent can only see a learner account explicitly linked and authorized. Parent access can be revoked without deleting the learner's account or history.

### BR-10: Vehicle traffic fines

A fine must not be assigned to an instructor solely because that instructor is usually assigned to a vehicle. Use the actual trip/lesson assignment and supporting evidence. Otherwise keep the fine under review.

---

## 9. Key workflows

### 9.1 Enquiry to enrolment

1. Receptionist creates an enquiry.
2. System checks for likely duplicates.
3. Receptionist records course interest and contact details.
4. If requested, receptionist schedules a trial lesson.
5. Trial outcome is recorded.
6. On conversion, staff create the learner and enrolment using existing enquiry data.
7. Documents are collected and verified.
8. Learner accepts/signs the enrolment form.
9. Payment or payment plan is recorded.
10. Learner receives account/enrolment confirmation.

### 9.2 Book a driving lesson

1. Learner selects course/entitlement and lesson type.
2. System displays eligible slots.
3. Learner selects date and time.
4. Backend validates learner, entitlement, instructor, vehicle and schedule.
5. Booking is saved atomically.
6. Session remains unconsumed until the applicable lesson outcome.
7. Confirmation and reminder notifications are created.
8. Instructor sees the booking on their schedule.

### 9.3 Complete a lesson

1. Instructor opens the assigned lesson.
2. Instructor marks attendance and starts the lesson.
3. Instructor records topics practised and skill ratings.
4. Instructor marks the lesson completed.
5. Backend creates exactly one entitlement consumption transaction.
6. Learner's remaining session count updates.
7. Learner can view the progress summary.
8. Authorized parent can view permitted progress.

### 9.4 Vehicle breakdown

1. Instructor or staff reports the breakdown.
2. Admin/receptionist is notified.
3. Admin marks vehicle as Breakdown.
4. System identifies future bookings affected by the vehicle.
5. Admin selects a suitable replacement vehicle or reschedules.
6. Backend revalidates the booking.
7. Learner and instructor are notified.
8. Repair and maintenance records are added.
9. Vehicle returns to Available only after an authorized user records that it is safe and ready.

### 9.5 Instructor absence

1. Instructor reports leave or admin records unavailability.
2. System identifies affected lessons.
3. Admin reviews qualified instructors with available time.
4. Admin reassigns or reschedules lessons.
5. Learners and replacement instructors are notified.
6. Original assignment history remains available.

### 9.6 Licence and test workflow

1. Staff records learner-licence application and issue details.
2. System displays recorded expiry date and estimated earliest test eligibility date.
3. Staff tracks document checklist and RTO appointment.
4. Test-day vehicle is assigned and confirmed.
5. Result is recorded.
6. If failed, staff records follow-up lessons and next test date.
7. If passed, learner journey is marked successful and feedback is requested.

### 9.7 Payment and balance

1. Staff selects learner and enrolment/invoice.
2. System displays amount payable and previous payments.
3. Staff records the new payment and method.
4. Backend validates amount and prevents duplicate submission.
5. Balance is recalculated from ledger entries.
6. Receipt is generated.
7. Learner and authorized staff can view the updated payment history.

---

## 10. Important edge cases and expected behaviour

| Scenario | Expected behaviour |
|---|---|
| Two learners request the same instructor at the same time | Only one overlapping booking can be confirmed |
| Two receptionists book the same car simultaneously | Database/backend constraint rejects one request and returns a clear conflict message |
| Instructor calls in sick before the first lesson | Mark unavailable, find affected lessons and prompt reassignment |
| Car breaks down while learner is waiting at home | Mark vehicle unavailable, alert staff, arrange replacement or reschedule and notify learner |
| Car breaks down during an active lesson | Mark lesson Disrupted; record elapsed time and incident; apply an owner-approved resolution; do not automatically consume or refund without a configured policy |
| Learner cancels 2 hours before lesson | Consume session under the supplied 3-hour rule |
| Learner cancels 4 hours before lesson | Do not consume session |
| Learner does not attend | Mark No-Show; apply only after the owner defines the no-show policy |
| Learner has no sessions left | Block package booking and show purchase/approval route for extra lesson |
| Learner changes instructor | New instructor can see relevant prior progress; old lesson history remains unchanged |
| Learner's learner licence expires soon | Show warning and notify authorized staff/learner |
| Payment request is submitted twice | Do not create duplicate payment entries |
| Payment provider reports success but browser closes | Verify through backend/provider status before marking paid |
| Refund is approved | Create refund record linked to original payment; preserve original payment |
| Vehicle insurance expires | Alert staff; configurable policy can block future assignments until updated |
| Traffic fine arrives but driver is unknown | Keep Unassigned/Under Review; do not guess the driver |
| Parent access is revoked | Parent can no longer access the learner portal; learner history remains intact |
| Notification provider is unavailable | Keep notification event and failure status; retry according to policy |
| Staff member leaves the school | Deactivate account; preserve historical actions under that account |

---

## 11. Data model — conceptual entities

This section describes the business entities. It is not a final database schema. Choose exact field types and relationships during database design.

| Entity | Purpose | Important relationships |
|---|---|---|
| User | Login identity and account status | Has one or more roles/permissions |
| Role / Permission | Access control | Assigned to users |
| StaffProfile | Staff-specific details | Linked to User |
| InstructorProfile | Teaching qualifications and availability | Linked to StaffProfile |
| Learner | Learner personal and contact profile | May link to User and guardian |
| GuardianLink | Parent/guardian access and consent | Links guardian User to Learner |
| Lead / Enquiry | Prospective learner and follow-up | Can convert to Learner |
| Course | Configurable course catalogue | Has course entitlements |
| CourseEntitlement | Practical/theory/simulator allowance | Belongs to Course |
| Enrolment | Purchased course instance and price snapshot | Links Learner and Course |
| EntitlementLedger | Purchases, consumption, reversals and adjustments | Links Enrolment and Lesson |
| Document | Uploaded document metadata and verification | Links Learner or Vehicle |
| Vehicle | Car/scooter and current status | Has lessons and maintenance records |
| VehicleDocument | Insurance, PUC, registration and expiry | Links Vehicle |
| Availability | Instructor/vehicle working availability and exceptions | Links resource |
| LessonBooking | Scheduled lesson and assigned resources | Links Learner, Instructor, Vehicle |
| LessonRecord | Attendance, outcome and teaching notes | Links LessonBooking |
| SkillAssessment | Learner skill ratings by lesson | Links LessonRecord |
| Payment | Money received and payment status | Links Learner and Enrolment/Invoice |
| Invoice | Bill and line items | Links Learner and Enrolment |
| Refund / Adjustment | Financial correction linked to original record | Links Payment/Invoice |
| MaintenanceRecord | Service, repair and breakdown | Links Vehicle |
| FuelRecord | Fuel purchase and odometer | Links Vehicle |
| Incident | Accident/damage/operational incident | Links Vehicle and relevant lesson |
| TrafficFine | Fine and driver attribution status | Links Vehicle and, if known, driver/lesson |
| RtoCase | Learner licence, documents and RTO milestones | Links Learner |
| TestAppointment | Test date, vehicle and result | Links Learner/RtoCase |
| TheoryQuestion | Practice test question | Has category and answer options |
| TestAttempt | Learner's practice attempt and score | Links Learner and questions |
| Notification | In-app and external delivery record | Links recipient and event |
| AuditLog | Sensitive activity history | Links actor and affected entity |
| InstructorCompensation | Approved teaching hours and payable calculation | Links Instructor and lessons |

### Data integrity requirements

- Use stable unique IDs for all records.
- Normalize core entities; avoid storing multiple copies of the same learner or vehicle.
- Use indexes for common searches such as learner phone, vehicle registration and booking date.
- Enforce unique vehicle registration numbers within the relevant jurisdiction/business rules.
- Use transactions or equivalent atomic operations for booking confirmation, payment posting and entitlement consumption.
- Store timestamps consistently and display them in the configured school timezone.
- Store money as integer minor units (paise) or a safe decimal representation. Never use floating-point arithmetic for financial totals.
- Store uploaded files in secure file/object storage; store metadata and access permissions in the database.
- Use soft deactivation/archive where historical records must remain available.

---

## 12. Non-functional requirements

### 12.1 Security and privacy

- Use secure password hashing.
- Use HTTPS in production.
- Enforce role-based authorization on the backend.
- Validate and sanitize all user input.
- Protect against common web vulnerabilities, including injection, broken access control, cross-site scripting and CSRF where relevant to the authentication design.
- Apply rate limiting to login and sensitive endpoints.
- Keep secrets and provider keys in environment variables or a secret manager.
- Do not store card CVV or raw card details.
- Restrict access to identity documents and private learner information.
- Log security-relevant events without logging passwords, tokens or unnecessary personal data.

### 12.2 Reliability and data integrity

- Prevent duplicate bookings, payments and session consumption.
- Use database transactions for multi-record financial and scheduling operations.
- Provide backup and tested restore procedures.
- Preserve audit history for sensitive changes.
- Fail safely: if availability cannot be verified, do not confirm a booking.

### 12.3 Performance

Initial product target, to be validated during implementation:
- Common dashboard and list pages should normally load within 3 seconds on a typical broadband connection.
- Search should support pagination and server-side filtering.
- Avoid loading all learners, lessons or payments into the browser at once.
- Use indexes for frequent filter and lookup fields.

### 12.4 Usability and accessibility

- Responsive layout for desktop, tablet and mobile.
- Instructor workflows must be usable on a phone.
- Use clear status labels and actionable error messages.
- Forms must show required fields, validation and save status.
- Use accessible labels, keyboard navigation and adequate contrast.
- Confirm destructive or financially sensitive actions.

### 12.5 Maintainability

- Keep UI, API/business logic and persistence responsibilities separated.
- Reuse shared components and validation rules.
- Centralize business rules; do not duplicate booking or payment logic across screens.
- Provide clear error handling and structured logs.
- Include automated tests for critical business rules.

---

## 13. UI / UX requirements

### 13.1 Common application shell

- Role-aware navigation.
- Clear page title and primary action.
- Search and filters for large lists.
- Consistent status badges.
- Loading, empty, error and success states.
- Confirmation dialogs for sensitive operations.
- Responsive sidebar/navigation.

### 13.2 Suggested navigation by role

**Admin / Owner**
- Dashboard
- Enquiries
- Learners
- Courses
- Schedule
- Instructors
- Vehicles
- Payments
- RTO & Documents
- Reports
- Staff & Roles
- Settings
- Audit Log

**Receptionist**
- Dashboard
- Enquiries
- Learners
- Enrolments
- Schedule
- Payments
- Documents
- RTO Tracking

**Instructor**
- My Schedule
- My Learners
- Lesson Records
- Progress Updates
- Report Breakdown / Incident
- My Availability

**Learner**
- Dashboard
- My Course
- Book a Lesson
- My Schedule
- My Progress
- Documents
- Licence Journey
- Payments
- Notifications

**Parent / Guardian**
- Linked Learner
- Schedule
- Progress
- Session Balance
- Authorized Payment Summary
- Notifications

### 13.3 Required UI states

Every data-driven page must handle:
- Initial loading.
- Empty result.
- Validation error.
- Server error.
- Permission denied.
- Successful save.
- Conflict (for example, a slot was just booked by someone else).
- Offline or network interruption where appropriate.

---

## 14. API and backend behaviour guidelines

The final endpoint list will be defined during API design. Follow these rules:

1. Use resource-oriented routes and correct HTTP methods.
2. Validate request bodies on the server.
3. Authenticate and authorize every protected route.
4. Return consistent response shapes and meaningful HTTP status codes.
5. Use pagination for list endpoints.
6. Use filters and sorting on the server for large datasets.
7. Use idempotency keys or equivalent safeguards for payment and booking operations that may be retried.
8. Return a conflict response when a requested slot is no longer available.
9. Do not trust user-supplied totals, prices, roles, session balances or payment statuses.
10. Calculate financial totals and entitlement balances on the backend.
11. Keep provider integrations behind service modules so the core product is not coupled to one SMS, payment or email provider.
12. Do not expose internal stack traces or secrets in API responses.

### Suggested domain/service boundaries

- Authentication and authorization
- Enquiries and learner management
- Courses and enrolments
- Scheduling and availability
- Lessons and progress
- Fleet and maintenance
- Payments and invoicing
- RTO and documents
- Notifications
- Reports and audit

These are logical boundaries. They do not require microservices. A modular monolith is a reasonable initial implementation unless measured scale or deployment needs justify a different architecture.

---

## 15. Acceptance criteria for the MVP

The MVP is not complete until the following end-to-end checks pass.

### Enquiry and enrolment
- [ ] Receptionist can create an enquiry and record follow-up.
- [ ] A converted enquiry reuses the captured details.
- [ ] Learner can be enrolled in one of the configured courses.
- [ ] Documents can be uploaded and marked pending, verified or rejected.

### Booking
- [ ] Learner can view available eligible slots.
- [ ] Booking rejects an instructor conflict.
- [ ] Booking rejects a vehicle conflict.
- [ ] Booking rejects an unqualified instructor or unsuitable vehicle.
- [ ] Two simultaneous requests cannot confirm the same resource/time.
- [ ] Cancellation at 2 hours consumes the session.
- [ ] Cancellation at 4 hours does not consume the session.
- [ ] Cancellation and reassignment history is retained.

### Lesson and progress
- [ ] Instructor can view assigned lessons.
- [ ] Instructor can mark attendance and complete a lesson.
- [ ] Instructor can save skill assessments and notes.
- [ ] A completed lesson consumes exactly one matching entitlement.
- [ ] A second submission cannot consume the same entitlement again.
- [ ] A replacement instructor can view relevant previous progress.

### Fleet
- [ ] Vehicle can be marked Breakdown or Maintenance.
- [ ] Unavailable vehicle cannot be assigned to a new lesson.
- [ ] Admin can identify affected future bookings.
- [ ] Reassignment triggers learner/instructor notifications.
- [ ] Vehicle service and document-expiry records can be stored.

### Payments
- [ ] Partial payments update the outstanding balance correctly.
- [ ] Duplicate payment submission does not create a second payment.
- [ ] Receipt shows school charges and government fees separately.
- [ ] Refund creates a linked record and preserves the original payment.
- [ ] Course price changes do not alter historical enrolments.

### Access and audit
- [ ] Learner cannot view another learner's information.
- [ ] Instructor cannot edit course pricing.
- [ ] Parent can only view an authorized linked learner.
- [ ] Sensitive administrative actions are audited.
- [ ] Deactivated staff cannot sign in.

### Notifications and reporting
- [ ] Booking confirmation and next-day reminder events are generated.
- [ ] Disruption notifications are generated for affected learners.
- [ ] Failed external delivery remains visible for retry/attention.
- [ ] Dashboard distinguishes collected money from outstanding balances.

---

## 16. Development plan for AI-assisted / vibe coding

Build incrementally. Do not ask an AI coding agent to generate the entire application in one prompt.

### Phase 0 — Requirement confirmation
- Review this PRD with the product owner.
- Resolve the open decisions in Section 17.
- Confirm roles, permissions and operational policies.
- Freeze the MVP scope.

**Deliverable:** Approved PRD and business rules.

### Phase 1 — Technical foundation
- Choose the stack and project structure.
- Configure environment variables and secrets.
- Set up database connection and migrations/schema.
- Implement authentication, roles and permission middleware.
- Add error handling, logging and validation conventions.

**Deliverable:** Working application shell and secure authentication.

### Phase 2 — Core records
- Staff and instructor management.
- Learner profiles.
- Enquiries and conversion.
- Course catalogue and enrolments.
- Document metadata and secure upload flow.

**Deliverable:** Staff can manage the learner lifecycle up to enrolment.

### Phase 3 — Scheduling engine
- Instructor availability.
- Vehicle availability.
- Slot generation.
- Booking and rescheduling.
- Conflict prevention.
- Cancellation rules and entitlement ledger.

**Deliverable:** Reliable end-to-end lesson booking.

### Phase 4 — Lesson operations
- Instructor schedule.
- Attendance.
- Lesson notes and skill assessment.
- Learner progress history.
- Session consumption.

**Deliverable:** Full lesson lifecycle.

### Phase 5 — Fleet operations
- Vehicle status.
- Breakdown reporting.
- Maintenance and servicing.
- Vehicle documents and expiry reminders.
- Fuel and expense records.

**Deliverable:** Fleet operations and disruption workflow.

### Phase 6 — Finance
- Invoices and payment records.
- Partial payments and balances.
- Receipts.
- Refunds and adjustments.
- Basic financial reports.

**Deliverable:** Auditable learner billing and collection.

### Phase 7 — RTO, notifications and theory
- Learner-licence milestones.
- RTO appointment and test results.
- Theory practice tests.
- Notification delivery integrations.
- Parent/guardian access.

**Deliverable:** Extended learner journey.

### Phase 8 — Reports, hardening and release
- Business reports.
- Permission review.
- Automated tests.
- Security checks.
- Backup and restore test.
- Responsive and usability testing.
- Deployment and monitoring.

**Deliverable:** Production-ready release candidate.

---

## 17. Open decisions — owner must confirm

Do not invent these policies. Use clearly marked configuration placeholders until the owner decides.

| ID | Decision needed | Recommended handling until confirmed |
|---|---|---|
| OD-01 | Is the trial lesson free, paid or chargeable only on conversion? | Make configurable; do not assume |
| OD-02 | What is the no-show session policy? | Record No-Show; do not consume automatically |
| OD-03 | What happens if a lesson is disrupted mid-session? | Record elapsed time and require an authorized resolution |
| OD-04 | Is the example ₹450 extra-lesson price final? | Store as configurable, unconfirmed price |
| OD-05 | What is the exact refund/cancellation policy for course withdrawal? | Require owner approval; no automatic refund formula |
| OD-06 | What GST rates and invoice fields apply? | Confirm with owner/accountant; make configurable |
| OD-07 | How are instructors paid: hourly, per lesson or salary plus incentives? | Record teaching hours; do not calculate final payroll until confirmed |
| OD-08 | Which channels are required at launch: in-app, email, SMS or WhatsApp? | Implement in-app notification records first |
| OD-09 | What is the parent/guardian consent and visibility policy? | Parent access off until explicitly authorized |
| OD-10 | What are the exact instructor shifts and break rules? | Admin-configurable availability |
| OD-11 | Are pickup zones, distance limits or pickup fees applicable? | Capture pickup address; do not calculate fee yet |
| OD-12 | What is the document retention and deletion policy? | Restrict access and seek owner/legal confirmation |
| OD-13 | Can a learner book while a payment balance is outstanding? | Make policy configurable; do not assume |
| OD-14 | Which official RTO processes can be integrated? | Manual tracking until an authorized API is confirmed |
| OD-15 | What is the approved skill-rating scale? | Start with a configurable rating scale and notes |

---

## 18. Instructions for AI coding agents

This section is mandatory when using tools such as Antigravity or other AI coding agents.

### 18.1 Work from the source of truth

- Treat this PRD as the product requirement source.
- Read the existing repository before changing files.
- Do not assume the project is empty.
- Do not replace existing working code or configuration without understanding it.
- If an existing implementation conflicts with this PRD, report the conflict before making a destructive change.

### 18.2 Implement one vertical slice at a time

For each feature:
1. Explain the feature and business rule being implemented.
2. Identify affected frontend pages, backend routes/services and database models.
3. Define validation and permission requirements.
4. Implement the backend rule first.
5. Implement the frontend workflow.
6. Add loading, empty, success, error and conflict states.
7. Write or update tests.
8. Run tests, lint and build checks.
9. Summarize changed files, decisions and remaining issues.

Do not move to the next feature until the current slice passes its acceptance criteria.

### 18.3 Never do these things

- Do not invent business policies where this PRD says owner confirmation is required.
- Do not hard-code course prices, tax rates, shifts or cancellation policies in UI components.
- Do not trust frontend calculations for money, availability or session balances.
- Do not implement role security only by hiding navigation items.
- Do not use mock data in production workflows without clearly labelling it.
- Do not create fake payment success responses.
- Do not silently delete financial, lesson or audit history.
- Do not confirm a booking before backend conflict validation succeeds.
- Do not create duplicate pages, models or API routes without checking existing code.
- Do not refactor unrelated modules while implementing a focused feature.
- Do not claim a feature is complete unless its tests and acceptance criteria pass.

### 18.4 Required response from the coding agent after each task

The agent must report:
- What was implemented.
- Which files were created or modified.
- Which business rules were enforced.
- Which tests were run and their results.
- Any known limitations.
- Any open decision requiring the product owner.
- The next smallest recommended task.

### 18.5 Definition of done

A feature is done only when:
- Its user workflow works end to end.
- Backend authorization is enforced.
- Server-side validation is present.
- Data integrity rules are enforced.
- Loading, empty, error and success states exist.
- Critical edge cases are tested.
- No unrelated existing functionality is broken.
- The build and relevant tests pass.
- Documentation is updated where necessary.

---

## 19. Final product outcome

When the defined scope is implemented, FirstGear should have one dependable system for managing enquiries, learners, courses, lessons, instructors, vehicles, licence milestones, payments and business performance.

The system should make it possible for:
- The owner to understand the business and control operations.
- The receptionist to coordinate learners, schedules and payments.
- The instructor to teach and maintain accurate progress records.
- The learner to manage lessons and understand their training journey.
- An authorized parent/guardian to follow relevant progress.

**The most important quality requirement is operational correctness:** a booking must not double-book resources, a session must not be deducted twice, a payment must not be duplicated, and a disruption must not disappear without an accountable resolution.
