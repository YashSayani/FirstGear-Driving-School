import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, KeyRound, LogOut } from 'lucide-react';
import {
  getRoleHomePath,
  resolveActiveRole,
  type AuthSessionDTO,
} from '@firstgear/shared';
import { ApiClientError, apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Brand } from '../components/Brand';

export function ChangePasswordPage() {
  const { session, activeRole, updateSession, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return null;

  const isForced = Boolean(session.user.mustChangePassword);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await apiRequest<AuthSessionDTO>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      updateSession(updated);
      const nextRole = resolveActiveRole(updated.user.roles, activeRole);
      if (updated.user.roles.length > 1 && !nextRole) {
        navigate('/choose-workspace', { replace: true });
      } else {
        navigate(getRoleHomePath(nextRole), { replace: true });
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to update password. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true, state: null });
  };

  return (
    <main className="fg-auth-layout">
      <div className="fg-card fg-auth-card" style={{ maxWidth: 460 }}>
        <div style={{ marginBottom: 20 }}>
          <Brand darkSurface={false} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <KeyRound size={20} aria-hidden="true" />
          <h1 className="fg-h2" style={{ margin: 0 }}>
            {isForced ? 'Change temporary password' : 'Change password'}
          </h1>
        </div>
        <p className="fg-small fg-muted" style={{ marginBottom: 20 }}>
          {isForced
            ? 'You must set a new password before opening the workspace.'
            : 'Choose a strong password with at least 10 characters, including letters and numbers.'}
        </p>

        {error && (
          <div className="fg-alert fg-alert-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="fg-field">
            <label className="fg-label" htmlFor="cp-current">
              {isForced ? 'Temporary password' : 'Current password'}
            </label>
            <input
              id="cp-current"
              type="password"
              className="fg-input"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="fg-field">
            <label className="fg-label" htmlFor="cp-new">
              New password
            </label>
            <input
              id="cp-new"
              type="password"
              className="fg-input"
              autoComplete="new-password"
              minLength={10}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="fg-field">
            <label className="fg-label" htmlFor="cp-confirm">
              Confirm new password
            </label>
            <input
              id="cp-confirm"
              type="password"
              className="fg-input"
              autoComplete="new-password"
              minLength={10}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="fg-btn fg-btn-primary"
            style={{ width: '100%', minHeight: 44, marginTop: 8 }}
            disabled={submitting}
          >
            {submitting ? 'Updating password…' : 'Save new password'}
          </button>
        </form>

        <button
          type="button"
          className="fg-btn fg-btn-ghost"
          style={{ width: '100%', marginTop: 10 }}
          onClick={() => void handleLogout()}
        >
          <LogOut size={16} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </main>
  );
}
