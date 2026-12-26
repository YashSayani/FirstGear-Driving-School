import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EMPLOYMENT_STATUSES,
  PERMISSIONS,
  ROLES,
  type AvailabilityRuleDTO,
  type EmploymentStatus,
  type InstructorDTO,
  type InstructorShift,
  type PaginatedResponse,
  type UserDTO,
  type VehicleCategory,
} from '@firstgear/shared';
import { AlertCircle, CalendarClock, Plus } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { SideDrawer } from '../components/SideDrawer';
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

const DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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

  // Edit instructor modal state
  const [editTarget, setEditTarget] = useState<InstructorDTO | null>(null);
  const [editShift, setEditShift] = useState<InstructorShift>('MORNING');
  const [editStatus, setEditStatus] = useState<EmploymentStatus>('ACTIVE');
  const [editCar, setEditCar] = useState(false);
  const [editScooter, setEditScooter] = useState(false);
  const [editQualifications, setEditQualifications] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // INS-01 & INS-02: Availability & Emergency Leave SideDrawer
  const [availTarget, setAvailTarget] = useState<InstructorDTO | null>(null);
  const [availRules, setAvailRules] = useState<Array<{ dayOfWeek: number; startTime: string; endTime: string }>>([]);
  const [availBusy, setAvailBusy] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);
  const [availNotice, setAvailNotice] = useState<string | null>(null);
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [affectedBookings, setAffectedBookings] = useState<Array<{ id: string; startsAt: string; learnerName: string; status: string }>>([]);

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

  const openAvailDrawer = async (inst: InstructorDTO) => {
    setAvailTarget(inst);
    setAvailError(null);
    setAvailNotice(null);
    setAffectedBookings([]);
    setLeaveStart('');
    setLeaveEnd('');
    setLeaveReason('');
    try {
      const res = await apiRequest<{ data: AvailabilityRuleDTO[] }>(`/instructors/${inst.id}/availability`);
      setAvailRules(
        res.data.length > 0
          ? res.data.map((r) => ({ dayOfWeek: r.dayOfWeek, startTime: r.startTime, endTime: r.endTime }))
          : [{ dayOfWeek: 1, startTime: '06:00', endTime: '12:00' }],
      );
    } catch {
      setAvailRules([{ dayOfWeek: 1, startTime: '06:00', endTime: '12:00' }]);
    }
  };

  const handleSaveAvailability = async (e: FormEvent) => {
    e.preventDefault();
    if (!availTarget) return;
    setAvailBusy(true);
    setAvailError(null);
    setAvailNotice(null);
    try {
      await apiRequest(`/instructors/${availTarget.id}/availability`, {
        method: 'PUT',
        body: { rules: availRules },
      });
      setAvailNotice('Weekly availability saved.');
    } catch (err) {
      setAvailError(err instanceof ApiClientError ? err.message : 'Unable to save availability.');
    } finally {
      setAvailBusy(false);
    }
  };

  const handleRecordLeave = async (e: FormEvent) => {
    e.preventDefault();
    if (!availTarget || !leaveStart || !leaveEnd) {
      setAvailError('Enter both leave start and end times.');
      return;
    }
    setAvailBusy(true);
    setAvailError(null);
    setAvailNotice(null);
    try {
      const res = await apiRequest<{
        data: {
          affectedBookings: Array<{ id: string; startsAt: string; learnerName: string; status: string }>;
        };
      }>(`/instructors/${availTarget.id}/leaves`, {
        method: 'POST',
        body: {
          startsAt: new Date(leaveStart).toISOString(),
          endsAt: new Date(leaveEnd).toISOString(),
          ...(leaveReason.trim() ? { reason: leaveReason.trim() } : {}),
        },
      });
      setAffectedBookings(res.data.affectedBookings);
      setAvailNotice(
        res.data.affectedBookings.length > 0
          ? `Leave recorded. ${res.data.affectedBookings.length} booking(s) flagged for reassignment.`
          : 'Leave recorded. No overlapping bookings affected.',
      );
    } catch (err) {
      setAvailError(err instanceof ApiClientError ? err.message : 'Unable to record leave.');
    } finally {
      setAvailBusy(false);
    }
  };

  const openEditModal = (inst: InstructorDTO) => {
    setEditTarget(inst);
    setEditShift(inst.shift);
    setEditStatus(inst.employmentStatus);
    setEditCar(inst.vehicleCategories.includes('CAR'));
    setEditScooter(inst.vehicleCategories.includes('TWO_WHEELER'));
    setEditQualifications(inst.qualifications ?? '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const categories: VehicleCategory[] = [];
    if (editCar) categories.push('CAR');
    if (editScooter) categories.push('TWO_WHEELER');
    if (categories.length === 0) {
      setEditError('Select at least one vehicle category (Car or Two-Wheeler).');
      return;
    }

    setEditBusy(true);
    setEditError(null);
    try {
      await apiRequest(`/instructors/${editTarget.id}`, {
        method: 'PATCH',
        body: {
          shift: editShift,
          employmentStatus: editStatus,
          vehicleCategories: categories,
          qualifications: editQualifications.trim() ? editQualifications.trim() : null,
          isActive: editStatus !== 'INACTIVE',
        },
      });
      setEditTarget(null);
      setFeedback(`Updated instructor profile for ${editTarget.fullName}.`);
      await loadData();
    } catch (err) {
      setEditError(
        err instanceof ApiClientError ? err.message : 'Unable to update instructor profile.',
      );
    } finally {
      setEditBusy(false);
    }
  };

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
      <PageHeader
        kicker="Training"
        title="Instructors"
        subtitle="Teaching qualifications, shifts, and vehicle category authorizations."
        actions={
          canManage ? (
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
          ) : undefined
        }
      />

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
                {canManage && <th>Actions</th>}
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
                  {canManage && (
                    <td>
                      <div className="fg-row-actions">
                        <button
                          type="button"
                          className="fg-btn"
                          onClick={() => openEditModal(inst)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="fg-btn"
                          onClick={() => void openAvailDrawer(inst)}
                        >
                          <CalendarClock size={14} aria-hidden="true" />
                          <span>Shifts &amp; leave</span>
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {availTarget && (
        <SideDrawer
          title={`Shifts & Leave — ${availTarget.fullName}`}
          subtitle="Configure weekly availability rules or log emergency leave to flag affected bookings."
          onClose={() => setAvailTarget(null)}
          modal
        >
          {availNotice && <div className="fg-alert fg-alert-success" role="status">{availNotice}</div>}
          {availError && (
            <div className="fg-alert fg-alert-error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{availError}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSaveAvailability(e)} style={{ marginBottom: 20 }}>
            <h3 className="fg-h3" style={{ marginBottom: 10 }}>Weekly Availability (IST)</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {availRules.map((rule, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    className="fg-select"
                    value={rule.dayOfWeek}
                    onChange={(e) =>
                      setAvailRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, dayOfWeek: Number(e.target.value) } : r)),
                      )
                    }
                    style={{ width: 130 }}
                  >
                    {DAY_LABELS.map((d, di) => (
                      <option key={d} value={di}>{d}</option>
                    ))}
                  </select>
                  <input
                    type="time"
                    className="fg-input"
                    value={rule.startTime}
                    onChange={(e) =>
                      setAvailRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, startTime: e.target.value } : r)),
                      )
                    }
                    style={{ width: 115 }}
                  />
                  <input
                    type="time"
                    className="fg-input"
                    value={rule.endTime}
                    onChange={(e) =>
                      setAvailRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, endTime: e.target.value } : r)),
                      )
                    }
                    style={{ width: 115 }}
                  />
                  <button
                    type="button"
                    className="fg-btn"
                    onClick={() => setAvailRules((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="fg-row-actions" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="fg-btn"
                onClick={() => setAvailRules((prev) => [...prev, { dayOfWeek: 1, startTime: '06:00', endTime: '12:00' }])}
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add day rule</span>
              </button>
              <button type="submit" className="fg-btn fg-btn-primary" disabled={availBusy}>
                {availBusy ? 'Saving…' : 'Save availability'}
              </button>
            </div>
          </form>

          <form onSubmit={(e) => void handleRecordLeave(e)} style={{ borderTop: '1px solid var(--fg-border)', paddingTop: 16 }}>
            <h3 className="fg-h3" style={{ marginBottom: 10 }}>Record Leave / Absence</h3>
            <div className="fg-field">
              <label className="fg-label" htmlFor="lv-start">Leave starts</label>
              <input id="lv-start" type="datetime-local" className="fg-input" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} required />
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="lv-end">Leave ends</label>
              <input id="lv-end" type="datetime-local" className="fg-input" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} required />
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="lv-reason">Reason (optional)</label>
              <input id="lv-reason" className="fg-input" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
            </div>
            <button type="submit" className="fg-btn fg-btn-danger" disabled={availBusy}>
              {availBusy ? 'Recording…' : 'Log leave & check affected lessons'}
            </button>
          </form>

          {affectedBookings.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <h4 className="fg-h3" style={{ marginBottom: 8 }}>Affected Bookings ({affectedBookings.length})</h4>
              {affectedBookings.map((b) => (
                <div key={b.id} className="fg-small" style={{ padding: '6px 0', borderBottom: '1px solid var(--fg-border)' }}>
                  <strong>{b.learnerName}</strong> · {formatIstDateTime(b.startsAt)} ({b.status})
                </div>
              ))}
            </div>
          )}
        </SideDrawer>
      )}

      {editTarget && (
        <div
          className="fg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-inst-title"
        >
          <div className="fg-card fg-modal">
            <h2 id="edit-inst-title" className="fg-h2" style={{ marginBottom: 4 }}>
              Edit instructor profile
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              {editTarget.fullName} ({editTarget.email})
            </p>
            {editError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{editError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleSaveEdit(e)}>
              <div className="fg-field">
                <span className="fg-label">Vehicle categories</span>
                <div style={{ display: 'flex', gap: 16 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
                    <input
                      type="checkbox"
                      checked={editCar}
                      onChange={(e) => setEditCar(e.target.checked)}
                    />
                    Car (4-Wheeler)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
                    <input
                      type="checkbox"
                      checked={editScooter}
                      onChange={(e) => setEditScooter(e.target.checked)}
                    />
                    Two-Wheeler
                  </label>
                </div>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="edit-inst-shift">
                  Shift
                </label>
                <select
                  id="edit-inst-shift"
                  className="fg-select"
                  value={editShift}
                  onChange={(e) => setEditShift(e.target.value as InstructorShift)}
                >
                  <option value="MORNING">Morning</option>
                  <option value="EVENING">Evening</option>
                  <option value="BOTH">Morning &amp; Evening</option>
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="edit-inst-status">
                  Employment status
                </label>
                <select
                  id="edit-inst-status"
                  className="fg-select"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as EmploymentStatus)}
                >
                  {EMPLOYMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="edit-inst-qual">
                  Qualifications (optional)
                </label>
                <input
                  id="edit-inst-qual"
                  className="fg-input"
                  value={editQualifications}
                  onChange={(e) => setEditQualifications(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button
                  type="button"
                  className="fg-btn"
                  disabled={editBusy}
                  onClick={() => setEditTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={editBusy}>
                  {editBusy ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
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
