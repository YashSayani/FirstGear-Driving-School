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
        <StatusBadge tone="info" label="Phase 1: Technical Foundation" />
      </div>

      <div className="fg-grid-cards" style={{ marginBottom: 24 }}>
        <div className="fg-card">
          <div className="fg-muted fg-small">Authentication & Sessions</div>
          <div style={{ marginTop: 8 }}>
            <StatusBadge tone="success" label="Active (PostgreSQL + CSRF)" />
          </div>
          <p className="fg-small fg-muted" style={{ margin: '8px 0 0' }}>
            Server-managed HTTP-only cookie session with Argon2id password hashing.
          </p>
        </div>

        <div className="fg-card">
          <div className="fg-muted fg-small">Staff & Roles</div>
          <div style={{ marginTop: 8 }}>
            {hasPermission(PERMISSIONS.USER_READ) ? (
              <Link to="/staff" className="fg-btn fg-btn-primary">
                Manage staff
              </Link>
            ) : (
              <StatusBadge tone="info" label="Admin only" />
            )}
          </div>
        </div>

        <div className="fg-card">
          <div className="fg-muted fg-small">Audit Log</div>
          <div style={{ marginTop: 8 }}>
            {hasPermission(PERMISSIONS.AUDIT_READ) ? (
              <Link to="/audit-logs" className="fg-btn">
                View audit log
              </Link>
            ) : (
              <StatusBadge tone="info" label="Admin only" />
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
          Enquiries, learners, courses, scheduling, lesson records, fleet, and payments will be
          enabled in Phases 2–7 once open business policies are confirmed. No sample figures are
          shown here.
        </p>
      </div>
    </div>
  );
}
