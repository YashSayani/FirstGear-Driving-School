import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookCheck,
  BookOpen,
  Calendar,
  Car,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileBadge,
  GraduationCap,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  PERMISSIONS,
  ROLE_DISPLAY_NAMES,
  ROLES,
  type DashboardOverviewDTO,
  type LessonDTO,
  type PaginatedResponse,
  type RtoCaseDTO,
  type VehicleDTO,
} from '@firstgear/shared';
import { apiRequest, formatInrPaise, formatIstDateTime, todayIstIso } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { SessionMeter } from '../components/SessionMeter';
import { StatusBadge } from '../components/StatusBadge';

interface FleetAlertsPayload {
  expiringDocs: Array<{
    id: string;
    vehicleId: string;
    registrationNumber: string;
    documentType: string;
    daysUntilExpiry: number;
  }>;
  expiredDocs: Array<{
    id: string;
    vehicleId: string;
    registrationNumber: string;
    documentType: string;
    daysUntilExpiry: number;
  }>;
  openIncidentsCount: number;
  unassignedFinesCount: number;
}

interface TriageItem {
  id: string;
  priority: 'critical' | 'urgent' | 'normal';
  tone: 'danger' | 'warning' | 'info';
  badge: string;
  title: string;
  detail: string;
  to: string;
  cta: string;
}

export function DashboardPage() {
  const { session, hasPermission } = useAuth();
  const primaryRole = session?.user.roles[0];
  const isStaffDesk =
    primaryRole === ROLES.ADMIN || primaryRole === ROLES.RECEPTIONIST;
  const isInstructor = primaryRole === ROLES.INSTRUCTOR;
  const isLearner = primaryRole === ROLES.LEARNER;
  const isParent = primaryRole === ROLES.PARENT;

  const canViewReports = hasPermission(PERMISSIONS.REPORT_VIEW);
  const canViewVehicles = hasPermission(PERMISSIONS.VEHICLE_READ);
  const canViewLearners = hasPermission(PERMISSIONS.LEARNER_READ);
  const canViewLessons = hasPermission(PERMISSIONS.LESSON_READ);

  const [overview, setOverview] = useState<DashboardOverviewDTO | null>(null);
  const [alerts, setAlerts] = useState<FleetAlertsPayload | null>(null);
  const [downVehicles, setDownVehicles] = useState<VehicleDTO[]>([]);
  const [rtoIssues, setRtoIssues] = useState<RtoCaseDTO[]>([]);
  const [roleLessons, setRoleLessons] = useState<LessonDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let active = true;
    setLoading(true);
    setLoadError(null);

    const tasks: Array<Promise<void>> = [];

    if (isStaffDesk) {
      if (canViewReports) {
        tasks.push(
          apiRequest<{ data: DashboardOverviewDTO }>('/reports/overview')
            .then((res) => {
              if (active) setOverview(res.data);
            })
            .catch(() => {
              if (active) setLoadError('Some live metrics could not be loaded. Refresh to retry.');
            }),
        );
      }
      if (canViewVehicles) {
        tasks.push(
          apiRequest<{ data: FleetAlertsPayload }>('/fleet/alerts')
            .then((res) => {
              if (active) setAlerts(res.data);
            })
            .catch(() => {
              if (active) setAlerts(null);
            }),
        );
        tasks.push(
          apiRequest<{ data: VehicleDTO[] }>('/vehicles')
            .then((res) => {
              if (active) {
                setDownVehicles(
                  res.data.filter((v) => v.status === 'BREAKDOWN' || v.status === 'MAINTENANCE'),
                );
              }
            })
            .catch(() => {
              if (active) setDownVehicles([]);
            }),
        );
      }
      if (canViewLearners && canViewReports) {
        tasks.push(
          apiRequest<{ data: RtoCaseDTO[] }>('/rto/cases')
            .then((res) => {
              if (active) {
                setRtoIssues(
                  res.data.filter(
                    (c) => c.expiryWarning === 'EXPIRED' || c.expiryWarning === 'EXPIRING_SOON',
                  ),
                );
              }
            })
            .catch(() => {
              if (active) setRtoIssues([]);
            }),
        );
      }
    } else if (canViewLessons) {
      tasks.push(
        apiRequest<PaginatedResponse<LessonDTO>>('/lessons?page=1&pageSize=20')
          .then((res) => {
            if (active) setRoleLessons(res.data);
          })
          .catch(() => {
            if (active) setRoleLessons([]);
          }),
      );
    }

    Promise.allSettled(tasks).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [session, isStaffDesk, canViewReports, canViewVehicles, canViewLearners, canViewLessons]);

  if (!session) return null;

  const roleLabel = primaryRole ? ROLE_DISPLAY_NAMES[primaryRole] : 'User';
  const branchLabel = session.branches.map((b) => b.name).join(', ') || 'No active branch';

  const upcomingLessons = roleLessons
    .filter((l) => l.status === 'SCHEDULED' || l.status === 'CONFIRMED' || l.status === 'IN_PROGRESS')
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const nextLesson = upcomingLessons[0] ?? null;

  // -------------------------------------------------------------------------
  // Slice 5: Instructor Mobile-First Workspace (Large Next Lesson + Thumb Start)
  // -------------------------------------------------------------------------
  if (isInstructor) {
    return (
      <div>
        <PageHeader
          kicker="Instructor · Today"
          title={`Hi, ${session.user.fullName}`}
          subtitle={`${branchLabel} · ${todayIstIso()}`}
        />

        {loading ? (
          <div className="fg-card" role="status" aria-live="polite">
            <div className="fg-skeleton" style={{ width: '50%', marginBottom: 10 }} />
            <div className="fg-skeleton" />
          </div>
        ) : nextLesson ? (
          <section className="fg-next-lesson-card" aria-label="Next lesson">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span className="fg-kicker" style={{ margin: 0 }}>Next lesson</span>
              <StatusBadge tone="info" label={nextLesson.status} />
            </div>
            <h2 className="fg-h1" style={{ marginTop: 8, fontSize: 26 }}>
              {nextLesson.learnerName}
            </h2>
            <p className="fg-tnum" style={{ fontSize: 16, fontWeight: 600, margin: '6px 0 4px' }}>
              {formatIstDateTime(nextLesson.startsAt)}
            </p>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              {nextLesson.vehicleRegistration} ({nextLesson.vehicleCategory}) · {nextLesson.learnerCode}
            </p>
            <Link
              to="/schedule"
              className="fg-btn fg-btn-primary"
              style={{ width: '100%', minHeight: 50, fontSize: 16 }}
            >
              <ClipboardCheck size={18} aria-hidden="true" />
              <span>Start &amp; tap lesson notes</span>
            </Link>
          </section>
        ) : (
          <section className="fg-card" style={{ marginBottom: 20 }}>
            <h2 className="fg-h3">No upcoming lessons assigned</h2>
            <p className="fg-muted" style={{ margin: '6px 0 12px' }}>
              Check your full schedule or review past learner records.
            </p>
            <Link to="/schedule" className="fg-btn">Open schedule</Link>
          </section>
        )}

        <section className="fg-triage-panel" aria-label="Upcoming lesson queue">
          <div className="fg-triage-header">
            <h2 className="fg-h3">Upcoming queue</h2>
            <span className="fg-small fg-muted fg-tnum">{upcomingLessons.length} lesson(s)</span>
          </div>
          {upcomingLessons.length === 0 ? (
            <div style={{ padding: 20 }} className="fg-small fg-muted">Nothing queued yet.</div>
          ) : (
            upcomingLessons.map((l) => (
              <div key={l.id} className="fg-triage-row">
                <StatusBadge tone="info" label={l.status} />
                <div>
                  <div style={{ fontWeight: 600 }}>{l.learnerName}</div>
                  <div className="fg-small fg-muted fg-tnum">
                    {formatIstDateTime(l.startsAt)} · {l.vehicleRegistration}
                  </div>
                </div>
                <Link to="/schedule" className="fg-btn">Open</Link>
              </div>
            ))
          )}
        </section>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Slice 6: Learner 5-Second Home (Next Lesson + SessionMeter + Licence Journey)
  // -------------------------------------------------------------------------
  if (isLearner) {
    return (
      <div>
        <PageHeader
          kicker="Learner Home"
          title={`Welcome, ${session.user.fullName}`}
          subtitle="Your next lesson, session balance, and licence journey at a glance."
        />

        {nextLesson ? (
          <section className="fg-next-lesson-card" aria-label="Next lesson">
            <span className="fg-kicker" style={{ margin: 0 }}>Next lesson</span>
            <h2 className="fg-h2" style={{ marginTop: 6 }}>
              {formatIstDateTime(nextLesson.startsAt)}
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '4px 0 12px' }}>
              Instructor: {nextLesson.instructorName} · Vehicle: {nextLesson.vehicleRegistration}
            </p>
            <Link to="/schedule" className="fg-btn fg-btn-primary">
              <Calendar size={16} aria-hidden="true" />
              <span>View schedule</span>
            </Link>
          </section>
        ) : (
          <section className="fg-card" style={{ marginBottom: 20 }}>
            <h2 className="fg-h3">No upcoming lesson booked</h2>
            <p className="fg-muted" style={{ margin: '6px 0 0' }}>
              Contact the front desk or open Schedule to review eligible slots.
            </p>
          </section>
        )}

        <section className="fg-card" style={{ marginBottom: 20 }}>
          <SessionMeter
            label="Course sessions"
            purchased={0}
            consumed={0}
            reserved={0}
            showReservePolicyNote
          />
          <p className="fg-small fg-muted" style={{ margin: '10px 0 0' }}>
            Detailed ledger-derived balances appear on your learner enrolment record.
          </p>
        </section>

        <section className="fg-card" style={{ marginBottom: 20 }}>
          <h2 className="fg-h3" style={{ marginBottom: 10 }}>Licence journey</h2>
          <div className="fg-stepper">
            <div className="fg-step current">1. Documents</div>
            <div className="fg-step">2. LL Applied</div>
            <div className="fg-step">3. LL Issued</div>
            <div className="fg-step">4. 30-day Wait</div>
            <div className="fg-step">5. Driving Test</div>
            <div className="fg-step">6. Result</div>
          </div>
          <p className="fg-small fg-muted" style={{ margin: '10px 0 0' }}>
            Official document expiry dates are the source of truth (BR-08).
          </p>
        </section>

        <div className="fg-quick-links">
          <Link to="/schedule" className="fg-btn"><Calendar size={15} aria-hidden="true" /> Schedule</Link>
          <Link to="/theory" className="fg-btn"><BookCheck size={15} aria-hidden="true" /> Theory practice</Link>
          <Link to="/payments" className="fg-btn"><Wallet size={15} aria-hidden="true" /> Payments</Link>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Slice 6 + PAR-01: Parent / Guardian Read-Only Home connected to linked data
  // -------------------------------------------------------------------------
  if (isParent) {
    return (
      <div>
        <PageHeader
          kicker="Parent / Guardian · Read-Only"
          title={`Welcome, ${session.user.fullName}`}
          subtitle="Live view of actively linked learners with recorded consent."
        />

        <div className="fg-alert fg-alert-info" role="status">
          <ShieldCheck size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>
            Read-only portal (BR-09). Payment visibility is optional and controlled by learner
            consent. Access can be revoked by an administrator without affecting learner history.
          </span>
        </div>

        <section className="fg-card" style={{ marginBottom: 20 }}>
          <h2 className="fg-h3" style={{ marginBottom: 10 }}>Upcoming linked lessons</h2>
          {loading ? (
            <div className="fg-skeleton" />
          ) : upcomingLessons.length === 0 ? (
            <p className="fg-small fg-muted" style={{ margin: 0 }}>
              No upcoming lessons found for your linked learner(s), or schedule consent is not enabled.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {upcomingLessons.slice(0, 5).map((l) => (
                <div
                  key={l.id}
                  style={{
                    padding: 12,
                    border: '1px solid var(--fg-border)',
                    borderRadius: 'var(--fg-radius)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong>{l.learnerName}</strong>
                    <div className="fg-small fg-muted fg-tnum">
                      {formatIstDateTime(l.startsAt)} · {l.instructorName}
                    </div>
                  </div>
                  <StatusBadge tone="info" label={l.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="fg-card">
          <h2 className="fg-h3" style={{ marginBottom: 8 }}>Permitted views</h2>
          <div className="fg-quick-links">
            <Link to="/schedule" className="fg-btn">
              <Calendar size={15} aria-hidden="true" />
              <span>Linked learner schedule</span>
            </Link>
            <Link to="/learners" className="fg-btn">
              <ArrowRight size={15} aria-hidden="true" />
              <span>Linked learner progress</span>
            </Link>
            <Link to="/notifications" className="fg-btn">
              <ArrowRight size={15} aria-hidden="true" />
              <span>Notifications</span>
            </Link>
          </div>
        </section>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Slice 2: Admin / Owner & Receptionist Dispatch Desk
  // -------------------------------------------------------------------------
  const triageItems: TriageItem[] = [];

  for (const v of downVehicles) {
    triageItems.push({
      id: `veh-${v.id}`,
      priority: v.status === 'BREAKDOWN' ? 'critical' : 'urgent',
      tone: v.status === 'BREAKDOWN' ? 'danger' : 'warning',
      badge: v.status === 'BREAKDOWN' ? 'Breakdown' : 'Maintenance',
      title: `${v.registrationNumber} (${v.makeModel}) unavailable`,
      detail: 'Blocked from new bookings. Reassign affected lessons or log return-to-service.',
      to: `/vehicles/${v.id}`,
      cta: 'Open vehicle',
    });
  }

  if (overview && overview.finance.overdueInstallmentsCount > 0) {
    triageItems.push({
      id: 'fin-overdue',
      priority: 'critical',
      tone: 'danger',
      badge: 'Overdue',
      title: `${overview.finance.overdueInstallmentsCount} overdue installment(s)`,
      detail: `Outstanding balance across branch: ${formatInrPaise(overview.finance.outstandingPaise)}.`,
      to: '/payments',
      cta: 'Open billing',
    });
  }

  if (alerts) {
    for (const d of alerts.expiredDocs) {
      triageItems.push({
        id: `doc-exp-${d.id}`,
        priority: 'critical',
        tone: 'danger',
        badge: 'Expired doc',
        title: `${d.registrationNumber} — ${d.documentType.replace(/_/g, ' ')} expired`,
        detail: `Expired ${Math.abs(d.daysUntilExpiry)} day(s) ago. Renew compliance document.`,
        to: `/vehicles/${d.vehicleId}`,
        cta: 'Renew doc',
      });
    }
    if (alerts.openIncidentsCount > 0) {
      triageItems.push({
        id: 'fleet-inc',
        priority: 'urgent',
        tone: 'warning',
        badge: 'Incident',
        title: `${alerts.openIncidentsCount} open vehicle incident(s)`,
        detail: 'Review reported damage or breakdowns before releasing vehicles.',
        to: '/vehicles',
        cta: 'Review fleet',
      });
    }
    if (alerts.unassignedFinesCount > 0) {
      triageItems.push({
        id: 'fleet-fines',
        priority: 'urgent',
        tone: 'warning',
        badge: 'Unassigned',
        title: `${alerts.unassignedFinesCount} traffic fine(s) under review`,
        detail: 'Assign only with trip/lesson evidence (BR-10).',
        to: '/vehicles',
        cta: 'Review fines',
      });
    }
    for (const d of alerts.expiringDocs) {
      triageItems.push({
        id: `doc-soon-${d.id}`,
        priority: 'normal',
        tone: 'warning',
        badge: `Due ${d.daysUntilExpiry}d`,
        title: `${d.registrationNumber} — ${d.documentType.replace(/_/g, ' ')} expiring`,
        detail: 'Within 30-day renewal window.',
        to: `/vehicles/${d.vehicleId}`,
        cta: 'View doc',
      });
    }
  }

  for (const r of rtoIssues) {
    triageItems.push({
      id: `rto-${r.id}`,
      priority: r.expiryWarning === 'EXPIRED' ? 'critical' : 'normal',
      tone: r.expiryWarning === 'EXPIRED' ? 'danger' : 'warning',
      badge: r.expiryWarning === 'EXPIRED' ? 'LL expired' : 'LL expiring',
      title: `${r.learnerName} (${r.learnerCode}) learner licence`,
      detail: `Official expiry: ${r.expiryDate ?? '—'}. Update status or schedule driving test.`,
      to: '/rto',
      cta: 'Open RTO',
    });
  }

  if (overview && overview.operations.pendingEnquiries > 0) {
    triageItems.push({
      id: 'enq-pending',
      priority: 'normal',
      tone: 'info',
      badge: 'Follow-up',
      title: `${overview.operations.pendingEnquiries} open enquiry lead(s)`,
      detail: 'Contact new, contacted, or trial-requested leads to convert enrolments.',
      to: '/enquiries',
      cta: 'Open enquiries',
    });
  }

  const quickLinks = [
    { label: 'Schedule', to: '/schedule', icon: Calendar, show: hasPermission(PERMISSIONS.LESSON_READ) },
    { label: 'Enquiries', to: '/enquiries', icon: ClipboardList, show: hasPermission(PERMISSIONS.ENQUIRY_READ) },
    { label: 'Learners', to: '/learners', icon: GraduationCap, show: hasPermission(PERMISSIONS.LEARNER_READ) },
    { label: 'Vehicles', to: '/vehicles', icon: Car, show: hasPermission(PERMISSIONS.VEHICLE_READ) },
    { label: 'Payments', to: '/payments', icon: Wallet, show: hasPermission(PERMISSIONS.PAYMENT_READ) },
    { label: 'RTO', to: '/rto', icon: FileBadge, show: hasPermission(PERMISSIONS.LEARNER_READ) },
    { label: 'Courses', to: '/courses', icon: BookOpen, show: hasPermission(PERMISSIONS.COURSE_READ) },
  ].filter((l) => l.show);

  const urgentCount = triageItems.filter((i) => i.priority !== 'normal').length;

  return (
    <div>
      <PageHeader
        kicker={`${roleLabel} · Dispatch Desk`}
        title={`Today, ${todayIstIso()}`}
        subtitle={`${branchLabel} · Pune, Maharashtra (IST)`}
        actions={
          hasPermission(PERMISSIONS.LESSON_SCHEDULE) ? (
            <Link to="/schedule" className="fg-btn fg-btn-primary">
              <Calendar size={16} aria-hidden="true" />
              <span>Open schedule</span>
            </Link>
          ) : undefined
        }
      />

      {loadError && (
        <div className="fg-alert fg-alert-warning" role="status">
          <span>{loadError}</span>
        </div>
      )}

      <section className="fg-triage-panel" aria-label="Action triage queue">
        <div className="fg-triage-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 className="fg-h3">Needs action now</h2>
            <span className="fg-small fg-muted fg-tnum">{triageItems.length} item(s)</span>
            {urgentCount > 0 && (
              <span className="fg-amber-tag fg-tnum">{urgentCount} urgent</span>
            )}
          </div>
          <span className="fg-small fg-muted">Sorted by urgency</span>
        </div>

        {loading ? (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }} role="status" aria-live="polite">
            <div className="fg-skeleton" style={{ width: '55%' }} />
            <div className="fg-skeleton" />
            <div className="fg-skeleton" style={{ width: '75%' }} />
          </div>
        ) : triageItems.length === 0 ? (
          <div style={{ padding: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckCircle2 size={20} style={{ color: 'var(--fg-success)' }} aria-hidden="true" />
            <div>
              <strong>All clear.</strong>{' '}
              <span className="fg-muted">No broken vehicles, overdue installments, expired documents, or open fines.</span>
            </div>
          </div>
        ) : (
          <div>
            {triageItems.map((item) => (
              <div
                key={item.id}
                className={`fg-triage-row${item.priority === 'critical' ? ' critical' : item.priority === 'urgent' ? ' urgent' : ''}`}
              >
                <StatusBadge tone={item.tone} label={item.badge} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{item.title}</div>
                  <div className="fg-small fg-muted">{item.detail}</div>
                </div>
                <Link to={item.to} className="fg-btn" style={{ whiteSpace: 'nowrap' }}>
                  <span>{item.cta}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {overview && (
        <section className="fg-summary-strip" aria-label="Today's numbers">
          <div className="fg-summary-cell">
            <div className="fg-summary-label">Lessons today</div>
            <div className="fg-summary-value">{overview.operations.lessonsToday}</div>
            <div className="fg-summary-meta">{overview.operations.completedLessonsToday} completed</div>
          </div>
          <div className="fg-summary-cell">
            <div className="fg-summary-label">Upcoming</div>
            <div className="fg-summary-value">{overview.operations.upcomingLessons}</div>
            <div className="fg-summary-meta">{overview.operations.activeLeavesToday} leave(s) today</div>
          </div>
          <div className="fg-summary-cell">
            <div className="fg-summary-label">Fleet ready</div>
            <div className="fg-summary-value">
              {overview.operations.totalVehicles - overview.operations.unavailableVehicles} / {overview.operations.totalVehicles}
            </div>
            <div className="fg-summary-meta">{overview.operations.unavailableVehicles} unavailable</div>
          </div>
          <div className="fg-summary-cell">
            <div className="fg-summary-label">Net collected</div>
            <div className="fg-summary-value" style={{ color: 'var(--fg-success)' }}>
              {formatInrPaise(overview.finance.netCollectedPaise)}
            </div>
            <div className="fg-summary-meta">Billed {formatInrPaise(overview.finance.billedPaise)}</div>
          </div>
          <div className="fg-summary-cell">
            <div className="fg-summary-label">Outstanding</div>
            <div className="fg-summary-value">{formatInrPaise(overview.finance.outstandingPaise)}</div>
            <div className="fg-summary-meta">{overview.finance.overdueInstallmentsCount} overdue</div>
          </div>
        </section>
      )}

      <div className="fg-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div className="fg-quick-links" role="navigation" aria-label="Quick workspace links">
          {quickLinks.map((l) => {
            const Icon = l.icon;
            return (
              <Link key={l.to} to={l.to} className="fg-btn">
                <Icon size={15} aria-hidden="true" />
                <span>{l.label}</span>
              </Link>
            );
          })}
        </div>
        <StatusBadge tone="warning" label="Policy pending (OD-01 to OD-15)" />
      </div>
    </div>
  );
}
