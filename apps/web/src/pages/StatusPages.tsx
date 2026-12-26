import { Link } from 'react-router-dom';
import { Lock, SearchX } from 'lucide-react';

export function ForbiddenPage() {
  return (
    <div className="fg-card" style={{ maxWidth: 520, margin: '32px auto', textAlign: 'center' }}>
      <Lock size={32} aria-hidden="true" style={{ color: 'var(--fg-danger)' }} />
      <h1 className="fg-h1" style={{ marginTop: 12 }}>
        Permission denied
      </h1>
      <p className="fg-muted">
        Your account does not have permission to view this page. Contact an administrator if you
        believe this is a mistake.
      </p>
      <Link to="/" className="fg-btn fg-btn-primary">
        Back to dashboard
      </Link>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="fg-card" style={{ maxWidth: 520, margin: '32px auto', textAlign: 'center' }}>
      <SearchX size={32} aria-hidden="true" style={{ color: 'var(--fg-text-muted)' }} />
      <h1 className="fg-h1" style={{ marginTop: 12 }}>
        Page not found
      </h1>
      <p className="fg-muted">The page you requested does not exist.</p>
      <Link to="/" className="fg-btn fg-btn-primary">
        Back to dashboard
      </Link>
    </div>
  );
}
