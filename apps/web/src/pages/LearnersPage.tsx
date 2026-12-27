import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PASSWORD_MIN_LENGTH,
  PERMISSIONS,
  type LearnerDTO,
  type PaginatedResponse,
} from '@firstgear/shared';
import { AlertCircle, Eye, EyeOff, Plus, Search } from 'lucide-react';
import { ApiClientError, apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

function isPasswordStrong(value: string): boolean {
  return value.length >= PASSWORD_MIN_LENGTH && /[a-zA-Z]/.test(value) && /\d/.test(value);
}

export function LearnersPage() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const canRead = hasPermission(PERMISSIONS.LEARNER_READ);
  const canCreate = hasPermission(PERMISSIONS.LEARNER_CREATE);

  const [learners, setLearners] = useState<LearnerDTO[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const PAGE_SIZE = 20;

  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  // Optional Learner portal login
  const [createPortalLogin, setCreatePortalLogin] = useState(false);
  const [portalEmail, setPortalEmail] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [showPortalPassword, setShowPortalPassword] = useState(false);
  // Optional Parent / Guardian login & link
  const [createGuardianLogin, setCreateGuardianLogin] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [guardianRelationship, setGuardianRelationship] = useState('Parent');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [guardianPassword, setGuardianPassword] = useState('');
  const [showGuardianPassword, setShowGuardianPassword] = useState(false);
  const [guardianCanViewPayments, setGuardianCanViewPayments] = useState(false);
  const [guardianConsentNotes, setGuardianConsentNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const resetCreateForm = () => {
    setFullName('');
    setPhone('');
    setEmail('');
    setEmergencyContactName('');
    setEmergencyContactPhone('');
    setCreatePortalLogin(false);
    setPortalEmail('');
    setPortalPassword('');
    setShowPortalPassword(false);
    setCreateGuardianLogin(false);
    setGuardianName('');
    setGuardianRelationship('Parent');
    setGuardianPhone('');
    setGuardianEmail('');
    setGuardianPassword('');
    setShowGuardianPassword(false);
    setGuardianCanViewPayments(false);
    setGuardianConsentNotes('');
    setFormError(null);
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadLearners = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        ...(statusFilter ? { isActive: statusFilter } : {}),
      });
      const res = await apiRequest<PaginatedResponse<LearnerDTO>>(`/learners?${qs.toString()}`);
      setLearners(res.data);
      setTotal(res.pagination?.total ?? res.data.length);
      setTotalPages(Math.max(1, res.pagination?.totalPages ?? 1));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load learners.');
    } finally {
      setLoading(false);
    }
  }, [canRead, debouncedSearch, page, statusFilter]);

  useEffect(() => {
    void loadLearners();
  }, [loadLearners]);

  if (!canRead) return <ForbiddenPage />;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const normalizedPortalEmail = portalEmail.trim().toLowerCase();
    const normalizedGuardianEmail = guardianEmail.trim().toLowerCase();

    if (createPortalLogin) {
      if (!normalizedPortalEmail) {
        setFormError('Enter a login email (ID) for the learner.');
        return;
      }
      if (!isPasswordStrong(portalPassword)) {
        setFormError(
          `Learner password must be at least ${PASSWORD_MIN_LENGTH} characters and include a letter and a number.`,
        );
        return;
      }
    }

    if (createGuardianLogin) {
      if (guardianName.trim().length < 2) {
        setFormError('Enter the parent / guardian full name.');
        return;
      }
      if (!normalizedGuardianEmail) {
        setFormError('Enter a login email (ID) for the parent / guardian.');
        return;
      }
      if (!isPasswordStrong(guardianPassword)) {
        setFormError(
          `Parent / guardian password must be at least ${PASSWORD_MIN_LENGTH} characters and include a letter and a number.`,
        );
        return;
      }
      if (guardianConsentNotes.trim().length < 3) {
        setFormError('Record how learner / guardian consent was obtained.');
        return;
      }
      if (createPortalLogin && normalizedPortalEmail === normalizedGuardianEmail) {
        setFormError('Parent / guardian login email must be different from learner login email.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        data: LearnerDTO;
        portalAccountCreated?: boolean;
        guardianAccountCreated?: boolean;
      }>('/learners', {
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
          ...(createPortalLogin
            ? {
                portalAccount: {
                  email: normalizedPortalEmail,
                  password: portalPassword,
                },
              }
            : {}),
          ...(createGuardianLogin
            ? {
                guardianAccount: {
                  fullName: guardianName.trim(),
                  email: normalizedGuardianEmail,
                  password: guardianPassword,
                  ...(guardianPhone.trim() ? { phone: guardianPhone.trim() } : {}),
                  relationship: guardianRelationship.trim() || 'Parent',
                  canViewPayments: guardianCanViewPayments,
                  consentNotes: guardianConsentNotes.trim(),
                },
              }
            : {}),
        },
      });
      const notes: string[] = [];
      if (res.portalAccountCreated) notes.push('learner login');
      if (res.guardianAccountCreated) notes.push('parent / guardian login');
      pushToast(
        'success',
        notes.length > 0
          ? `Learner registered with ${notes.join(' and ')} (password change required on first sign-in).`
          : 'Learner registered.',
      );
      resetCreateForm();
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
                resetCreateForm();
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

      <div className="fg-toolbar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', flex: '1 1 320px' }}>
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
              aria-label="Search learners"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="fg-select"
            style={{ width: 160 }}
            aria-label="Filter by learner status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | 'true' | 'false');
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
        {!loading && total > 0 && (
          <span className="fg-small fg-muted fg-tnum">
            {total} learner{total === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {loading ? (
        <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="fg-skeleton" style={{ width: '35%' }} />
          <div className="fg-skeleton" />
          <div className="fg-skeleton" />
        </div>
      ) : learners.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">
            {debouncedSearch.trim() || statusFilter ? 'No matching learners' : 'No learners registered yet'}
          </h2>
          <p className="fg-muted" style={{ marginBottom: debouncedSearch.trim() || statusFilter ? 12 : 0 }}>
            {debouncedSearch.trim() || statusFilter
              ? 'Try clearing your search or status filter.'
              : 'Register a learner directly or convert an enquiry.'}
          </p>
          {(debouncedSearch.trim() || statusFilter) && (
            <button
              type="button"
              className="fg-btn"
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setStatusFilter('');
                setPage(1);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="fg-table-wrap">
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Learner</th>
                  <th>Phone</th>
                  <th>Enrolments</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {learners.map((l) => {
                  const enrCount = l.activeEnrolmentCount ?? 0;
                  return (
                    <tr key={l.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{l.fullName}</div>
                        <div className="fg-small fg-muted fg-tnum">{l.learnerCode}</div>
                      </td>
                      <td className="fg-tnum">{l.phone}</td>
                      <td>
                        <StatusBadge
                          tone={enrCount > 0 ? 'info' : 'neutral'}
                          label={enrCount > 0 ? `${enrCount} active` : 'Not enrolled'}
                        />
                      </td>
                      <td>
                        <StatusBadge
                          tone={l.isActive ? 'success' : 'warning'}
                          label={l.isActive ? 'Active' : 'Inactive'}
                        />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Link to={`/learners/${l.id}`} className="fg-btn">
                          Open profile
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="fg-pagination-bar" aria-label="Learners pagination">
              <span className="fg-tnum">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
              </span>
              <div className="fg-row-actions">
                <button
                  type="button"
                  className="fg-btn"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span className="fg-small fg-tnum" style={{ padding: '0 6px' }}>
                  Page {page} / {totalPages}
                </span>
                <button
                  type="button"
                  className="fg-btn"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {showCreate && (
        <Modal
          title="Register learner"
          subtitle="Optionally create portal login credentials for the learner and a linked parent or guardian."
          maxWidth={620}
          onClose={() => {
            resetCreateForm();
            setShowCreate(false);
          }}
          ariaLabelledBy="new-learner-title"
        >
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleCreate(e)}>
              <div className="fg-form-grid-2">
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
              <div className="fg-form-grid-2">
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
              </div>

              <div
                style={{
                  borderTop: '1px solid var(--fg-border)',
                  marginTop: 14,
                  paddingTop: 10,
                }}
              >
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    minHeight: 44,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={createPortalLogin}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setCreatePortalLogin(next);
                      if (next && !portalEmail && email.trim()) {
                        setPortalEmail(email.trim());
                      }
                      if (!next) setPortalPassword('');
                    }}
                  />
                  Create learner login ID &amp; password
                </label>

                {createPortalLogin && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 8 }}>
                    <div className="fg-form-grid-2">
                      <div className="fg-field">
                        <label className="fg-label" htmlFor="lrn-login-email">
                          Learner login email (ID)
                        </label>
                        <input
                          id="lrn-login-email"
                          className="fg-input"
                          type="email"
                          autoComplete="off"
                          required
                          placeholder="learner@example.com"
                          value={portalEmail}
                          onChange={(e) => setPortalEmail(e.target.value)}
                        />
                      </div>
                      <div className="fg-field">
                        <label className="fg-label" htmlFor="lrn-login-password">
                          Learner temporary password
                        </label>
                        <div style={{ position: 'relative' }}>
                          <input
                            id="lrn-login-password"
                            className="fg-input"
                            style={{ paddingRight: 44 }}
                            type={showPortalPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={PASSWORD_MIN_LENGTH}
                            value={portalPassword}
                            onChange={(e) => setPortalPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            className="fg-btn fg-btn-ghost fg-btn-icon"
                            style={{ position: 'absolute', right: 0, top: 0, minHeight: 44 }}
                            aria-label={showPortalPassword ? 'Hide learner password' : 'Show learner password'}
                            onClick={() => setShowPortalPassword((v) => !v)}
                          >
                            {showPortalPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                          </button>
                        </div>
                      </div>
                    </div>
                    <p className="fg-small fg-muted" style={{ margin: 0 }}>
                      At least {PASSWORD_MIN_LENGTH} characters with a letter and a number. The learner
                      must change this temporary password on first sign-in.
                    </p>
                  </div>
                )}
              </div>

              <div
                style={{
                  borderTop: '1px solid var(--fg-border)',
                  marginTop: 6,
                  paddingTop: 10,
                }}
              >
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    minHeight: 44,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={createGuardianLogin}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setCreateGuardianLogin(next);
                      if (!next) setGuardianPassword('');
                    }}
                  />
                  Add parent / guardian login ID &amp; password
                </label>

                {createGuardianLogin && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 8 }}>
                    <div className="fg-form-grid-2">
                      <div className="fg-field">
                        <label className="fg-label" htmlFor="grd-name">
                          Parent / guardian name
                        </label>
                        <input
                          id="grd-name"
                          className="fg-input"
                          required
                          value={guardianName}
                          onChange={(e) => setGuardianName(e.target.value)}
                        />
                      </div>
                      <div className="fg-field">
                        <label className="fg-label" htmlFor="grd-relationship">
                          Relationship
                        </label>
                        <select
                          id="grd-relationship"
                          className="fg-select"
                          value={guardianRelationship}
                          onChange={(e) => setGuardianRelationship(e.target.value)}
                        >
                          <option value="Parent">Parent</option>
                          <option value="Mother">Mother</option>
                          <option value="Father">Father</option>
                          <option value="Guardian">Guardian</option>
                          <option value="Spouse">Spouse</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                    <div className="fg-field">
                      <label className="fg-label" htmlFor="grd-phone">
                        Parent / guardian phone (optional)
                      </label>
                      <input
                        id="grd-phone"
                        className="fg-input"
                        value={guardianPhone}
                        onChange={(e) => setGuardianPhone(e.target.value)}
                      />
                    </div>
                    <div className="fg-form-grid-2">
                      <div className="fg-field">
                        <label className="fg-label" htmlFor="grd-login-email">
                          Parent / guardian login email (ID)
                        </label>
                        <input
                          id="grd-login-email"
                          className="fg-input"
                          type="email"
                          autoComplete="off"
                          required
                          placeholder="parent@example.com"
                          value={guardianEmail}
                          onChange={(e) => setGuardianEmail(e.target.value)}
                        />
                      </div>
                      <div className="fg-field">
                        <label className="fg-label" htmlFor="grd-login-password">
                          Parent / guardian temporary password
                        </label>
                        <div style={{ position: 'relative' }}>
                          <input
                            id="grd-login-password"
                            className="fg-input"
                            style={{ paddingRight: 44 }}
                            type={showGuardianPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={PASSWORD_MIN_LENGTH}
                            value={guardianPassword}
                            onChange={(e) => setGuardianPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            className="fg-btn fg-btn-ghost fg-btn-icon"
                            style={{ position: 'absolute', right: 0, top: 0, minHeight: 44 }}
                            aria-label={showGuardianPassword ? 'Hide parent password' : 'Show parent password'}
                            onClick={() => setShowGuardianPassword((v) => !v)}
                          >
                            {showGuardianPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                          </button>
                        </div>
                      </div>
                    </div>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        minHeight: 44,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={guardianCanViewPayments}
                        onChange={(e) => setGuardianCanViewPayments(e.target.checked)}
                      />
                      Allow parent / guardian to view payments (read-only)
                    </label>
                    <div className="fg-field">
                      <label className="fg-label" htmlFor="grd-consent">
                        Consent note
                      </label>
                      <input
                        id="grd-consent"
                        className="fg-input"
                        required
                        placeholder="e.g., Learner consented in person at front desk"
                        value={guardianConsentNotes}
                        onChange={(e) => setGuardianConsentNotes(e.target.value)}
                      />
                    </div>
                    <p className="fg-small fg-muted" style={{ margin: 0 }}>
                      Parent / guardian access is strictly read-only. They must change this temporary
                      password on first sign-in.
                    </p>
                  </div>
                )}
              </div>

              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button
                  type="button"
                  className="fg-btn"
                  onClick={() => {
                    resetCreateForm();
                    setShowCreate(false);
                  }}
                >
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
