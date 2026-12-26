import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  LESSON_STATUSES,
  PERMISSIONS,
  type InstructorDTO,
  type LearnerDetailDTO,
  type LearnerDTO,
  type LessonDTO,
  type LessonStatus,
  type PaginatedResponse,
  type VehicleDTO,
} from '@firstgear/shared';
import { AlertCircle, CalendarPlus, CheckCircle2 } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

export function SchedulePage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.LESSON_READ);
  const canBook = hasPermission(PERMISSIONS.LESSON_SCHEDULE);
  const canCancel = hasPermission(PERMISSIONS.LESSON_CANCEL);
  const canComplete = hasPermission(PERMISSIONS.LESSON_COMPLETE);

  const [lessons, setLessons] = useState<LessonDTO[]>([]);
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Booking modal resources
  const [showBook, setShowBook] = useState(false);
  const [learners, setLearners] = useState<LearnerDTO[]>([]);
  const [selectedLearnerId, setSelectedLearnerId] = useState('');
  const [learnerEnrolments, setLearnerEnrolments] = useState<LearnerDetailDTO['enrolments']>([]);
  const [enrolmentId, setEnrolmentId] = useState('');
  const [instructors, setInstructors] = useState<InstructorDTO[]>([]);
  const [vehicles, setVehicles] = useState<VehicleDTO[]>([]);
  const [instructorId, setInstructorId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeInput, setTimeInput] = useState('09:00');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState<LessonDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const loadLessons = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: '1',
        pageSize: '50',
        ...(dateFilter ? { date: dateFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await apiRequest<PaginatedResponse<LessonDTO>>(`/lessons?${qs.toString()}`);
      setLessons(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load schedule.');
    } finally {
      setLoading(false);
    }
  }, [canRead, dateFilter, statusFilter]);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  const openBookModal = async () => {
    setFormError(null);
    setShowBook(true);
    try {
      const [lr, inst, veh] = await Promise.all([
        apiRequest<PaginatedResponse<LearnerDTO>>('/learners?pageSize=100'),
        apiRequest<{ data: InstructorDTO[] }>('/instructors'),
        apiRequest<{ data: VehicleDTO[] }>('/vehicles'),
      ]);
      setLearners(lr.data);
      setInstructors(inst.data.filter((i) => i.isActive && i.employmentStatus === 'ACTIVE'));
      setVehicles(veh.data.filter((v) => v.status === 'AVAILABLE' || v.status === 'ASSIGNED'));
      if (inst.data[0]) setInstructorId(inst.data[0].id);
      if (veh.data[0]) setVehicleId(veh.data[0].id);
      if (lr.data[0]) {
        setSelectedLearnerId(lr.data[0].id);
        const detail = await apiRequest<{ data: LearnerDetailDTO }>(`/learners/${lr.data[0].id}`);
        const active = detail.data.enrolments.filter((e) => e.status === 'ACTIVE');
        setLearnerEnrolments(active);
        setEnrolmentId(active[0]?.id ?? '');
      }
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not load booking options.');
    }
  };

  const handleLearnerChange = async (newLearnerId: string) => {
    setSelectedLearnerId(newLearnerId);
    setEnrolmentId('');
    setLearnerEnrolments([]);
    if (!newLearnerId) return;
    try {
      const detail = await apiRequest<{ data: LearnerDetailDTO }>(`/learners/${newLearnerId}`);
      const active = detail.data.enrolments.filter((e) => e.status === 'ACTIVE');
      setLearnerEnrolments(active);
      setEnrolmentId(active[0]?.id ?? '');
    } catch {
      setLearnerEnrolments([]);
    }
  };

  if (!canRead) return <ForbiddenPage />;

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!enrolmentId || !instructorId || !vehicleId) {
      setFormError('Select an enrolled learner, instructor, and vehicle.');
      return;
    }
    setBookingBusy(true);
    setFormError(null);
    setFeedback(null);
    try {
      const startsAtIso = `${dateInput}T${timeInput}:00+05:30`;
      await apiRequest('/lessons', {
        method: 'POST',
        body: {
          enrolmentId,
          instructorId,
          vehicleId,
          entitlementType: 'PRACTICAL',
          startsAt: startsAtIso,
        },
      });
      setShowBook(false);
      setFeedback('Lesson booked. Double-booking conflict check passed.');
      await loadLessons();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Booking failed.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleComplete = async (lesson: LessonDTO) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ data: { deductedNow: boolean } }>(
        `/lessons/${lesson.id}/complete`,
        { method: 'POST', body: {} },
      );
      setFeedback(
        res.data.deductedNow
          ? 'Lesson completed and 1 practical session deducted from ledger.'
          : 'Lesson already completed; no duplicate session deduction occurred.',
      );
      await loadLessons();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not complete lesson.');
    }
  };

  const handleCancel = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ data: { late: boolean; sessionConsumed: boolean } }>(
        `/lessons/${cancelTarget.id}/cancel`,
        {
          method: 'POST',
          body: { reason: cancelReason.trim() },
        },
      );
      setCancelTarget(null);
      setCancelReason('');
      setFeedback(
        res.data.sessionConsumed
          ? 'Lesson cancelled (< 3h notice): 1 session consumed per policy.'
          : 'Lesson cancelled (≥ 3h notice): no session consumed; slot released.',
      );
      await loadLessons();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not cancel lesson.');
    }
  };

  const isLatePreview = (lesson: LessonDTO) =>
    new Date(lesson.startsAt).getTime() - Date.now() < 3 * 60 * 60 * 1000;

  const toneForStatus = (status: LessonStatus) => {
    if (status === 'COMPLETED') return 'success' as const;
    if (status === 'CANCELLED' || status === 'DISRUPTED') return 'danger' as const;
    if (status === 'NO_SHOW') return 'warning' as const;
    return 'info' as const;
  };

  return (
    <div>
      <div className="fg-page-header">
        <div>
          <h1 className="fg-h1">Schedule</h1>
          <p className="fg-muted" style={{ margin: '4px 0 0' }}>
            6:00 AM–8:00 PM IST. Database exclusion constraints prevent double-booking under
            concurrency.
          </p>
        </div>
        {canBook && (
          <button type="button" className="fg-btn fg-btn-primary" onClick={() => void openBookModal()}>
            <CalendarPlus size={16} aria-hidden="true" />
            <span>Book lesson</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="fg-alert fg-alert-success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="fg-toolbar">
        <input
          type="date"
          className="fg-input"
          style={{ maxWidth: 200 }}
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filter by date"
        />
        <select
          className="fg-select"
          style={{ maxWidth: 200 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {LESSON_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="fg-card">
          <div className="fg-skeleton" />
        </div>
      ) : lessons.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No lessons scheduled</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            Book a lesson once you have an enrolled learner, an active instructor, and an available
            vehicle.
          </p>
        </div>
      ) : (
        <div className="fg-table-wrap">
          <table className="fg-table">
            <thead>
              <tr>
                <th>Time (IST)</th>
                <th>Learner</th>
                <th>Instructor</th>
                <th>Vehicle</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {lessons.map((l) => {
                const isActive =
                  l.status === 'SCHEDULED' || l.status === 'CONFIRMED' || l.status === 'IN_PROGRESS';
                return (
                  <tr key={l.id}>
                    <td className="fg-small">
                      <strong>{formatIstDateTime(l.startsAt)}</strong>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{l.learnerName}</div>
                      <div className="fg-small fg-muted">{l.learnerCode}</div>
                    </td>
                    <td>{l.instructorName}</td>
                    <td>
                      <div>{l.vehicleRegistration}</div>
                      <div className="fg-small fg-muted">{l.vehicleCategory}</div>
                    </td>
                    <td>
                      <StatusBadge tone={toneForStatus(l.status)} label={l.status} />
                      {l.sessionConsumed && (
                        <div className="fg-small fg-muted" style={{ marginTop: 4 }}>
                          1 session used
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="fg-row-actions">
                        {isActive && canComplete && (
                          <button
                            type="button"
                            className="fg-btn fg-btn-primary"
                            onClick={() => void handleComplete(l)}
                          >
                            Complete
                          </button>
                        )}
                        {isActive && canCancel && (
                          <button
                            type="button"
                            className="fg-btn"
                            onClick={() => {
                              setCancelTarget(l);
                              setCancelReason('');
                            }}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showBook && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="book-title">
          <div className="fg-card fg-modal">
            <h2 id="book-title" className="fg-h2" style={{ marginBottom: 16 }}>
              Book lesson
            </h2>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleBook(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-learner">
                  Learner
                </label>
                <select
                  id="bk-learner"
                  className="fg-select"
                  value={selectedLearnerId}
                  onChange={(e) => void handleLearnerChange(e.target.value)}
                >
                  {learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.fullName} ({l.learnerCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-enr">
                  Enrolment
                </label>
                <select
                  id="bk-enr"
                  className="fg-select"
                  value={enrolmentId}
                  onChange={(e) => setEnrolmentId(e.target.value)}
                >
                  {learnerEnrolments.length === 0 ? (
                    <option value="">No active enrolment</option>
                  ) : (
                    learnerEnrolments.map((enr) => {
                      const prac = enr.balances.find((b) => b.entitlementType === 'PRACTICAL');
                      return (
                        <option key={enr.id} value={enr.id}>
                          {enr.courseNameSnapshot} ({prac?.remaining ?? 0} practical left)
                        </option>
                      );
                    })
                  )}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-inst">
                  Instructor
                </label>
                <select
                  id="bk-inst"
                  className="fg-select"
                  value={instructorId}
                  onChange={(e) => setInstructorId(e.target.value)}
                >
                  {instructors.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.fullName} ({i.vehicleCategories.join(', ')})
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-veh">
                  Vehicle
                </label>
                <select
                  id="bk-veh"
                  className="fg-select"
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.makeModel} ({v.vehicleCategory})
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-date">
                  Date
                </label>
                <input
                  id="bk-date"
                  type="date"
                  className="fg-input"
                  required
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-time">
                  Start time (IST, 06:00–20:00)
                </label>
                <input
                  id="bk-time"
                  type="time"
                  className="fg-input"
                  required
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setShowBook(false)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={bookingBusy}>
                  {bookingBusy ? 'Checking & booking…' : 'Confirm booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cnl-title">
          <div className="fg-card fg-modal">
            <h2 id="cnl-title" className="fg-h2">
              Cancel lesson?
            </h2>
            <p className="fg-muted" style={{ marginTop: 8 }}>
              {isLatePreview(cancelTarget)
                ? 'This lesson starts in less than 3 hours. Cancelling now WILL consume 1 session under the 3-hour policy.'
                : 'This lesson starts in 3 hours or more. Cancelling now will NOT consume a session and will release the slot.'}
            </p>
            <form onSubmit={(e) => void handleCancel(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="cnl-reason">
                  Reason (required)
                </label>
                <input
                  id="cnl-reason"
                  className="fg-input"
                  required
                  minLength={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setCancelTarget(null)}>
                  Keep lesson
                </button>
                <button type="submit" className="fg-btn fg-btn-danger">
                  Confirm cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
