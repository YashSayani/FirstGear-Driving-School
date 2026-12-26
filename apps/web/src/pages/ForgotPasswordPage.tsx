import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { ApiClientError, apiRequest } from '../api/client';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setSuccessMessage(res.message);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to submit request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fg-auth-layout">
      <div className="fg-card fg-auth-card">
        <div className="fg-brand" style={{ marginBottom: 8 }}>
          <span className="fg-brand-mark" aria-hidden="true">
            FG
          </span>
          <span>FirstGear</span>
        </div>
        <h1 className="fg-h1" style={{ marginTop: 12 }}>
          Reset password
        </h1>
        <p className="fg-muted" style={{ margin: '4px 0 24px' }}>
          Enter your email address. If an active account exists, reset instructions will be queued.
        </p>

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

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="fg-field">
            <label className="fg-label" htmlFor="forgot-email">
              Email address
            </label>
            <input
              id="forgot-email"
              className="fg-input"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="fg-btn fg-btn-primary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Submitting…' : 'Request reset link'}
          </button>
        </form>

        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <Link to="/login" className="fg-small">
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
