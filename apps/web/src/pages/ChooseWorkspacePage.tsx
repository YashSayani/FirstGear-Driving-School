import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, LogOut } from 'lucide-react';
import {
  getRoleHomePath,
  ROLE_DISPLAY_NAMES,
  ROLES,
  type RoleCode,
} from '@firstgear/shared';
import { useAuth } from '../auth/AuthContext';
import { Brand } from '../components/Brand';

const ROLE_DESCRIPTIONS: Record<RoleCode, string> = {
  [ROLES.ADMIN]: 'Dispatch Desk — breakdowns, approvals, overdue payments, expiring docs, settings.',
  [ROLES.RECEPTIONIST]: 'Front Desk — today’s schedule, follow-ups, incomplete docs, payments due.',
  [ROLES.INSTRUCTOR]: 'My Schedule — today’s lessons, pickup details, last practice notes, Start lesson.',
  [ROLES.LEARNER]: 'Learner Home — next lesson, session balance, documents, licence journey.',
  [ROLES.PARENT]: 'Parent / Guardian — read-only overview of linked learners.',
};

export function ChooseWorkspacePage() {
  const { session, setActiveRole, logout } = useAuth();
  const navigate = useNavigate();

  if (!session) return <Navigate to="/login" replace />;
  if (session.user.mustChangePassword) return <Navigate to="/change-password" replace />;

  // Single-role users never see a workspace chooser
  if (session.user.roles.length === 1) {
    return <Navigate to={getRoleHomePath(session.user.roles[0]!)} replace />;
  }

  const handleSelect = (role: RoleCode) => {
    setActiveRole(role);
    navigate(getRoleHomePath(role), { replace: true });
  };

  return (
    <main className="fg-auth-layout">
      <div className="fg-card fg-auth-card" style={{ maxWidth: 540 }}>
        <div style={{ marginBottom: 20 }}>
          <Brand darkSurface={false} />
        </div>
        <h1 className="fg-h2" style={{ marginBottom: 6 }}>Choose workspace</h1>
        <p className="fg-small fg-muted" style={{ marginBottom: 20 }}>
          Signed in as <strong>{session.user.fullName}</strong>. Your last-used workspace opens
          automatically next time, and you can switch anytime from the account menu.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {session.user.roles.map((role) => (
            <button
              key={role}
              type="button"
              className="fg-btn"
              onClick={() => handleSelect(role)}
              style={{
                justifyContent: 'space-between',
                textAlign: 'left',
                padding: '14px 16px',
                minHeight: 60,
                height: 'auto',
              }}
            >
              <div>
                <div style={{ fontWeight: 700 }}>{ROLE_DISPLAY_NAMES[role]}</div>
                <div className="fg-small fg-muted" style={{ fontWeight: 400, marginTop: 2 }}>
                  {ROLE_DESCRIPTIONS[role]}
                </div>
              </div>
              <ArrowRight size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
            </button>
          ))}
        </div>

        <button
          type="button"
          className="fg-btn fg-btn-ghost"
          style={{ width: '100%', marginTop: 16 }}
          onClick={() =>
            void logout().then(() => navigate('/login', { replace: true, state: null }))
          }
        >
          <LogOut size={16} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </main>
  );
}
