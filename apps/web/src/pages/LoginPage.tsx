import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { ApiClientError } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export function LoginPage() {
  const { session, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (session) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      await login({ email, password });
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setError('Unable to sign in right now. Please try again.');
      }
      // Keep entered email; clear password for security
      setPassword('');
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
          Sign in
        </h1>
        <p className="fg-muted" style={{ margin: '4px 0 24px' }}>
          Driving School Management System
        </p>

        {error && (
          <div className="fg-alert fg-alert-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="fg-field">
            <label className="fg-label" htmlFor="login-email">
              Email address
            </label>
            <input
              id="login-email"
              className="fg-input"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
            />
            {fieldErrors.email && <span className="fg-field-error">{fieldErrors.email}</span>}
          </div>

          <div className="fg-field">
            <label className="fg-label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              className="fg-input"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
            />
            {fieldErrors.password && <span className="fg-field-error">{fieldErrors.password}</span>}
          </div>

          <button
            type="submit"
            className="fg-btn fg-btn-primary"
            style={{ width: '100%', marginTop: 8 }}
            disabled={submitting}
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <Link to="/forgot-password" className="fg-small">
            Forgot your password?
          </Link>
        </div>
      </div>
    </div>
  );
}
