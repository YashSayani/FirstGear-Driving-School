import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, MapPin } from 'lucide-react';
import { ApiClientError, apiRequest } from '../api/client';
import { Brand, RoadArt } from '../components/Brand';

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
          <h1 className="fg-auth-headline">Account recovery.</h1>
          <p className="fg-auth-tagline">
            Single-use, expiring password reset tokens keep your school account secure.
          </p>
        </div>
        <div className="fg-auth-footer">FIRSTGEAR · DRIVING SCHOOL MANAGEMENT</div>
      </section>

      <section className="fg-auth-pane">
        <div className="fg-auth-form-wrap">
          <h2 className="fg-h1">Reset your password</h2>
          <p className="fg-subtitle" style={{ marginBottom: 24 }}>
            Enter your email address. If an active account exists, reset instructions will be
            queued.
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
                placeholder="you@firstgear.in"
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

          <div style={{ marginTop: 12 }}>
            <Link to="/login" className="fg-btn fg-btn-ghost" style={{ width: '100%' }}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to sign in</span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
