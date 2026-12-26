# FirstGear — Role-Based Access Control

## 1. Roles
Initial business roles:
- **Owner/Admin:** full authority within the business/authorized branch scope.
- **Receptionist:** admissions and approved front-desk operations.
- **Instructor:** assigned lessons, attendance and learner progress.
- **Learner:** own profile, course, lessons and permitted financial view.
- **Parent/Guardian:** only explicitly linked learner information.

A user may have multiple roles only if the business approves it. Avoid implicit privilege inheritance.

## 2. Permission model
Use permission identifiers such as:
- `learner.read`, `learner.create`, `learner.update`
- `admission.manage`
- `lesson.read`, `lesson.schedule`, `lesson.reschedule`
- `attendance.record`, `attendance.override`
- `vehicle.read`, `vehicle.manage`
- `payment.read`, `payment.record_offline`, `payment.refund`
- `installment.extend_due_date`
- `report.view`, `report.export`
- `user.manage`, `role.assign`
- `audit.read`

Separate permission to view from permission to create, update, approve, delete, export or manage.

## 3. Baseline role matrix

| Capability | Admin | Receptionist | Instructor | Learner | Parent |
|---|---:|---:|---:|---:|---:|
| Manage users and roles | Yes | No | No | No | No |
| Manage courses/packages | Yes | No | No | No | No |
| Manage enquiries/admissions | Yes | Yes | No | No | No |
| View learner records | Scoped | Operational | Assigned only | Own | Linked only |
| Edit learner records | Yes | Limited fields | No | Limited own profile | No |
| Schedule/reschedule lessons | Yes | Yes | Request only* | Request only* | Request only* |
| View lesson schedule | Yes | Yes | Assigned | Own | Linked |
| Record attendance | Yes/override | No* | Assigned | No | No |
| Assess learner progress | Yes | No | Assigned | View own | View linked |
| Manage vehicles | Yes | Limited view | No | No | No |
| Record fuel/maintenance | Yes | Approved workflow | Report issue* | No | No |
| View payments | Yes | Operational | No | Own | Linked, if allowed |
| Record offline payment | Yes | Authorized | No | No | No |
| Approve refund | Yes | No | No | Request only | Request only |
| Extend installment date | Yes | No* | No | Request only | Request only |
| View financial reports | Yes | Limited | No | No | No |
| Export sensitive data | Explicit permission | No by default | No | No | No |
| View audit logs | Yes | No | No | No | No |

`*` Finalize according to SRS and operational policy. Do not grant these permissions by assumption.

## 4. Mandatory data-scope rules
- Admin access is limited to assigned business/branch scope unless a separately authorized platform role exists.
- Receptionist sees only records needed for front-desk duties.
- Instructor sees only assigned learners and lessons.
- Learner sees only their own records.
- Parent sees only records of currently linked learners and only permitted fields.
- Every read, write, search, export and download applies the same scope rules.
- A guessed or changed record ID must never bypass ownership checks.

## 5. Sensitive operations
Require explicit permissions and audit events for:
- Assigning roles or changing permissions.
- Changing course fees or applying discounts.
- Recording or correcting offline payments.
- Issuing refunds.
- Extending due dates.
- Overriding attendance or lesson status.
- Exporting personal or financial data.
- Changing branch membership.

## 6. Implementation rules
- Use centralized authorization policies.
- Do not scatter role-name checks throughout the code.
- Resolve actor permissions and data scope on the server.
- Deny by default when permission or scope is missing.
- Never accept a role or permission list from the client as authoritative.
- Test both allowed and denied cases for every protected endpoint.
- Revoke or refresh sessions/claims after permission changes.
