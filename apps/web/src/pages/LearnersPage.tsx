import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PERMISSIONS,
  type LearnerDTO,
  type PaginatedResponse,
} from '@firstgear/shared';
import { AlertCircle, Plus, Search } from 'lucide-react';
import { ApiClientError, apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

export function LearnersPage() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const canRead = hasPermission(PERMISSIONS.LEARNER_READ);
  const canCreate = hasPermission(PERMISSIONS.LEARNER_CREATE);

  const [learners, setLearners] = useState<LearnerDTO[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadLearners = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: '1',
        pageSize: '50',
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      });
      const res = await apiRequest<PaginatedResponse<LearnerDTO>>(`/learners?${qs.toString()}`);
      setLearners(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load learners.');
    } finally {
      setLoading(false);
    }
  }, [canRead, debouncedSearch]);

  useEffect(() => {
    void loadLearners();
  }, [loadLearners]);

  if (!canRead) return <ForbiddenPage />;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await apiRequest<{ data: LearnerDTO }>('/learners', {
        method: 'POST',
        body: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(emergencyContactName.trim()
            ? { emergencyContactName: emergencyContactName.trim() }
            : {}),
          ...(emergencyContactPhone.trim()
            ? { emergencyContactPhone: emergencyContactPhone.trim() }
            : {}),
        },
      });
      setShowCreate(false);
      navigate(`/learners/${res.data.id}`);
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to create learner.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Admissions"
        title="Learners"
        subtitle="Single searchable learner record with enrolments, entitlements, and document checklist."
        actions={
          canCreate ? (
            <button
              type="button"
              className="fg-btn fg-btn-primary"
              onClick={() => {
                setFormError(null);
                setShowCreate(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Register learner</span>
            </button>
          ) : undefined
        }
      />

      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="fg-toolbar">
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
          <Search
            size={16}
            aria-hidden="true"
            style={{ position: 'absolute', left: 12, top: 14, color: 'var(--fg-text-muted)' }}
          />
          <input
            className="fg-input"
            style={{ paddingLeft: 36 }}
            placeholder="Search by name, phone, or learner ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="fg-card">
          <div className="fg-skeleton" />
        </div>
      ) : learners.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No learners registered yet</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            Register a learner directly or convert an enquiry.
          </p>
        </div>
      ) : (
        <div className="fg-table-wrap">
          <table className="fg-table">
            <thead>
              <tr>
                <th>Learner ID</th>
                <th>Name</th>
                <th>Phone</th>
                <th>Active Enrolments</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {learners.map((l) => (
                <tr key={l.id}>
                  <td className="fg-small" style={{ fontWeight: 600 }}>
                    {l.learnerCode}
                  </td>
                  <td style={{ fontWeight: 600 }}>{l.fullName}</td>
                  <td>{l.phone}</td>
                  <td>{l.activeEnrolmentCount ?? 0}</td>
                  <td>
                    <StatusBadge
                      tone={l.isActive ? 'success' : 'warning'}
                      label={l.isActive ? 'Active' : 'Inactive'}
                    />
                  </td>
                  <td>
                    <Link to={`/learners/${l.id}`} className="fg-btn">
                      Open profile
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <Modal
          title="Register learner"
          onClose={() => setShowCreate(false)}
          ariaLabelledBy="new-learner-title"
        >
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleCreate(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="lrn-name">
                  Full name
                </label>
                <input
                  id="lrn-name"
                  className="fg-input"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="lrn-phone">
                  Phone number
                </label>
                <input
                  id="lrn-phone"
                  className="fg-input"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="lrn-email">
                  Email (optional)
                </label>
                <input
                  id="lrn-email"
                  className="fg-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="lrn-emg-name">
                  Emergency contact name (optional)
                </label>
                <input
                  id="lrn-emg-name"
                  className="fg-input"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="lrn-emg-phone">
                  Emergency contact phone (optional)
                </label>
                <input
                  id="lrn-emg-phone"
                  className="fg-input"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving…' : 'Create learner'}
                </button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}
