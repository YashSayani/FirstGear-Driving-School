import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  PERMISSIONS,
  ROLES,
  type InstructorDTO,
  type InstructorShift,
  type PaginatedResponse,
  type UserDTO,
  type VehicleCategory,
} from '@firstgear/shared';
import { AlertCircle, Plus } from 'lucide-react';
import { ApiClientError, apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

export function InstructorsPage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.INSTRUCTOR_READ);
  const canManage = hasPermission(PERMISSIONS.INSTRUCTOR_MANAGE);

  const [instructors, setInstructors] = useState<InstructorDTO[]>([]);
  const [staffCandidates, setStaffCandidates] = useState<UserDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [userId, setUserId] = useState('');
  const [shift, setShift] = useState<InstructorShift>('MORNING');
  const [carQualified, setCarQualified] = useState(true);
  const [scooterQualified, setScooterQualified] = useState(false);
  const [qualifications, setQualifications] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: InstructorDTO[] }>('/instructors');
      setInstructors(res.data);
      if (canManage && hasPermission(PERMISSIONS.USER_READ)) {
        const staffRes = await apiRequest<PaginatedResponse<UserDTO>>('/users?pageSize=100&isActive=true');
        const existingUserIds = new Set(res.data.map((i) => i.userId));
        setStaffCandidates(
          staffRes.data.filter(
            (u) => u.roles.includes(ROLES.INSTRUCTOR) && !existingUserIds.has(u.id),
          ),
        );
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load instructors.');
    } finally {
      setLoading(false);
    }
  }, [canRead, canManage, hasPermission]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!canRead) return <ForbiddenPage />;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const categories: VehicleCategory[] = [];
    if (carQualified) categories.push('CAR');
    if (scooterQualified) categories.push('TWO_WHEELER');
    if (!userId || categories.length === 0) {
      setFormError('Select an instructor account and at least one vehicle category.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await apiRequest('/instructors', {
        method: 'POST',
        body: {
          userId,
          shift,
          vehicleCategories: categories,
          ...(qualifications.trim() ? { qualifications: qualifications.trim() } : {}),
        },
      });
      setShowCreate(false);
      setUserId('');
      setQualifications('');
      setFeedback('Instructor profile created.');
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to create profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="fg-page-header">
        <div>
          <h1 className="fg-h1">Instructors</h1>
          <p className="fg-muted" style={{ margin: '4px 0 0' }}>
            Teaching qualifications, shifts, and vehicle category authorizations.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            className="fg-btn fg-btn-primary"
            onClick={() => {
              setFormError(null);
              setUserId(staffCandidates[0]?.id ?? '');
              setShowCreate(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Add instructor profile</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="fg-alert fg-alert-success" role="status">
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="fg-card">
          <div className="fg-skeleton" />
        </div>
      ) : instructors.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No instructor profiles yet</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            First create a staff account with the Instructor role under Staff &amp; Roles, then add
            their teaching profile here.
          </p>
        </div>
      ) : (
        <div className="fg-table-wrap">
          <table className="fg-table">
            <thead>
              <tr>
                <th>Instructor</th>
                <th>Contact</th>
                <th>Shift</th>
                <th>Authorized Categories</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {instructors.map((inst) => (
                <tr key={inst.id}>
                  <td style={{ fontWeight: 600 }}>{inst.fullName}</td>
                  <td>
                    <div>{inst.email}</div>
                    {inst.phone && <div className="fg-small fg-muted">{inst.phone}</div>}
                  </td>
                  <td>{inst.shift}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {inst.vehicleCategories.map((c) => (
                        <span key={c} className="fg-badge fg-badge-info">
                          {c === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car'}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <StatusBadge
                      tone={inst.employmentStatus === 'ACTIVE' && inst.isActive ? 'success' : 'warning'}
                      label={inst.employmentStatus}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="create-inst-title">
          <div className="fg-card fg-modal">
            <h2 id="create-inst-title" className="fg-h2" style={{ marginBottom: 16 }}>
              Add instructor profile
            </h2>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            {staffCandidates.length === 0 ? (
              <div>
                <p className="fg-muted">
                  All active Instructor staff accounts already have profiles, or none exist yet.
                </p>
                <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="fg-btn" onClick={() => setShowCreate(false)}>
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleCreate(e)}>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="inst-user">
                    Staff account
                  </label>
                  <select
                    id="inst-user"
                    className="fg-select"
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                  >
                    {staffCandidates.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="inst-shift">
                    Shift
                  </label>
                  <select
                    id="inst-shift"
                    className="fg-select"
                    value={shift}
                    onChange={(e) => setShift(e.target.value as InstructorShift)}
                  >
                    <option value="MORNING">Morning</option>
                    <option value="EVENING">Evening</option>
                    <option value="BOTH">Morning &amp; Evening</option>
                  </select>
                </div>
                <div className="fg-field">
                  <span className="fg-label">Vehicle categories</span>
                  <div style={{ display: 'flex', gap: 16 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
                      <input
                        type="checkbox"
                        checked={carQualified}
                        onChange={(e) => setCarQualified(e.target.checked)}
                      />
                      Car
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
                      <input
                        type="checkbox"
                        checked={scooterQualified}
                        onChange={(e) => setScooterQualified(e.target.checked)}
                      />
                      Two-Wheeler
                    </label>
                  </div>
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="inst-qual">
                    Qualifications (optional)
                  </label>
                  <input
                    id="inst-qual"
                    className="fg-input"
                    value={qualifications}
                    onChange={(e) => setQualifications(e.target.value)}
                  />
                </div>
                <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                  <button type="button" className="fg-btn" onClick={() => setShowCreate(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                    {submitting ? 'Saving…' : 'Create profile'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
