import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { ApiClientError, apiRequest } from '../api/client';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
      });
      setSuccessMessage(res.message);
      setNewPassword('');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to reset password. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fg-auth-layout">
      <div className="fg-card fg-auth-card">
        <h1 className="fg-h1">Choose a new password</h1>
        <p className="fg-muted" style={{ margin: '4px 0 24px' }}>
          Use at least 10 characters with at least one letter and one number.
        </p>

        {!token && (
          <div className="fg-alert fg-alert-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>Missing reset token. Request a new password reset link.</span>
          </div>
        )}

        {error && (
          <div className="fg-alert fg-alert-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="fg-alert fg-alert-success" role="status">
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
        )}

        {token && !successMessage && (
          <form onSubmit={(e) => void handleSubmit(e)}>
            <div className="fg-field">
              <label className="fg-label" htmlFor="reset-password">
                New password
              </label>
              <input
                id="reset-password"
                className="fg-input"
                type="password"
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="fg-btn fg-btn-primary"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              {submitting ? 'Updating…' : 'Update password'}
            </button>
          </form>
        )}

        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <Link to="/login" className="fg-small">
            Return to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
