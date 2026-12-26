import { Link } from 'react-router-dom';
import { PERMISSIONS, ROLE_DISPLAY_NAMES } from '@firstgear/shared';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';

export function DashboardPage() {
  const { session, hasPermission } = useAuth();
  if (!session) return null;

  const primaryRole = session.user.roles[0];
  const roleLabel = primaryRole ? ROLE_DISPLAY_NAMES[primaryRole] : 'User';

  return (
    <div>
      <div className="fg-page-header">
        <div>
          <h1 className="fg-h1">Welcome, {session.user.fullName}</h1>
          <p className="fg-muted" style={{ margin: '4px 0 0' }}>
            {roleLabel} · {session.branches.map((b) => b.name).join(', ') || 'No active branch'}
          </p>
        </div>
        <StatusBadge tone="info" label="Phase 2: Core Records" />
      </div>

      <div className="fg-grid-cards" style={{ marginBottom: 24 }}>
        <div className="fg-card">
          <div className="fg-muted fg-small">Enquiries &amp; Admissions</div>
          <div style={{ marginTop: 8 }}>
            {hasPermission(PERMISSIONS.ENQUIRY_READ) ? (
              <Link to="/enquiries" className="fg-btn fg-btn-primary">
                Open enquiries
              </Link>
            ) : (
              <StatusBadge tone="info" label="Restricted" />
            )}
          </div>
        </div>

        <div className="fg-card">
          <div className="fg-muted fg-small">Learners &amp; Documents</div>
          <div style={{ marginTop: 8 }}>
            {hasPermission(PERMISSIONS.LEARNER_READ) ? (
              <Link to="/learners" className="fg-btn fg-btn-primary">
                Open learners
              </Link>
            ) : (
              <StatusBadge tone="info" label="Restricted" />
            )}
          </div>
        </div>

        <div className="fg-card">
          <div className="fg-muted fg-small">Courses</div>
          <div style={{ marginTop: 8 }}>
            {hasPermission(PERMISSIONS.COURSE_READ) ? (
              <Link to="/courses" className="fg-btn">
                View courses
              </Link>
            ) : (
              <StatusBadge tone="info" label="Restricted" />
            )}
          </div>
        </div>

        <div className="fg-card">
          <div className="fg-muted fg-small">Instructors</div>
          <div style={{ marginTop: 8 }}>
            {hasPermission(PERMISSIONS.INSTRUCTOR_READ) ? (
              <Link to="/instructors" className="fg-btn">
                View instructors
              </Link>
            ) : (
              <StatusBadge tone="info" label="Restricted" />
            )}
          </div>
        </div>
      </div>

      <div className="fg-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 className="fg-h2">Upcoming modules</h2>
          <StatusBadge tone="warning" label="Policy pending (OD-01 to OD-15)" />
        </div>
        <p className="fg-muted" style={{ marginTop: 8 }}>
          Scheduling, lesson attendance/progress, fleet operations, and payments will be enabled in
          Phases 3–7 once open business policies are confirmed. No sample figures are shown here.
        </p>
      </div>
    </div>
  );
}
