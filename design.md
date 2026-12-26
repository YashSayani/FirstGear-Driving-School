# FirstGear Design Specification

> **Status: intended design, not yet verified against the prototype.**
> This is written from the FirstGear Figma Make prompt pack. The code of "FirstGear Design System and App Shell" could not be read, so actual colours, components and screens may differ.

## 1. Principles
- Calm, trustworthy and operational.
- One clear primary action per screen.
- What needs action now comes first.
- Never invent a policy value: show a **Policy pending** tag.

## 2. Colour
| Token | Value | Use |
|---|---|---|
| primary | `#0F5C63` | Primary actions, active navigation |
| accent | `#F2A33A` | Highlights, with dark text |
| background | `#F7F8F6` | Page |
| surface | `#FFFFFF` | Cards, drawers |
| text | `#17201F` | Body text |
| text-muted | `#5B6765` | Secondary text |
| border | `#DDE3E1` | Dividers, decorative edges |
| success | `#1F7A4D` | Completed, paid, verified |
| warning | `#9A5B00` | Expiring, pending |
| danger | `#B3261E` | Failed, destructive |
| info | `#1D5FA7` | Informational |

Status is always shown with icon and text, never colour alone.

## 3. Type, spacing and shape
- Font: Inter, with a system sans-serif fallback.
- Sizes: 12, 14, 16, 20, 24, 32px.
- Spacing: 8px grid. Radius: 8px. Subtle shadows only.
- Money: ₹ with Indian digit grouping. Date: `Mon, 4 Jan 2027`. Time: 12-hour IST.

## 4. Responsive layout
| Width | Layout |
|---|---|
| 1440 | Collapsible sidebar, tables, resource calendar |
| 834 | Condensed layout |
| 390 | Cards instead of tables, single-column forms |

Admin and Receptionist are desktop-first. Instructor, Learner and Parent are mobile-first with up to 5 bottom tabs and the rest under More.

## 5. Components
- **Input:** buttons, fields, selects, date and time pickers, search, filter chips, file upload.
- **Display:** data table, stat card, status badge, tabs, timeline, calendar.
- **Flow:** stepper, side drawer, confirmation dialog, toast.
- **States:** empty, skeleton, error, permission denied, booking conflict, offline.

## 6. Navigation by role
| Role | Navigation |
|---|---|
| Admin | Dashboard, Enquiries, Learners, Courses, Schedule, Instructors, Vehicles, Payments, RTO & Documents, Reports, Staff & Roles, Settings, Audit Log, Notifications |
| Receptionist | Dashboard, Enquiries, Learners, Enrolments, Schedule, Payments, Documents, RTO Tracking, Notifications |
| Instructor | My Schedule, My Learners, Lesson Records, Report Issue, More (Availability, Teaching Hours, Notifications) |
| Learner | Home, Book, Schedule, Progress, More (Course, Documents, Licence Journey, Theory Practice, Payments, Notifications, Support, Profile) |
| Parent | Learner, Schedule, Progress, Payments (if granted), Notifications |

## 7. Key flows
1. Enquiry → conversion → enrolment → payment → receipt.
2. Booking → lesson → attendance and progress → balance update.
3. Cancellation: 3 hours or more before uses no session; later uses one.
4. Breakdown or absence → affected lessons → reassign or reschedule → notify.
5. Refund request → Admin approval → linked refund record.
6. Licence milestones → test result → retake or feedback.

## 8. Interaction rules
- Confirm destructive and money actions, stating the consequence.
- Show success only after the server confirms.
- Errors say what happened and what to do next.
- Keep entered data after an error.
- Booking failures name the check that failed.
- Parent access is read-only.

## 9. Accessibility
WCAG AA contrast, visible focus, labelled fields, keyboard navigation, targets of at least 44px, text usable at 200%, reduced motion respected.

## 10. Awaiting owner approval
- Upcoming bookings reserve sessions.
- Late rescheduling counts like late cancellation.
- School-initiated changes use no session.
- A reported breakdown holds the vehicle.
- Policy pending: trial fee, no-show, unpaid-balance booking, skill rating scale, instructor pay.

## 11. To verify against the prototype
- [ ] Colour and type values in `index.css`
- [ ] Components that were actually built
- [ ] Screens in `Admin.tsx`, `FrontDesk.tsx`, `Instructor.tsx`, `Portal.tsx`
- [ ] Layouts at 390, 834 and 1440px
- [ ] Missing states or broken flows
