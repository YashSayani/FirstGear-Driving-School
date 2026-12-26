import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BookCheck,
  BookOpen,
  Calendar,
  Car,
  ClipboardList,
  FileBadge,
  GraduationCap,
  Wallet,
  Zap,
} from 'lucide-react';
import { PERMISSIONS, ROLE_DISPLAY_NAMES } from '@firstgear/shared';
import { useAuth } from '../auth/AuthContext';
import { PageHeader, RoadArt } from '../components/Brand';
import { StatusBadge } from '../components/StatusBadge';

export function DashboardPage() {
  const { session, hasPermission } = useAuth();
  if (!session) return null;

  const primaryRole = session.user.roles[0];
  const roleLabel = primaryRole ? ROLE_DISPLAY_NAMES[primaryRole] : 'User';

  const modules = [
    {
      title: 'Lesson Schedule',
      desc: 'Book, reschedule, cancel (3-hour IST rule), and complete lessons with overlap protection.',
      to: '/schedule',
      cta: 'Open schedule',
      icon: Calendar,
      show: hasPermission(PERMISSIONS.LESSON_READ),
      primary: true,
    },
    {
      title: 'Enquiries',
      desc: 'Capture calls, walk-ins, and WhatsApp leads with duplicate detection and zero-rekey conversion.',
      to: '/enquiries',
      cta: 'Open enquiries',
      icon: ClipboardList,
      show: hasPermission(PERMISSIONS.ENQUIRY_READ),
      primary: false,
    },
    {
      title: 'Learners & Documents',
      desc: 'Manage profiles, course enrolments, ledger-derived entitlements, and verified documents.',
      to: '/learners',
      cta: 'Open learners',
      icon: GraduationCap,
      show: hasPermission(PERMISSIONS.LEARNER_READ),
      primary: false,
    },
    {
      title: 'Fleet & Vehicles',
      desc: 'Track dual-control cars and scooters, compliance documents, maintenance, fuel, incidents, and fines.',
      to: '/vehicles',
      cta: 'Manage vehicles',
      icon: Car,
      show: hasPermission(PERMISSIONS.VEHICLE_READ),
      primary: false,
    },
    {
      title: 'Payments & Billing',
      desc: 'Separate school charges from govt/RTO fees, configure custom installments, and record offline payments & refunds.',
      to: '/payments',
      cta: 'Open billing',
      icon: Wallet,
      show: hasPermission(PERMISSIONS.PAYMENT_READ),
      primary: false,
    },
    {
      title: 'RTO & Learner Licence',
      desc: 'Track licence status, official expiry dates, 30-day test reminders, and test appointments.',
      to: '/rto',
      cta: 'Open RTO',
      icon: FileBadge,
      show: hasPermission(PERMISSIONS.LEARNER_READ),
      primary: false,
    },
    {
      title: 'Theory Practice',
      desc: 'Road signs & traffic rules quizzes graded server-side with topic-level breakdowns.',
      to: '/theory',
      cta: 'Open theory',
      icon: BookCheck,
      show: hasPermission(PERMISSIONS.COURSE_READ),
      primary: false,
    },
    {
      title: 'Notifications',
      desc: 'In-app inbox and Admin delivery outbox tracking external retries and deduplication.',
      to: '/notifications',
      cta: 'Open inbox',
      icon: Bell,
      show: true,
      primary: false,
    },
    {
      title: 'Courses',
      desc: 'Configure packages, prices in ₹, and separate practical/theory/simulator entitlements.',
      to: '/courses',
      cta: 'View courses',
      icon: BookOpen,
      show: hasPermission(PERMISSIONS.COURSE_READ),
      primary: false,
    },
  ].filter((m) => m.show);

  return (
    <div>
      <PageHeader
        kicker={`${roleLabel} workspace`}
        title={`Welcome, ${session.user.fullName}`}
        subtitle={`${session.branches.map((b) => b.name).join(', ') || 'No active branch'} · Pune, Maharashtra (IST)`}
        actions={<StatusBadge tone="info" label="Phase 7: Extended Modules" />}
      />

      <section className="fg-hero-banner">
        <div className="fg-hero-banner-art">
          <RoadArt />
        </div>
        <div className="fg-hero-eyebrow">
          <Zap size={15} aria-hidden="true" />
          <span>FirstGear Driving School Management</span>
        </div>
        <h2 className="fg-hero-title">One system for every role.</h2>
        <p className="fg-hero-copy">
          Reliable daily operations from the first enquiry to the final driving test — backed by
          PostgreSQL constraints, role-based access, and immutable audit logs.
        </p>
      </section>

      <div className="fg-grid-cards" style={{ marginBottom: 24 }}>
        {modules.map((mod) => {
          const Icon = mod.icon;
          return (
            <div key={mod.to} className="fg-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="fg-icon-tile" aria-hidden="true">
                  <Icon size={19} />
                </span>
                <h3 className="fg-h3">{mod.title}</h3>
              </div>
              <p className="fg-muted" style={{ margin: 0, flex: 1 }}>
                {mod.desc}
              </p>
              <div>
                <Link
                  to={mod.to}
                  className={`fg-btn${mod.primary ? ' fg-btn-primary' : ''}`}
                >
                  <span>{mod.cta}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      <div className="fg-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <h2 className="fg-h2">Upcoming modules</h2>
          <StatusBadge tone="warning" label="Policy pending (OD-01 to OD-15)" />
        </div>
        <p className="fg-muted" style={{ margin: '8px 0 0' }}>
          Live dashboard KPIs, safe CSV/PDF report exports, E2E verification, backup/restore drill,
          and deployment hardening are scheduled for Phase 8.
        </p>
      </div>
    </div>
  );
}
