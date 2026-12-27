import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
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
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  PERMISSIONS,
  ROLES,
  type DashboardOverviewDTO,
  type FrontDeskHomeDTO,
  type InstructorHomeDTO,
  type LearnerHomeDTO,
  type ParentHomeDTO,
  type RoleCode,
  type RtoCaseDTO,
  type VehicleDTO,
} from '@firstgear/shared';
import {
  ApiClientError,
  apiRequest,
  formatInrPaise,
  formatIstDateLabel,
  formatIstDateTime,
  todayIstIso,
} from '../api/client';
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

const LICENCE_STEPS = [
  '1. Documents',
  '2. LL Applied',
  '3. LL Issued',
  '4. 30-day Wait',
  '5. Driving Test',
  '6. Result',
];

function LoadErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="fg-alert fg-alert-error" role="alert" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <AlertCircle size={18} aria-hidden="true" />
        <span>{message}</span>
      </span>
      <button type="button" className="fg-btn" onClick={onRetry}>
        <RefreshCw size={14} aria-hidden="true" />
        <span>Retry</span>
      </button>
    </div>
  );
}

export function DashboardPage({ mode }: { mode?: RoleCode }) {
  const { session, activeRole, hasPermission } = useAuth();
  const effectiveRole = mode ?? activeRole ?? session?.user.roles[0] ?? ROLES.ADMIN;

  const isAdmin = effectiveRole === ROLES.ADMIN;
  const isReceptionist = effectiveRole === ROLES.RECEPTIONIST;
  const isInstructor = effectiveRole === ROLES.INSTRUCTOR;
  const isLearner = effectiveRole === ROLES.LEARNER;
  const isParent = effectiveRole === ROLES.PARENT;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Admin state
  const [overview, setOverview] = useState<DashboardOverviewDTO | null>(null);
  const [alerts, setAlerts] = useState<FleetAlertsPayload | null>(null);
  const [downVehicles, setDownVehicles] = useState<VehicleDTO[]>([]);
  const [rtoIssues, setRtoIssues] = useState<RtoCaseDTO[]>([]);

  // Shared Front Desk / Admin approvals
  const [frontDesk, setFrontDesk] = useState<FrontDeskHomeDTO | null>(null);

  // Instructor state
  const [instHome, setInstHome] = useState<InstructorHomeDTO | null>(null);

  // Learner state
  const [learnerHome, setLearnerHome] = useState<LearnerHomeDTO | null>(null);

  // Parent state
  const [parentHome, setParentHome] = useState<ParentHomeDTO | null>(null);
  const [selectedChildId, setSelectedChildId] = useState<string | undefined>(undefined);

  const loadData = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setLoadError(null);
    try {
      if (isAdmin) {
        const [ov, al, veh, rto, fd] = await Promise.all([
          apiRequest<{ data: DashboardOverviewDTO }>('/reports/overview'),
          apiRequest<{ data: FleetAlertsPayload }>('/fleet/alerts'),
          apiRequest<{ data: VehicleDTO[] }>('/vehicles'),
          apiRequest<{ data: RtoCaseDTO[] }>('/rto/cases'),
          apiRequest<{ data: FrontDeskHomeDTO }>('/home/front-desk'),
        ]);
        setOverview(ov.data);
        setAlerts(al.data);
        setDownVehicles(
          veh.data.filter((v) => v.status === 'BREAKDOWN' || v.status === 'MAINTENANCE'),
        );
        setRtoIssues(
          rto.data.filter((c) => c.expiryWarning === 'EXPIRED' || c.expiryWarning === 'EXPIRING_SOON'),
        );
        setFrontDesk(fd.data);
      } else if (isReceptionist) {
        const fd = await apiRequest<{ data: FrontDeskHomeDTO }>('/home/front-desk');
        setFrontDesk(fd.data);
      } else if (isInstructor) {
        const res = await apiRequest<{ data: InstructorHomeDTO }>('/home/instructor');
        setInstHome(res.data);
      } else if (isLearner) {
        const res = await apiRequest<{ data: LearnerHomeDTO }>('/home/learner');
        setLearnerHome(res.data);
      } else if (isParent) {
        const qs = selectedChildId ? `?learnerId=${encodeURIComponent(selectedChildId)}` : '';
        const res = await apiRequest<{ data: ParentHomeDTO }>(`/home/parent${qs}`);
        setParentHome(res.data);
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load your workspace right now. Please retry.',
      );
    } finally {
      setLoading(false);
    }
  }, [session, isAdmin, isReceptionist, isInstructor, isLearner, isParent, selectedChildId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!session) return null;
  const branchLabel = session.branches.map((b) => b.name).join(', ') || 'No active branch';

  // -------------------------------------------------------------------------
  // 1. INSTRUCTOR — My Schedule for Today
  // -------------------------------------------------------------------------
  if (isInstructor) {
    const next = instHome?.nextLesson ?? null;
    const todayLessons = instHome?.todayLessons ?? [];

    return (
      <div>
        <PageHeader
          kicker="Instructor · My Schedule"
          title={`Today, ${instHome?.todayDateIst ?? todayIstIso()}`}
          subtitle={`${session.user.fullName} · ${branchLabel}`}
        />

        {loadError && <LoadErrorBanner message={loadError} onRetry={() => void loadData()} />}

        {loading ? (
          <div className="fg-card" role="status" aria-live="polite">
            <div className="fg-skeleton" style={{ width: '50%', marginBottom: 10 }} />
            <div className="fg-skeleton" />
          </div>
        ) : next ? (
          <section className="fg-next-lesson-card" aria-label="Next lesson">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span className="fg-kicker" style={{ margin: 0 }}>Next lesson</span>
              <StatusBadge tone="info" label={next.status} />
            </div>
            <h2 className="fg-h1" style={{ marginTop: 8, fontSize: 26 }}>
              {next.learnerName}
            </h2>
            <p className="fg-tnum" style={{ fontSize: 16, fontWeight: 600, margin: '6px 0 4px' }}>
              {formatIstDateTime(next.startsAt)}
            </p>
            <p className="fg-small fg-muted" style={{ margin: '0 0 6px' }}>
              Vehicle: <strong>{next.vehicleRegistration}</strong> ({next.vehicleCategory}) · {next.learnerCode}
            </p>
            {next.pickupAddress && (
              <p className="fg-small" style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0' }}>
                <MapPin size={14} aria-hidden="true" />
                <span>Pickup: {next.pickupAddress}</span>
              </p>
            )}
            <div style={{ margin: '12px 0 16px', padding: 10, borderRadius: 'var(--fg-radius)', border: '1px solid var(--fg-border)', background: 'var(--fg-surface)' }}>
              <div className="fg-small fg-muted" style={{ fontWeight: 600, marginBottom: 2 }}>
                Last practice notes
              </div>
              <div className="fg-small">
                {next.lastPracticeNotes ?? 'No previous lesson notes recorded yet.'}
              </div>
            </div>
            <Link
              to={`/schedule?lessonId=${encodeURIComponent(next.id)}&record=1`}
              className="fg-btn fg-btn-primary"
              style={{ width: '100%', minHeight: 50, fontSize: 16 }}
            >
              <ClipboardCheck size={18} aria-hidden="true" />
              <span>Start lesson</span>
            </Link>
          </section>
        ) : (
          <section className="fg-card" style={{ marginBottom: 20 }}>
            <h2 className="fg-h3">
              {instHome && !instHome.instructorFound
                ? 'No instructor profile linked'
                : 'No lessons scheduled for today'}
            </h2>
            <p className="fg-muted" style={{ margin: '6px 0 12px' }}>
              {instHome && !instHome.instructorFound
                ? 'Ask an administrator to link your account under Instructors.'
                : 'You are clear for today. Check the full schedule for upcoming days.'}
            </p>
            <Link to="/schedule" className="fg-btn">Open full schedule</Link>
          </section>
        )}

        <section className="fg-triage-panel" aria-label="Today's lessons">
          <div className="fg-triage-header">
            <h2 className="fg-h3">Today&apos;s schedule</h2>
            <span className="fg-small fg-muted fg-tnum">{todayLessons.length} lesson(s)</span>
          </div>
          {todayLessons.length === 0 ? (
            <div style={{ padding: 20 }} className="fg-small fg-muted">No lessons scheduled today.</div>
          ) : (
            todayLessons.map((l) => (
              <div key={l.id} className="fg-triage-row">
                <StatusBadge tone={l.status === 'COMPLETED' ? 'success' : l.status === 'CANCELLED' ? 'danger' : 'info'} label={l.status} />
                <div>
                  <div style={{ fontWeight: 600 }}>{l.learnerName}</div>
                  <div className="fg-small fg-muted fg-tnum">
                    {formatIstDateTime(l.startsAt)} · {l.vehicleRegistration}
                    {l.pickupAddress ? ` · ${l.pickupAddress}` : ''}
                  </div>
                </div>
                <Link to={`/schedule?lessonId=${encodeURIComponent(l.id)}&record=1`} className="fg-btn">
                  Open
                </Link>
              </div>
            ))
          )}
        </section>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 2. LEARNER — Home (Real Balances, Docs, Balance, Licence Step, Book CTA)
  // -------------------------------------------------------------------------
  if (isLearner) {
    const practical = learnerHome?.balances.find((b) => b.entitlementType === 'PRACTICAL');
    const stepIdx = learnerHome?.licenceStepIndex ?? 0;

    return (
      <div>
        <PageHeader
          kicker="Learner Home"
          title={`Welcome, ${session.user.fullName}`}
          subtitle="Your next lesson, sessions left, documents, balance, and licence progress."
          actions={
            <Link to="/schedule" className="fg-btn fg-btn-primary">
              <Calendar size={16} aria-hidden="true" />
              <span>Book lesson</span>
            </Link>
          }
        />

        {loadError && <LoadErrorBanner message={loadError} onRetry={() => void loadData()} />}

        {loading ? (
          <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="fg-skeleton" style={{ width: '45%' }} />
            <div className="fg-skeleton" />
          </div>
        ) : learnerHome && !learnerHome.enrolled ? (
          <section className="fg-card" style={{ marginBottom: 20 }}>
            <h2 className="fg-h2" style={{ marginBottom: 6 }}>Complete your enrolment to get started</h2>
            <p className="fg-muted" style={{ marginBottom: 14 }}>
              You don&apos;t have an active course enrolment yet. Follow these next steps with the front desk:
            </p>
            <ol className="fg-small" style={{ margin: '0 0 16px', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <li>Choose a Two-Wheeler, Car Learner, Car + Licence, or Refresher course.</li>
              <li>Submit required identity and address documents for verification.</li>
              <li>Once enrolled, your sessions, schedule, and licence steps appear here automatically.</li>
            </ol>
            <div className="fg-row-actions">
              <Link to="/courses" className="fg-btn fg-btn-primary">Browse courses</Link>
              <Link to="/theory" className="fg-btn">Practice theory test</Link>
            </div>
          </section>
        ) : learnerHome ? (
          <>
            {learnerHome.nextLesson ? (
              <section className="fg-next-lesson-card" aria-label="Next lesson">
                <span className="fg-kicker" style={{ margin: 0 }}>Next lesson</span>
                <h2 className="fg-h2" style={{ marginTop: 6 }}>
                  {formatIstDateTime(learnerHome.nextLesson.startsAt)}
                </h2>
                <p className="fg-small fg-muted" style={{ margin: '4px 0 12px' }}>
                  Instructor: {learnerHome.nextLesson.instructorName} · Vehicle: {learnerHome.nextLesson.vehicleRegistration}
                </p>
                <div className="fg-row-actions">
                  <Link to="/schedule" className="fg-btn">
                    <Calendar size={16} aria-hidden="true" />
                    <span>View schedule</span>
                  </Link>
                  {learnerHome.canSelfBook ? (
                    <Link to="/schedule?book=1" className="fg-btn fg-btn-primary">
                      Book lesson
                    </Link>
                  ) : (
                    <StatusBadge tone="warning" label="Self-booking policy pending — contact front desk" />
                  )}
                </div>
              </section>
            ) : (
              <section className="fg-card" style={{ marginBottom: 20 }}>
                <h2 className="fg-h3">No upcoming lesson booked</h2>
                <p className="fg-muted" style={{ margin: '6px 0 12px' }}>
                  {learnerHome.canSelfBook
                    ? 'Pick an available time slot on the schedule.'
                    : 'Self-booking policy is pending — contact the front desk to schedule your next lesson.'}
                </p>
                <Link
                  to={learnerHome.canSelfBook ? '/schedule?book=1' : '/schedule'}
                  className="fg-btn fg-btn-primary"
                >
                  Book lesson
                </Link>
              </section>
            )}

            <section className="fg-summary-strip" aria-label="My summary" style={{ marginBottom: 20 }}>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Sessions left</div>
                <div className="fg-summary-value">{practical?.available ?? 0}</div>
                <div className="fg-summary-meta">of {practical?.purchased ?? 0} practical</div>
              </div>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Pending documents</div>
                <div className="fg-summary-value">{learnerHome.pendingDocumentsCount}</div>
                <div className="fg-summary-meta">{learnerHome.rejectedDocumentsCount} rejected</div>
              </div>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Balance due</div>
                <div className="fg-summary-value">{formatInrPaise(learnerHome.outstandingBalancePaise)}</div>
                <div className="fg-summary-meta">server-computed</div>
              </div>
            </section>

            <section className="fg-card" style={{ marginBottom: 20 }}>
              <SessionMeter
                label="Practical sessions"
                purchased={practical?.purchased ?? 0}
                consumed={practical?.consumed ?? 0}
                reserved={0}
                showReservePolicyNote
              />
            </section>

            <section className="fg-card" style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <h2 className="fg-h3" style={{ margin: 0 }}>Licence journey</h2>
                <StatusBadge
                  tone="info"
                  label={(learnerHome.licenceStatus ?? 'NOT_APPLIED').replace(/_/g, ' ')}
                />
              </div>
              <div className="fg-stepper">
                {LICENCE_STEPS.map((label, idx) => (
                  <div
                    key={label}
                    className={`fg-step${idx === stepIdx ? ' current' : idx < stepIdx ? ' done' : ''}`}
                  >
                    {label}
                  </div>
                ))}
              </div>
              <p className="fg-small fg-muted" style={{ margin: '10px 0 0' }}>
                {learnerHome.licenceExpiryDate
                  ? `Official expiry date: ${learnerHome.licenceExpiryDate} (source of truth, BR-08).`
                  : 'Official document expiry dates are the source of truth (BR-08).'}
              </p>
            </section>

            <div className="fg-quick-links">
              <Link to="/schedule" className="fg-btn"><Calendar size={15} aria-hidden="true" /> Schedule</Link>
              <Link to="/theory" className="fg-btn"><BookCheck size={15} aria-hidden="true" /> Theory practice</Link>
              <Link to="/payments" className="fg-btn"><Wallet size={15} aria-hidden="true" /> Payments</Link>
              {learnerHome.learner && (
                <Link to={`/learners/${learnerHome.learner.id}`} className="fg-btn">
                  <GraduationCap size={15} aria-hidden="true" /> My profile &amp; docs
                </Link>
              )}
            </div>
          </>
        ) : null}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 3. PARENT / GUARDIAN — Read-Only Overview + Child Picker + Revoked State
  // -------------------------------------------------------------------------
  if (isParent) {
    const child = parentHome?.selectedChild ?? null;
    const practical = parentHome?.sessionBalances.find((b) => b.entitlementType === 'PRACTICAL');

    return (
      <div>
        <PageHeader
          kicker="Parent / Guardian · Read-Only"
          title={`Welcome, ${session.user.fullName}`}
          subtitle="Read-only overview of your linked learner(s) based on recorded consent."
        />

        {loadError && <LoadErrorBanner message={loadError} onRetry={() => void loadData()} />}

        {loading ? (
          <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="fg-skeleton" style={{ width: '45%' }} />
            <div className="fg-skeleton" />
          </div>
        ) : parentHome?.status === 'NO_ACTIVE_LINK' || !child ? (
          <section className="fg-card" role="alert">
            <h2 className="fg-h2" style={{ marginBottom: 6 }}>No active learner access</h2>
            <p className="fg-muted" style={{ margin: 0 }}>
              Your link may have been revoked or has not been set up yet. No learner data is shown.
              Contact the driving school administration if you believe this is a mistake.
            </p>
          </section>
        ) : (
          <>
            {parentHome && parentHome.children.length > 1 && (
              <div className="fg-card" style={{ marginBottom: 16 }}>
                <label className="fg-label" htmlFor="parent-child-select">Select linked learner</label>
                <select
                  id="parent-child-select"
                  className="fg-select"
                  value={child.learnerId}
                  onChange={(e) => setSelectedChildId(e.target.value)}
                  style={{ maxWidth: 360, marginTop: 6 }}
                >
                  {parentHome.children.map((c) => (
                    <option key={c.learnerId} value={c.learnerId}>
                      {c.fullName} ({c.learnerCode}) · {c.relationship}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="fg-alert fg-alert-info" role="status" style={{ marginBottom: 16 }}>
              <ShieldCheck size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>
                Viewing <strong>{child.fullName}</strong> ({child.relationship}) in read-only mode (BR-09).
                Payments are shown only when consent is granted.
              </span>
            </div>

            <section className="fg-summary-strip" aria-label="Linked learner summary" style={{ marginBottom: 20 }}>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Next lesson</div>
                <div className="fg-summary-value" style={{ fontSize: 15 }}>
                  {child.canViewSchedule
                    ? parentHome?.nextLesson
                      ? formatIstDateTime(parentHome.nextLesson.startsAt)
                      : 'None booked'
                    : 'Not granted'}
                </div>
                <div className="fg-summary-meta">
                  {parentHome?.nextLesson ? parentHome.nextLesson.instructorName : 'Schedule'}
                </div>
              </div>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Attendance</div>
                <div className="fg-summary-value">
                  {child.canViewProgress && parentHome?.attendance
                    ? `${parentHome.attendance.completed} done`
                    : '—'}
                </div>
                <div className="fg-summary-meta">
                  {child.canViewProgress && parentHome?.attendance
                    ? `${parentHome.attendance.noShow} no-show · ${parentHome.attendance.disrupted} disrupted`
                    : 'Progress consent required'}
                </div>
              </div>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Sessions left</div>
                <div className="fg-summary-value">{practical?.available ?? 0}</div>
                <div className="fg-summary-meta">of {practical?.purchased ?? 0} practical</div>
              </div>
              {child.canViewPayments && parentHome?.payments && (
                <div className="fg-summary-cell">
                  <div className="fg-summary-label">Outstanding balance</div>
                  <div className="fg-summary-value">
                    {formatInrPaise(parentHome.payments.outstandingPaise)}
                  </div>
                  <div className="fg-summary-meta">
                    Paid {formatInrPaise(parentHome.payments.paidPaise)} of {formatInrPaise(parentHome.payments.billedPaise)}
                  </div>
                </div>
              )}
            </section>

            {child.canViewProgress && (
              <section className="fg-card" style={{ marginBottom: 20 }}>
                <h2 className="fg-h3" style={{ marginBottom: 10 }}>Recent progress</h2>
                {(parentHome?.recentProgress ?? []).length === 0 ? (
                  <p className="fg-small fg-muted" style={{ margin: 0 }}>No completed lesson notes yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {parentHome!.recentProgress.map((r) => (
                      <div key={r.id} style={{ padding: 12, border: '1px solid var(--fg-border)', borderRadius: 'var(--fg-radius)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                          <strong>{formatIstDateTime(r.lessonStartsAt)}</strong>
                          <StatusBadge tone={r.outcome === 'COMPLETED' ? 'success' : 'warning'} label={r.outcome} />
                        </div>
                        <p className="fg-small" style={{ margin: '4px 0 0' }}>
                          {r.notes ?? r.topicsPractised ?? 'No learner-visible notes recorded.'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            <div className="fg-quick-links">
              <Link to="/schedule" className="fg-btn"><Calendar size={15} aria-hidden="true" /> Linked schedule</Link>
              <Link to="/notifications" className="fg-btn"><ArrowRight size={15} aria-hidden="true" /> Notifications</Link>
            </div>
          </>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 4. RECEPTIONIST — Front Desk
  // -------------------------------------------------------------------------
  if (isReceptionist) {
    return (
      <div>
        <PageHeader
          kicker="Receptionist · Front Desk"
          title={`Today, ${frontDesk?.todayDateIst ?? todayIstIso()}`}
          subtitle={`${branchLabel} · Pune, Maharashtra (IST)`}
          actions={
            <div className="fg-row-actions">
              <Link to="/enquiries" className="fg-btn fg-btn-primary">
                <UserPlus size={15} aria-hidden="true" />
                <span>New enquiry</span>
              </Link>
              <Link to="/schedule" className="fg-btn">
                <Calendar size={15} aria-hidden="true" />
                <span>Book lesson</span>
              </Link>
              <Link to="/payments" className="fg-btn">
                <Plus size={15} aria-hidden="true" />
                <span>Record payment</span>
              </Link>
            </div>
          }
        />

        {loadError && <LoadErrorBanner message={loadError} onRetry={() => void loadData()} />}

        {loading || !frontDesk ? (
          <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="fg-skeleton" style={{ width: '45%' }} />
            <div className="fg-skeleton" />
          </div>
        ) : (
          <>
            <section className="fg-summary-strip" aria-label="Front desk queues" style={{ marginBottom: 20 }}>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Today&apos;s lessons</div>
                <div className="fg-summary-value">{frontDesk.todayLessons.length}</div>
                <div className="fg-summary-meta"><Link to="/schedule">Open schedule</Link></div>
              </div>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Follow-ups due</div>
                <div className="fg-summary-value">{frontDesk.followUpsDueCount}</div>
                <div className="fg-summary-meta"><Link to="/enquiries">Open enquiries</Link></div>
              </div>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Incomplete docs</div>
                <div className="fg-summary-value">{frontDesk.pendingDocumentsCount}</div>
                <div className="fg-summary-meta"><Link to="/learners">Verify docs</Link></div>
              </div>
              <div className="fg-summary-cell">
                <div className="fg-summary-label">Payments due</div>
                <div className="fg-summary-value">{formatInrPaise(frontDesk.paymentsDueAmountPaise)}</div>
                <div className="fg-summary-meta">{frontDesk.paymentsDueCount} open invoice(s)</div>
              </div>
            </section>

            <section className="fg-triage-panel" aria-label="Today's schedule" style={{ marginBottom: 20 }}>
              <div className="fg-triage-header">
                <h2 className="fg-h3">Today&apos;s schedule</h2>
                <Link to="/schedule" className="fg-small">View full grid</Link>
              </div>
              {frontDesk.todayLessons.length === 0 ? (
                <div style={{ padding: 20 }} className="fg-small fg-muted">No lessons scheduled today.</div>
              ) : (
                frontDesk.todayLessons.map((l) => (
                  <div key={l.id} className="fg-triage-row">
                    <StatusBadge tone={l.status === 'COMPLETED' ? 'success' : l.status === 'CANCELLED' ? 'danger' : 'info'} label={l.status} />
                    <div>
                      <div style={{ fontWeight: 600 }}>{l.learnerName}</div>
                      <div className="fg-small fg-muted fg-tnum">
                        {formatIstDateTime(l.startsAt)} · {l.instructorName} · {l.vehicleRegistration}
                      </div>
                    </div>
                    <Link to="/schedule" className="fg-btn">Open</Link>
                  </div>
                ))
              )}
            </section>

            <section className="fg-triage-panel" aria-label="Follow-ups due today">
              <div className="fg-triage-header">
                <h2 className="fg-h3">Follow-ups due</h2>
                <span className="fg-small fg-muted fg-tnum">{frontDesk.followUpsDueCount} lead(s)</span>
              </div>
              {frontDesk.followUpsDue.length === 0 ? (
                <div style={{ padding: 20 }} className="fg-small fg-muted">No follow-ups due today.</div>
              ) : (
                frontDesk.followUpsDue.map((enq) => (
                  <div key={enq.id} className="fg-triage-row">
                    <StatusBadge tone="info" label={enq.status.replace(/_/g, ' ')} />
                    <div>
                      <div style={{ fontWeight: 600 }}>{enq.fullName}</div>
                      <div className="fg-small fg-muted fg-tnum">
                        {enq.phone} · Due {enq.followUpDate ?? 'today'}
                      </div>
                    </div>
                    <Link to="/enquiries" className="fg-btn">Follow up</Link>
                  </div>
                ))
              )}
            </section>
          </>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 5. ADMIN / OWNER — Dispatch Desk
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

  if (frontDesk && frontDesk.unassignedLessonsCount > 0) {
    triageItems.push({
      id: 'unassigned-lessons',
      priority: 'critical',
      tone: 'danger',
      badge: 'Unassigned',
      title: `${frontDesk.unassignedLessonsCount} unassigned lesson(s)`,
      detail: 'Assign a qualified instructor and vehicle immediately.',
      to: '/schedule',
      cta: 'Open schedule',
    });
  }

  if (frontDesk && (frontDesk.disruptedPendingReviewCount > 0 || frontDesk.pendingDocumentsCount > 0)) {
    const docCount = frontDesk.pendingDocumentsCount;
    const disruptedCount = frontDesk.disruptedPendingReviewCount;
    const parts: string[] = [];
    if (docCount > 0) parts.push(`${docCount} ${docCount === 1 ? 'document' : 'documents'}`);
    if (disruptedCount > 0) {
      parts.push(`${disruptedCount} disrupted ${disruptedCount === 1 ? 'lesson' : 'lessons'}`);
    }
    triageItems.push({
      id: 'approvals-pending',
      priority: 'urgent',
      tone: 'warning',
      badge: 'Approvals',
      title: `${parts.join(' and ')} awaiting review`,
      detail:
        docCount > 0 && disruptedCount > 0
          ? 'Verify learner documents and resolve disrupted lesson consumption.'
          : docCount > 0
            ? 'Verify uploaded learner documents so learners can proceed.'
            : 'Resolve disrupted lesson outcomes and session consumption.',
      to: docCount > 0 ? '/learners' : '/schedule',
      cta: 'Review',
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
        kicker="Admin / Owner · Dispatch Desk"
        title={formatIstDateLabel(todayIstIso(), 'full')}
        subtitle={`${branchLabel} · Pune, Maharashtra (IST)`}
        actions={
          <Link to="/schedule" className="fg-btn fg-btn-primary">
            <Calendar size={16} aria-hidden="true" />
            <span>Open schedule</span>
          </Link>
        }
      />

      {loadError && <LoadErrorBanner message={loadError} onRetry={() => void loadData()} />}

      <section className="fg-triage-panel" aria-label="Action triage queue">
        <div className="fg-triage-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 className="fg-h3">Needs action now</h2>
            <span className="fg-small fg-muted fg-tnum">
              {triageItems.length} {triageItems.length === 1 ? 'item' : 'items'}
            </span>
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
              <span className="fg-muted">No broken vehicles, unassigned lessons, approvals, overdue installments, or expired documents.</span>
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
            <div className="fg-summary-meta">{overview.operations.completedLessonsToday} completed today</div>
          </div>
          <div className="fg-summary-cell">
            <div className="fg-summary-label">Upcoming lessons</div>
            <div className="fg-summary-value">{overview.operations.upcomingLessons}</div>
            <div className="fg-summary-meta">Scheduled ahead</div>
          </div>
          <div className="fg-summary-cell">
            <div className="fg-summary-label">Staff on leave</div>
            <div className="fg-summary-value">{overview.operations.activeLeavesToday}</div>
            <div className="fg-summary-meta">Instructors away today</div>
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
            <div className="fg-summary-meta">
              Billed {formatInrPaise(overview.finance.billedPaise)} · {formatInrPaise(overview.finance.outstandingPaise)} due
            </div>
          </div>
        </section>
      )}

      <div className="fg-quick-links" role="navigation" aria-label="Quick workspace links" style={{ marginTop: 4 }}>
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
    </div>
  );
}
