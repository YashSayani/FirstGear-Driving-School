# FirstGear Design Specification

> **Status: verified against `FirstGear_figma/` (2026-12-26).**
> Exact tokens, SVG brand mark, RoadArt vector art, dark rail sidebar, split-screen login, and component primitives were extracted directly from `FirstGear_figma/src/index.css` and `FirstGear_figma/src/App.tsx` and ported into `apps/web`.

## 1. Principles
- Calm, trustworthy and operational.
- One clear primary action per screen.
- What needs action now comes first.
- Never invent a policy value: show a **Policy pending** tag.

## 2. Colour
| Token | Value | Use |
|---|---|---|
| primary | `#0F5C63` | Primary actions, active accents (hover `#0B484E`, soft `#EAF3F1`) |
| rail | `#102C2E` | Dark sidebar rail & auth hero background (`#193638` surface, `#25494A` active, `#1D393B` hover) |
| accent | `#F2A33A` | Brand mark, highlights (`#FFC675` active rail icon, `#FFD08B` hero location) |
| background | `#F7F8F6` | Page canvas |
| surface | `#FFFFFF` | Cards, drawers, modals, topbar |
| text | `#17201F` | Body text |
| text-muted | `#5B6765` | Secondary text |
| border | `#DDE3E1` | Dividers, decorative edges (`#F5F8F6` table header, `#F8FAF9` row hover) |
| success | `#1F7A4D` | Completed, paid, verified (`#E7F4EC` badge bg) |
| warning | `#9A5B00` | Expiring, pending (`#FFF2DD` badge bg) |
| danger | `#B3261E` | Failed, destructive (`#FCECEA` badge bg, hover `#912019`) |
| info | `#1D5FA7` | Informational (`#EAF2FC` badge bg) |
| neutral | `#465350` | Neutral / secondary state (`#EDF1EF` badge bg) |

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

## 11. Verified against `FirstGear_figma/`
- [x] Colour and type values in `FirstGear_figma/src/index.css` (added `--color-rail: #102c2e`, `--shadow-panel`, Inter `400–800`)
- [x] Brand mark SVG, RoadArt SVG, buttons, badges (incl. `neutral`), panels, tables, and modal backdrop in `FirstGear_figma/src/App.tsx`
- [x] Split-screen Login + dark collapsible Rail sidebar + sticky topbar with breadcrumb & avatar menu ported to `apps/web`
- [x] `FirstGear_figma/public/favicon.png` copied to `apps/web/public/favicon.png`
- [ ] Phase 4–7 screens from `Admin.tsx`, `FrontDesk.tsx`, `Instructor.tsx`, and `Portal.tsx` will be ported as their backend APIs are implemented.
