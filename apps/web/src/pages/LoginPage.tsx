import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, MapPin } from 'lucide-react';
import { ApiClientError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Brand, RoadArt } from '../components/Brand';

export function LoginPage() {
  const { session, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      setPassword('');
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
          <h1 className="fg-auth-headline">Driving school operations, in one place.</h1>
          <p className="fg-auth-tagline">From the first enquiry to the final driving test.</p>
        </div>
        <div className="fg-auth-footer">FIRSTGEAR · DRIVING SCHOOL MANAGEMENT</div>
      </section>

      <section className="fg-auth-pane">
        <div className="fg-auth-form-wrap">
          <h2 className="fg-h1">Sign in to FirstGear</h2>
          <p className="fg-subtitle" style={{ marginBottom: 24 }}>
            Enter your account email and password to open the workspace.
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
                placeholder="you@firstgear.in"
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
              <div className="fg-password-wrap">
                <input
                  id="login-password"
                  className="fg-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                />
                <button
                  type="button"
                  className="fg-password-toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <span className="fg-field-error">{fieldErrors.password}</span>
              )}
            </div>

            <button
              type="submit"
              className="fg-btn fg-btn-primary"
              style={{ width: '100%', marginTop: 8 }}
              disabled={submitting}
            >
              <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>

          <div style={{ marginTop: 12, textAlign: 'center' }}>
            <Link to="/forgot-password" className="fg-btn fg-btn-ghost" style={{ width: '100%' }}>
              Forgot password?
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
