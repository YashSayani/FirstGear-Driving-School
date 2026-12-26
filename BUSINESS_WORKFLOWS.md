# FirstGear — Business Workflows

## Purpose
Describe end-to-end operational behavior. The approved SRS remains the business source of truth. Any conflict or missing rule must be recorded for confirmation.

## 1. Enquiry to admission
1. Receptionist records a prospective learner and enquiry source.
2. Follow-ups and outcomes are recorded.
3. On acceptance, convert the enquiry into an admission without re-keying data.
4. Select the approved course/package and branch.
5. Capture required learner details and documents.
6. Create the enrolment and fee plan after validation.
7. Notify the learner and linked parent as configured.
8. Preserve enquiry and admission history.

## 2. Fee plan and installments
1. Admin configures a learner-specific installment schedule.
2. Validate that installment amounts and adjustments reconcile to the payable amount.
3. Store due dates and amounts.
4. Record payments against the correct learner/enrolment/installment.
5. Recalculate outstanding balance from trusted transaction records.
6. Mark unpaid installments overdue according to the approved date/time rule.
7. Notify learner and linked parent.
8. Admin may extend a due date with a reason; retain original and revised dates in history.
9. Do not apply automatic late fees. Any manual fee must be explicit, authorized and auditable.

## 3. Online payment
1. Backend creates a payment intent/order with the provider.
2. Client completes provider checkout.
3. Backend verifies the provider response or signed webhook.
4. Validate amount, currency, merchant and internal reference.
5. Process the event idempotently in a database transaction.
6. Update payment and installment allocation.
7. Issue receipt only after verified success.
8. Reconcile unresolved or mismatched events.

## 4. Offline payment
1. Authorized staff selects learner and outstanding installment.
2. Enter amount, method, reference and supporting details.
3. Server validates amount and permission.
4. Persist payment and allocation transactionally.
5. Generate receipt and audit actor/action.
6. Corrections must use reversal/adjustment records, not silent edits.

## 5. Refund
1. Learner/parent may submit a request if the SRS permits.
2. Authorized admin reviews eligibility and refundable balance.
3. Approve or reject with reason.
4. Process refund through the original provider/method where required.
5. Verify provider outcome.
6. Record refund as a separate linked transaction.
7. Prevent cumulative refunds exceeding the captured amount.
8. Notify relevant parties and preserve audit history.

## 6. Lesson scheduling
1. Authorized staff selects learner, course/enrolment, instructor, vehicle, date and time.
2. Server checks eligibility, instructor availability, vehicle availability, branch scope and lesson rules.
3. Create the booking transactionally.
4. Prevent overlapping active assignments.
5. Notify relevant users.
6. Reschedule/cancel with actor, reason and history.
7. Handle simultaneous booking attempts safely.

## 7. Instructor unavailability
1. Instructor reports absence or admin records leave.
2. Identify affected lessons.
3. Authorized staff reassigns instructor or reschedules/cancels.
4. Notify learner and linked parent.
5. Preserve the original assignment and change history.

## 8. Vehicle breakdown
1. Staff reports breakdown with vehicle, time, description and optional evidence.
2. Mark vehicle unavailable pending authorized review.
3. Identify affected lessons.
4. Assign another eligible vehicle or reschedule.
5. Notify learner and linked parent.
6. Record repair, cost, downtime and return-to-service approval.
7. Keep breakdown and maintenance history.

## 9. Attendance and progress
1. Instructor views assigned lesson.
2. Instructor records attendance within permitted time/policy.
3. Record lesson completion or an approved exception.
4. Capture skill assessment and feedback where required.
5. Learner/parent can view only permitted information.
6. Corrections require permission, reason and audit history.

## 10. Course completion
1. Evaluate required lesson count, attendance, assessments and financial/business conditions as defined by SRS.
2. Authorized role confirms completion.
3. Record completion date and outcome.
4. Generate certificate only if included in approved scope.
5. Notify learner and linked parent.

## 11. Notifications
- Notifications are triggered by committed business events, not by uncommitted UI actions.
- Store delivery status and attempt history.
- Retry transient failures with bounded backoff.
- Avoid duplicate notifications through event/idempotency keys.
- Do not include sensitive information in message previews.

## 12. Workflow state machines
For each stateful entity, document allowed states, transitions, actor permissions, validation, side effects and terminal states. Never accept arbitrary client-supplied status transitions.
