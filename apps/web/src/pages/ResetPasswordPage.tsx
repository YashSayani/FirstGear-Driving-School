import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, MapPin } from 'lucide-react';
import { ApiClientError, apiRequest } from '../api/client';
import { Brand, RoadArt } from '../components/Brand';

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
    <main className="fg-auth-split">
      <section className="fg-auth-hero">
        <Brand darkSurface />
        <div className="fg-auth-hero-art">
          <RoadArt />
        </div>
        <div className="fg-auth-hero-copy">
          <p className="fg-auth-location">
            <MapPin size={17} aria-hidden="true" />
            <span>Pune, India</span>
          </p>
          <h1 className="fg-auth-headline">Set a strong password.</h1>
          <p className="fg-auth-tagline">
            Resetting your password signs out all other active sessions automatically.
          </p>
        </div>
        <div className="fg-auth-footer">FIRSTGEAR · DRIVING SCHOOL MANAGEMENT</div>
      </section>

      <section className="fg-auth-pane">
        <div className="fg-auth-form-wrap">
          <h2 className="fg-h1">Choose a new password</h2>
          <p className="fg-subtitle" style={{ marginBottom: 24 }}>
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

          <div style={{ marginTop: 12 }}>
            <Link to="/login" className="fg-btn fg-btn-ghost" style={{ width: '100%' }}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Return to sign in</span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
